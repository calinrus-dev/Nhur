import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { canReadConversation } from "../social/conversations";
import type { FeatureHandlers } from "../social/features";
import type { SocialMutation, SocialSpace, SocialState } from "../social/model";
import { hasSpacePermission, memberRank, membershipRestriction } from "../social/roles";
import { NOT_FOR_YOU, ratingText } from "./access";
import { isBirthDate, isMinor, MINIMUM_AGE, reachesAge, yearsSince } from "./age";
import { coversRating, isContentRating, isPlainRating } from "./rating";
import { reportCategories, type CareReport, type ContentRating, type RatedKind, type SafetyMutation } from "./types";

const fail = (message: string) => err(new ValidationFailure(message));
type Change = Result<SocialState, Failure>;
const permissions = { entry: "hide_entries", wiki: "review_entries", mask: "hide_profiles", message: "delete_messages" } as const;

interface Rated { rating?: ContentRating; authorId: string; spaceId: string | null; readable: boolean }
function ratedItem(state: SocialState, { kind, id }: { kind: RatedKind; id: string }): Rated | undefined {
  if (kind === "mask") {
    const mask = state.masks?.find((item) => item.id === id);
    return mask && { rating: mask.rating, authorId: mask.ownerId, spaceId: mask.spaceId, readable: true };
  }
  if (kind === "message") {
    const message = state.messages.find((item) => item.id === id && !item.deletedAt);
    if (!message) return undefined;
    const spaceId = (state.channels.find((item) => item.id === message.channelId) ?? state.conversations?.find((item) => item.id === message.channelId))?.spaceId ?? null;
    return { rating: message.rating, authorId: message.authorId, spaceId, readable: canReadConversation(state, message.channelId) };
  }
  const item = (kind === "entry" ? state.entries : state.wikiPages)?.find((row) => row.id === id);
  return item && { rating: item.rating, authorId: item.authorId, spaceId: item.spaceId, readable: true };
}
const outranks = (state: SocialState, space: SocialSpace, authorId: string) => memberRank(space, state.ownerId) > memberRank(space, authorId);

/** Who can mark something: its author, or the team of its Space over someone of less rank. */
export function ratingRole(state: SocialState, target: { kind: RatedKind; id: string }): "author" | "team" | null {
  const item = ratedItem(state, target);
  if (!item?.readable) return null;
  if (item.spaceId && membershipRestriction(state, item.spaceId)) return null;
  if (item.authorId === state.ownerId) return "author";
  const space = state.spaces.find((row) => row.id === item.spaceId);
  return space && hasSpacePermission(state, space, permissions[target.kind]) && outranks(state, space, item.authorId) ? "team" : null;
}
/** What the author cannot go below, when the team has marked it. */
export const teamFloor = (rating: ContentRating | null | undefined) => (rating?.team ? rating : undefined);

const beyondOwnAge = (state: SocialState, rating: ContentRating | null | undefined) =>
  !!rating?.age && isMinor(state) && !reachesAge(state, rating.age);
const tooOld = "No puedes publicar algo para mayores de tu edad.";
const locked = "Lo ha marcado el equipo. Puedes hacerlo más estricto, pero no quitarlo.";

function rate(state: SocialState, { target, rating }: Extract<SafetyMutation, { type: "content_rate" }>): Change {
  const role = ratingRole(state, target);
  if (!role) return fail("No puedes cambiar para quién es esto.");
  if (rating && !isContentRating(rating)) return fail("Revisa la marca que has elegido.");
  const floor = teamFloor(ratedItem(state, target)!.rating);
  if (role === "author") {
    if (beyondOwnAge(state, rating)) return fail(tooOld);
    if (floor && !coversRating(rating, floor)) return fail(locked);
  }
  const plain = { age: rating?.age ?? 0, reasons: rating?.reasons ?? [] };
  const next: ContentRating | undefined = isPlainRating(plain) ? undefined : role === "team" || floor ? { ...plain, team: true } : plain;
  const change = <T extends { id: string; rating?: ContentRating }>(rows: T[]) => rows.map((row) => (row.id === target.id ? { ...row, rating: next } : row));
  switch (target.kind) {
    case "entry": return ok({ ...state, entries: change(state.entries) });
    case "wiki": return ok({ ...state, wikiPages: change(state.wikiPages!) });
    case "mask": return ok({ ...state, masks: change(state.masks!) });
    case "message":
      return ok({
        ...state,
        // The answers carry a copy of what was said.
        messages: change(state.messages).map((message) =>
          next && message.replyTo?.id === target.id ? { ...message, replyTo: { ...message.replyTo, preview: `Mensaje tapado · ${ratingText(next)}` } } : message),
      });
  }
}

/** Why a report about a wiki page or a Space cannot be sent, or null. */
function careReportError(state: SocialState, { id, target, category, reason }: CareReport): string | null {
  if (!id || !reportCategories.includes(category)) return "Elige qué ha pasado.";
  if (!reason.trim() || reason.length > 500) return "Explica el motivo en 500 caracteres como máximo.";
  const author = target.kind === "wiki"
    ? state.wikiPages?.find((page) => page.id === target.id)?.authorId
    : state.spaces.find((space) => space.id === target.id)?.ownerId ?? (state.spaces.some((space) => space.id === target.id) ? "" : undefined);
  if (author === undefined) return "Esto ya no está disponible.";
  return author === state.ownerId ? "No puedes denunciar algo tuyo." : null;
}

