import { ok, type Failure, type Result } from "@nhur/core";
import { canReviewWiki } from "../content/wiki";
import { canModerateEntry } from "../content/removal";
import type { ReportCategory } from "../safety/types";
import type { WikiPage } from "../social/features";
import type { MemberReport, SocialEntry, SocialSpace, SocialState } from "../social/model";
import { canResolveReport } from "../social/reports";
import { hasSpacePermission, memberRank } from "../social/roles";
import { canDecideAppeal, canReadFile, closeEntryReports, isOperator, isSteward, measuresOf, openEntryReports, urgentCategories } from "./measures";
import { DAY, fits, no, put, spaceOf, type Op } from "./shared";
import type { EntryReport, HeldMessage, MeasureCase } from "./types";

/** 0 cannot wait, 1 is serious, 2 is the usual, 3 has no hurry. */
export type Urgency = 0 | 1 | 2 | 3;
type Matter =
  | { kind: "report"; report: MemberReport; count: number }
  | { kind: "entry_report"; report: EntryReport; entry: SocialEntry; count: number }
  | { kind: "appeal"; measure: MeasureCase }
  | { kind: "entry"; entry: SocialEntry }
  | { kind: "wiki"; page: WikiPage }
  | { kind: "held"; held: HeldMessage };
export type DeskItem = Matter & {
  /** Names it for `desk_claim`, for example `report:<id>`. */
  key: string;
  at: string;
  urgency: Urgency;
  category?: ReportCategory;
  /** Who it is about. */
  userId: string;
};
const serious: readonly ReportCategory[] = ["harassment", "hate", "sexual"];
const urgencyOf = (category: ReportCategory | undefined): Urgency => (!category ? 2 : urgentCategories.includes(category) ? 0 : serious.includes(category) ? 1 : 2);

/** Joins the reports about the same thing. The most urgent one gives the category and the oldest one, the date. */
function together<R extends { id: string; createdAt: string; category?: ReportCategory }>(reports: R[], about: (report: R) => string) {
  const groups = new Map<string, R[]>();
  for (const report of reports) groups.set(about(report), [...(groups.get(about(report)) ?? []), report]);
  return [...groups.values()].map((group) => {
    const first = group.reduce((top, report) => (urgencyOf(report.category) < urgencyOf(top.category) ? report : top));
    return { first, count: group.length, at: group.reduce((oldest, report) => (report.createdAt < oldest ? report.createdAt : oldest), first.createdAt) };
  });
}

/** Everything that waits for this account in a Space, the most urgent and then the oldest first. */
export function deskItems(state: SocialState, spaceId: string, now: number): DeskItem[] {
  const space = spaceOf(state, spaceId);
  if (!space) return [];
  const items: DeskItem[] = [];
  const reports = (state.memberReports ?? []).filter((report) => report.spaceId === spaceId && !report.resolution && canResolveReport(state, report));
  for (const { first, count, at } of together(reports, (report) => report.messageId ?? report.id))
    items.push({ kind: "report", report: first, count, key: `report:${first.id}`, at, urgency: urgencyOf(first.category), category: first.category, userId: first.userId });
  for (const { first, count, at } of together(openEntryReports(state).filter((report) => report.spaceId === spaceId), (report) => report.entryId)) {
    const entry = state.entries.find((item) => item.id === first.entryId);
    if (entry && entry.authorId !== state.ownerId && entry.reviewStatus !== "hidden" && canModerateEntry(state, entry, "hide_entries"))
      items.push({ kind: "entry_report", report: first, entry, count, key: `entry_report:${first.id}`, at, urgency: urgencyOf(first.category), category: first.category, userId: entry.authorId });
  }
  for (const measure of measuresOf(state, spaceId)) {
    // Someone is out or in silence meanwhile, so an appeal does not get old at the end of the list.
    if (canDecideAppeal(state, measure))
      items.push({ kind: "appeal", measure, key: `appeal:${measure.id}`, at: measure.appeal!.at, urgency: Date.parse(measure.appeal!.at) < now - 2 * DAY ? 1 : 2, userId: measure.targetId });
  }
  for (const held of state.heldMessages ?? [])
    if (held.spaceId === spaceId && canReviewHeld(state, space, held))
      items.push({ kind: "held", held, key: `held:${held.id}`, at: held.at, urgency: held.action === "flag" ? 3 : 2, userId: held.message.authorId });
  if (hasSpacePermission(state, space, "review_entries"))
    for (const entry of state.entries)
      if (entry.spaceId === spaceId && entry.reviewStatus === "pending" && entry.authorId !== state.ownerId)
        items.push({ kind: "entry", entry, key: `entry:${entry.id}`, at: entry.createdAt, urgency: 3, userId: entry.authorId });
  if (canReviewWiki(state, spaceId))
    for (const page of state.wikiPages ?? [])
      if (page.spaceId === spaceId && page.status === "submitted" && page.authorId !== state.ownerId)
        items.push({ kind: "wiki", page, key: `wiki:${page.id}`, at: page.updatedAt, urgency: 3, userId: page.authorId });
  return items.sort((a, b) => a.urgency - b.urgency || a.at.localeCompare(b.at));
}

export const CLAIM_MINUTES = 30;
/** Who is dealing with something of the desk now. */
export const claimOf = (state: SocialState, spaceId: string, item: string, now: number) =>
  state.deskClaims?.find((claim) => claim.spaceId === spaceId && claim.item === item && Date.parse(claim.at) > now - CLAIM_MINUTES * 60_000);
export function claimDeskItem(state: SocialState, { spaceId, item, on, at }: Op<"desk_claim">): Result<SocialState, Failure> {
  const space = spaceOf(state, spaceId), id = `${spaceId}:${item}`;
  if (!space || !(isSteward(state, space) || isOperator(state))) return no("Esto es cosa del equipo.");
  const held = claimOf(state, spaceId, item, Date.parse(at));
  if (held && held.userId !== state.ownerId) return no("Ya lo lleva otra persona del equipo.");
  if (!on) return ok({ ...state, deskClaims: state.deskClaims?.filter((claim) => claim.id !== id) });
  if (!deskItems(state, spaceId, Date.parse(at)).some((known) => known.key === item)) return no("Esto ya está resuelto.");
  return ok({ ...state, deskClaims: put(state.deskClaims, { id, spaceId, item, userId: state.ownerId, at }) });
}

export function dismissEntryReport(state: SocialState, { reportId, note }: Op<"entry_report_dismiss">): Result<SocialState, Failure> {
  const report = openEntryReports(state).find((item) => item.id === reportId);
  const entry = state.entries.find((item) => item.id === report?.entryId);
  if (!entry || entry.authorId === state.ownerId || !canModerateEntry(state, entry, "hide_entries")) return no("Esta denuncia ya no está disponible para ti.");
  return fits(note, 0, 500) ? ok(closeEntryReports(state, entry.id)) : no("La nota admite 500 caracteres.");
}
export function reviewPendingEntry(state: SocialState, { entryId, approve, reason }: Op<"entry_review">): Result<SocialState, Failure> {
  const entry = state.entries.find((item) => item.id === entryId), space = spaceOf(state, entry?.spaceId ?? "");
  if (!entry || !space || !hasSpacePermission(state, space, "review_entries")) return no("No tienes permiso para revisar esta Entrada.");
  if (entry.authorId === state.ownerId) return no("Tu Entrada la tiene que revisar otra persona.");
  if (entry.reviewStatus !== "pending") return no("Esta Entrada ya no espera revisión.");
  if (!fits(reason, approve ? 0 : 1, 500)) return no("Explica en hasta 500 caracteres por qué no se publica.");
  return ok({
    ...state,
    entries: state.entries.map((item) => (item.id !== entryId ? item : approve
      ? { ...item, reviewStatus: "published" as const }
      : { ...item, reviewStatus: "hidden" as const, moderation: { kind: "hide" as const, reason: reason.trim(), actorId: state.ownerId, expiresAt: null } })),
  });
}

const canReviewHeld = (state: SocialState, space: SocialSpace, held: HeldMessage) =>
  held.message.authorId !== state.ownerId && hasSpacePermission(state, space, "delete_messages") && memberRank(space, state.ownerId) > memberRank(space, held.message.authorId);
export function reviewHeld(state: SocialState, { heldId, approve }: Op<"held_review">): Result<SocialState, Failure> {
  const held = state.heldMessages?.find((item) => item.id === heldId), space = spaceOf(state, held?.spaceId ?? "");
  if (!held || !space || !canReviewHeld(state, space, held)) return no("Este mensaje ya no espera revisión.");
  return ok({
    ...state,
    heldMessages: state.heldMessages!.filter((item) => item.id !== heldId),
    // What was only pointed out is already published.
    messages: approve ? put(state.messages, held.message) : state.messages,
  });
}

export const NOTE_LIMIT = 500;
export function saveNote(state: SocialState, { note, at }: Op<"note_save">): Result<SocialState, Failure> {
  const space = spaceOf(state, note.spaceId), current = state.memberNotes?.find((item) => item.id === note.id);
  if (!space || !canReadFile(state, space, note.userId)) return no("No puedes guardar notas sobre esta persona.");
  if (current && (current.authorId !== state.ownerId || current.userId !== note.userId || current.spaceId !== note.spaceId)) return no("Solo puedes cambiar tus notas.");
  if (!fits(note.body, 1, NOTE_LIMIT)) return no("Una nota admite 500 caracteres.");
  return ok({ ...state, memberNotes: put(state.memberNotes, { ...note, body: note.body.trim(), authorId: state.ownerId, at }) });
}
export function removeNote(state: SocialState, { noteId }: Op<"note_remove">): Result<SocialState, Failure> {
  const note = state.memberNotes?.find((item) => item.id === noteId), space = spaceOf(state, note?.spaceId ?? "");
  if (!note) return ok(state);
  if (!space || !canReadFile(state, space, note.userId) || (note.authorId !== state.ownerId && !hasSpacePermission(state, space, "manage_space")))
    return no("Esta nota la tiene que borrar quien la escribió.");
  return ok({ ...state, memberNotes: state.memberNotes!.filter((item) => item.id !== noteId) });
}