export const safetyHandlers: FeatureHandlers<SafetyMutation> = {
  age_declare: (state, { birthDate, at }) => {
    const now = Date.parse(at);
    if (state.age?.refused || state.age?.birthDate) return fail("Tu fecha ya está guardada. Si hay un error, pide corregirla.");
    if (!Number.isFinite(now) || !isBirthDate(birthDate, now)) return fail("Revisa la fecha.");
    return ok({ ...state, age: yearsSince(birthDate, now) < MINIMUM_AGE ? { declaredAt: at, refused: true } : { ...state.age, birthDate, declaredAt: at } });
  },
  age_correct: (state, { birthDate, at }) => {
    if (!state.age?.birthDate && !state.age?.refused) return fail("Todavía no has guardado una fecha.");
    if (state.age.correction) return fail("Ya hay una corrección esperando.");
    if (!isBirthDate(birthDate, Date.parse(at)) || birthDate === state.age.birthDate) return fail("Escribe la fecha correcta.");
    return ok({ ...state, age: { ...state.age, correction: { birthDate, at } } });
  },
  age_prove: (state, { proof }) => {
    if (state.ownerId !== "demo-v1" || proof.method !== "demo") return fail("Esta comprobación no vale con tu cuenta.");
    if (state.age?.refused || isMinor(state)) return fail("La fecha que diste no llega a esa edad.");
    return ok({ ...state, age: { declaredAt: proof.at, ...state.age, proof } });
  },
  content_rate: rate,
  care_report: (state, { report }) => {
    const problem = careReportError(state, report);
    if (problem) return fail(problem);
    const sent = state.careReports ?? [];
    const repeated = sent.some((item) => item.id === report.id || (item.target.kind === report.target.kind && item.target.id === report.target.id && item.category === report.category));
    return ok(repeated ? state : { ...state, careReports: [...sent, { ...report, reason: report.reason.trim() }] });
  },
};

/** What was stored under the same id, for the operations that send the whole thing again. */
const storedRating = (state: SocialState, mutation: SocialMutation): ContentRating | undefined =>
  mutation.type === "entry" ? state.entries.find((item) => item.id === mutation.entry.id)?.rating
    : mutation.type === "entry_edit" ? state.entries.find((item) => item.id === mutation.entryId)?.rating
      : mutation.type === "mask_save" ? state.masks?.find((item) => item.id === mutation.mask.id)?.rating
        : mutation.type === "wiki_page_save" ? state.wikiPages?.find((item) => item.id === mutation.page.id)?.rating
          : undefined;
const sentRating = (mutation: SocialMutation): ContentRating | undefined => {
  switch (mutation.type) {
    case "entry": return mutation.entry.rating;
    case "entry_edit": return mutation.patch.rating;
    case "mask_save": return mutation.mask.rating;
    case "wiki_page_save": return mutation.page.rating;
    case "message": return mutation.message.rating;
    case "direct_message": return mutation.rating;
    case "space_update": return mutation.patch.presentation?.rating;
    case "channel_update": return mutation.patch.rating;
    default: return undefined;
  }
};
const withRating = <M extends SocialMutation>(mutation: M, rating: ContentRating | undefined): M => {
  switch (mutation.type) {
    case "entry": return { ...mutation, entry: { ...mutation.entry, rating } };
    case "entry_edit": return { ...mutation, patch: { ...mutation.patch, rating } };
    case "mask_save": return { ...mutation, mask: { ...mutation.mask, rating } };
    case "wiki_page_save": return { ...mutation, page: { ...mutation.page, rating } };
    default: return mutation;
  }
};
/**
 * What the age and the marks say about any operation, before it is applied. Whoever sends a thing again without the mark
 * of the team, for instance from an old draft, keeps that mark instead of losing the work.
 */
export function guardMutation(state: SocialState, mutation: SocialMutation): Result<SocialMutation, Failure> {
  // The settings that protect and the ways out keep working.
  if (state.age?.refused && !["age_correct", "block", "unblock", "space_leave", "care_report"].includes(mutation.type)) return fail(NOT_FOR_YOU);
  if (mutation.type === "direct_policy" && mutation.policy === "shared" && isMinor(state))
    return fail("Con tu edad, solo te escribe quien tú aceptas.");
  const rating = sentRating(mutation), stored = storedRating(state, mutation);
  if (rating && !isContentRating(rating)) return fail("Revisa la marca que has elegido.");
  if (beyondOwnAge(state, rating) && !teamFloor(stored)) return fail(tooOld);
  const floor = teamFloor(stored);
  if (floor && !(mutation.type === "entry_edit" && !rating)) return ok(withRating(mutation, coversRating(rating, floor) ? { ...rating!, team: true } : floor));
  return ok(rating?.team ? withRating(mutation, { age: rating.age, reasons: rating.reasons }) : mutation);
}
