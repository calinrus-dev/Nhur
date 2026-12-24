import { ok, type Failure, type Result } from "@nhur/core";
import { channelHandlers } from "../channels/handlers";
import { canReadConversation } from "../social/conversations";
import { messagePreview } from "../social/message-content";
import type { ModerationAction, RolePermission, SocialSpace, SocialState } from "../social/model";
import { resolveReport } from "../social/reports";
import { hasSpacePermission, memberRank, moderateContent, moderateMessage } from "../social/roles";
import type { ReportCategory } from "../safety/types";
import { charterOf } from "./charter";
import { DAY, fits, no, put, spaceOf, type Op } from "./shared";
import { measureKinds, type LogLine, type MeasureCase, type MeasureKind, type NewMeasure } from "./types";

/** Signs the pauses of the automatic filters. It is not an account. */
export const FILTERS_ACTOR = "nhur:filters";
export const APPEAL_DAYS = 30;
/** Longest silence. Beyond it, what is meant is a ban, and it should say so. */
export const MUTE_DAYS = 30;
export const conductPermissions: readonly RolePermission[] = ["mute_members", "kick_members", "ban_members"];
const contentPermissions = { message: "delete_messages", entry: "hide_entries" } as const;
type ContentKind = keyof typeof contentPermissions;
const severity = (kind: MeasureKind) => measureKinds.indexOf(kind);

/** Any of these permissions is enough for a measure. */
export const measurePermissions = (kind: MeasureKind, content?: ContentKind | null): readonly RolePermission[] =>
  kind === "remove" ? (content ? [contentPermissions[content]] : []) : kind === "warn" ? conductPermissions : kind === "mute" ? ["mute_members"] : kind === "kick" ? ["kick_members"] : ["ban_members"];
const allows = (state: SocialState, space: SocialSpace, permissions: readonly RolePermission[], userId = state.ownerId) =>
  permissions.some((permission) => hasSpacePermission(state, space, permission, userId));

/** Sees the desk, the whole log and the file of the people. */
export const isSteward = (state: SocialState, space: SocialSpace, userId = state.ownerId) =>
  allows(state, space, [...conductPermissions, "delete_messages", "hide_entries", "review_entries"], userId);
/** Whether this account can take this measure. Never on oneself, nor on someone of the same rank or above. */
export const canMeasure = (state: SocialState, space: SocialSpace, targetId: string, kind: MeasureKind, content?: ContentKind | null) =>
  targetId !== state.ownerId && memberRank(space, state.ownerId) > memberRank(space, targetId) && allows(state, space, measurePermissions(kind, content));
export const canWithdraw = (state: SocialState, space: SocialSpace, targetId: string, content: ContentKind) => canMeasure(state, space, targetId, "remove", content);
/** What the sheet can offer about someone, from mild to severe. */
export const availableMeasures = (state: SocialState, space: SocialSpace, targetId: string, content?: ContentKind | null) =>
  measureKinds.filter((kind) => canMeasure(state, space, targetId, kind, content));
/** Notes and history of a person, for the team and never about oneself or someone above. */
export const canReadFile = (state: SocialState, space: SocialSpace, userId: string) =>
  userId !== state.ownerId && allows(state, space, conductPermissions) && memberRank(space, state.ownerId) > memberRank(space, userId);

const kindOfAction: Record<ModerationAction["kind"], MeasureKind> = { ban: "ban", kick: "kick", mute: "mute", hide_profile: "warn" };
/** Every measure of a Space, newest first. The ones taken before cases existed read the same way. */
export function measuresOf(state: SocialState, spaceId: string): MeasureCase[] {
  const space = spaceOf(state, spaceId);
  const cases = (state.measureCases ?? []).filter((item) => item.spaceId === spaceId);
  const known = new Set(cases.map((item) => item.id));
  const earlier = (state.moderationActions ?? []).filter((action) => action.spaceId === spaceId && !known.has(action.id)).map((action): MeasureCase => ({
    id: action.id, spaceId, targetId: action.targetId, targetName: "", actorId: action.actorId, byOwner: action.actorId === space?.ownerId,
    kind: kindOfAction[action.kind], ruleId: null, ruleTitle: "", reason: action.reason, at: action.createdAt, expiresAt: action.expiresAt,
    ...(action.revokedAt && { lifted: { at: action.revokedAt, reason: "" } }),
  }));
  const revoked = new Map((state.moderationActions ?? []).filter((action) => action.revokedAt).map((action) => [action.id, action.revokedAt!]));
  return [...cases.map((item) => (!item.lifted && revoked.has(item.id) && severity(item.kind) >= severity("mute") ? { ...item, lifted: { at: revoked.get(item.id)!, reason: "" } } : item)), ...earlier]
    .sort((a, b) => b.at.localeCompare(a.at));
}
export function findMeasure(state: SocialState, id: string): MeasureCase | undefined {
  const spaceId = state.measureCases?.find((item) => item.id === id)?.spaceId ?? state.moderationActions?.find((item) => item.id === id)?.spaceId;
  return spaceId ? measuresOf(state, spaceId).find((item) => item.id === id) : undefined;
}
/** Whether it still limits the person. */
export const isStanding = (item: MeasureCase, now: number) =>
  !item.lifted && (item.kind === "mute" || item.kind === "ban") && (!item.expiresAt || Date.parse(item.expiresAt) > now);
/** What the person affected may read: everything but who decided and what the team keeps for itself. */
export function affectedView({ actorId: _actor, reportId: _report, before: _before, content, appeal, ...item }: MeasureCase): MeasureCase {
  const seen = content && { kind: content.kind, id: content.id, excerpt: content.excerpt };
  if (!appeal?.decision) return { ...item, ...(seen && { content: seen }), ...(appeal && { appeal }) };
  const { deciderId: _decider, ...decision } = appeal.decision;
  return { ...item, ...(seen && { content: seen }), appeal: { ...appeal, decision } };
}

const localDay = (iso: string) => {
  const date = new Date(iso), two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};
export const logLine = (item: MeasureCase): LogLine => {
  const first = item.original ?? item;
  return {
    id: item.id, spaceId: item.spaceId, kind: first.kind, ruleTitle: item.ruleTitle, day: localDay(item.at),
    days: first.kind !== "mute" && first.kind !== "ban" ? 0 : first.expiresAt ? Math.max(1, Math.round((Date.parse(first.expiresAt) - Date.parse(item.at)) / DAY)) : null,
    outcome: item.lifted ? "lifted" : item.original ? "reduced" : "standing",
  };
};
/** Log for the members. It is about how the team decides, so the pauses of a filter are left out. */
export function publicLog(state: SocialState, spaceId: string): LogLine[] {
  const own = measuresOf(state, spaceId).filter((item) => item.actorId !== FILTERS_ACTOR).map(logLine);
  const known = new Set(own.map((line) => line.id));
  return [...own, ...(state.measureLog ?? []).filter((line) => line.spaceId === spaceId && !known.has(line.id))].sort((a, b) => b.day.localeCompare(a.day));
}

/** What cannot wait nor start with a warning. */
export const urgentCategories: readonly ReportCategory[] = ["minor_risk", "self_harm", "threat", "illegal"];
const steps: { kind: MeasureKind; days: number }[] = [{ kind: "warn", days: 0 }, { kind: "mute", days: 1 }, { kind: "mute", days: 7 }, { kind: "ban", days: 30 }];
export interface Recommendation { kind: MeasureKind; /** 0 has no end. */ days: number; /** Earlier measures that count. */ earlier: number }
/** One step further for each measure of the last six months that was not lifted. */
export function recommendMeasure(
  state: SocialState, space: SocialSpace, targetId: string, now: number, category?: ReportCategory, content?: ContentKind | null,
): Recommendation | null {
  const allowed = availableMeasures(state, space, targetId, content);
  const earlier = measuresOf(state, space.id).filter((item) =>
    item.targetId === targetId && !item.lifted && item.kind !== "remove" && item.actorId !== FILTERS_ACTOR && Date.parse(item.at) > now - 180 * DAY).length;
  // Someone who is in danger needs help, not a sanction.
  const grave = category !== "self_harm" && !!category && urgentCategories.includes(category);
  if (grave && allowed.includes("ban")) return { kind: "ban", days: 0, earlier };
  const step = Math.min(steps.length - 1, grave ? 2 : earlier);
  const best = steps.slice(0, step + 1).reverse().find((item) => allowed.includes(item.kind));
  if (best) return { ...best, earlier };
  return allowed.length ? { kind: allowed[0], days: allowed[0] === "mute" ? 1 : 0, earlier } : null;
}

const validEnd = (kind: MeasureKind, expiresAt: string | null, at: string) => {
  if (kind !== "mute" && kind !== "ban") return expiresAt === null;
  if (expiresAt === null) return kind === "ban";
  const time = Date.parse(expiresAt) - Date.parse(at);
  return time > 0 && (kind === "ban" || time <= MUTE_DAYS * DAY);
};
/** Runs `change` as if this person did not write there, and keeps what was removed. */
function withdraw(state: SocialState, measure: NewMeasure, at: string): Result<{ state: SocialState; content?: MeasureCase["content"] }, Failure> {
  const { content } = measure;
  if (!content) return ok({ state });
  if (content.kind === "entry") {
    const entry = state.entries.find((item) => item.id === content.id);
    if (!entry || entry.authorId !== measure.targetId || entry.spaceId !== measure.spaceId) return no("Esta Entrada ya no está disponible.");
    const hidden = moderateContent(state, entry.id, "hide", measure.reason.trim(), null, at);
    return hidden.ok ? ok({ state: hidden.value, content: { ...content, excerpt: entry.title } }) : hidden;
  }
  const message = state.messages.find((item) => item.id === content.id);
  const channel = state.channels.find((item) => item.id === message?.channelId);
  if (!message || message.deletedAt || message.authorId !== measure.targetId || channel?.spaceId !== measure.spaceId || !canReadConversation(state, message.channelId))
    return no("Este mensaje ya no está disponible.");
  const removed = moderateMessage(state, message.id, measure.reason, at);
  if (!removed.ok) return removed;
  return ok({
    state: {
      ...removed.value,
      pins: removed.value.pins?.filter((pin) => pin.messageId !== message.id),
      // Only its place in the conversation stays there. What was said goes to the case, in case it has to come back.
      messages: removed.value.messages.map((item) => {
        if (item.id !== message.id) return item;
        const { mask: _m, roll: _r, replyTo: _q, mentions: _n, reactions: _e, deletedBody: _b, ...rest } = item;
        return rest;
      }),
    },
    content: { ...content, excerpt: messagePreview(message.body).slice(0, 500), kept: message },
  });
}

export function applyMeasure(state: SocialState, { measure, at }: Op<"measure_apply">): Result<SocialState, Failure> {
  const space = spaceOf(state, measure.spaceId);
  if (!space) return no("El Entorno no está disponible.");
  if (state.measureCases?.some((item) => item.id === measure.id)) return ok(state);
  if (measure.targetId === state.ownerId) return no("No puedes decidir sobre lo tuyo.");
  if (memberRank(space, state.ownerId) <= memberRank(space, measure.targetId)) return no("Tiene tu mismo rango o uno superior. Pídeselo a alguien por encima.");
  if (!canMeasure(state, space, measure.targetId, measure.kind, measure.content?.kind)) return no("Tu rol no permite tomar esta medida.");
  if (!fits(measure.reason, 1, 500)) return no("Escribe el motivo que leerá, en 500 caracteres como máximo.");
  if (!validEnd(measure.kind, measure.expiresAt, at)) return no(measure.kind === "mute" ? "Un silencio dura como mucho 30 días." : "Elige una duración válida.");
  const rule = measure.ruleId === null ? undefined : charterOf(state, space).rules.find((item) => item.id === measure.ruleId);
  if (measure.ruleId !== null && !rule) return no("Esa norma ha cambiado. Elige otra.");
  const known = state.messages.find((item) => item.authorId === measure.targetId)?.authorName ?? state.entries.find((item) => item.authorId === measure.targetId)?.authorName;
  const reported = state.memberReports?.find((item) => item.id === measure.reportId);
  const staff = space.admins?.includes(measure.targetId) ? "admin" as const : space.moderators?.includes(measure.targetId) ? "moderator" as const : null;
  const before = {
    member: measure.targetId !== state.ownerId || state.memberships.includes(space.id),
    staff,
    roleIds: (space.presentation?.roles ?? []).filter((role) => role.memberIds.includes(measure.targetId)).map((role) => role.id),
  };
  const withdrawn = withdraw(state, measure, at);
  if (!withdrawn.ok) return withdrawn;
  let next = withdrawn.value.state;
  if (measure.kind === "mute" || measure.kind === "kick" || measure.kind === "ban") {
    const applied = channelHandlers.member_moderate(next, {
      type: "member_moderate",
      action: { id: measure.id, spaceId: space.id, targetId: measure.targetId, actorId: state.ownerId, kind: measure.kind, reason: measure.reason.trim(), createdAt: at, expiresAt: measure.expiresAt },
    });
    if (!applied.ok) return applied;
    next = applied.value;
  }
  if (reported && !reported.resolution) {
    const closed = resolveReport(next, { type: "report_resolve", reportId: reported.id, outcome: "acted", note: rule?.title ?? "", at });
    if (closed.ok) next = closed.value;
  }
  const entryId = openEntryReports(next).find((item) => item.id === measure.reportId)?.entryId;
  if (entryId) next = closeEntryReports(next, entryId);
  return ok({
    ...next,
    heldMessages: next.heldMessages?.filter((item) => item.id !== measure.heldId),
    measureCases: put(next.measureCases, {
      id: measure.id, spaceId: space.id, targetId: measure.targetId, targetName: (reported?.userName ?? known ?? "").slice(0, 40), actorId: state.ownerId,
      byOwner: space.ownerId === state.ownerId, kind: measure.kind, ruleId: rule?.id ?? null, ruleTitle: rule?.title ?? "", reason: measure.reason.trim(), at,
      expiresAt: measure.expiresAt, before, ...(withdrawn.value.content && { content: withdrawn.value.content }), ...(measure.reportId && { reportId: measure.reportId }),
    }),
  });
}

/** Reports about Entries that wait. In the demonstration, the ones made on this device. */
export const openEntryReports = (state: SocialState) =>
  state.entryReports ?? state.reports.flatMap((report) => {
    const spaceId = state.entries.find((entry) => entry.id === report.entryId)?.spaceId;
    return spaceId ? [{ ...report, spaceId }] : [];
  });
export const closeEntryReports = (state: SocialState, entryId: string): SocialState =>
  state.entryReports
    ? { ...state, entryReports: state.entryReports.filter((item) => item.entryId !== entryId) }
    : { ...state, reports: state.reports.filter((item) => item.entryId !== entryId) };

/** Gives back what a measure took: content, access, team and roles. */
function undo(state: SocialState, item: MeasureCase, at: string, keepContent = false): SocialState {
  const { content, before } = item, leaves = item.kind === "kick" || item.kind === "ban";
  let next: SocialState = { ...state, moderationActions: state.moderationActions?.map((action) => (action.id === item.id ? { ...action, revokedAt: at } : action)) };
  if (content && !keepContent)
    next = content.kind === "entry"
      ? { ...next, entries: next.entries.map((entry) => (entry.id === content.id && entry.moderation?.kind === "hide" ? { ...entry, reviewStatus: "published" as const, moderation: undefined } : entry)) }
      : { ...next, messages: next.messages.map((message) => (message.id === content.id && content.kept ? content.kept : message)) };
  if (!leaves || !before) return next;
  const back = (ids: string[] | undefined) => [...(ids ?? []).filter((id) => id !== item.targetId), item.targetId];
  return {
    ...next,
    memberships: item.targetId === state.ownerId && before.member && !next.memberships.includes(item.spaceId) ? [...next.memberships, item.spaceId] : next.memberships,
    spaces: next.spaces.map((space) => space.id !== item.spaceId ? space : {
      ...space,
      ...(before.staff === "admin" && { admins: back(space.admins) }),
      ...(before.staff === "moderator" && { moderators: back(space.moderators) }),
      ...(space.presentation && {
        presentation: { ...space.presentation, roles: space.presentation.roles.map((role) => (before.roleIds.includes(role.id) ? { ...role, memberIds: back(role.memberIds) } : role)) },
      }),
    }),
  };
}

/** Whether this account can take back a measure without anyone asking. */
export function canLift(state: SocialState, item: MeasureCase) {
  const space = spaceOf(state, item.spaceId), rank = space ? memberRank(space, state.ownerId) : 0;
  return !!space && !item.lifted && item.targetId !== state.ownerId && rank > memberRank(space, item.targetId) &&
    allows(state, space, measurePermissions(item.kind, item.content?.kind)) &&
    (item.actorId === state.ownerId || rank >= memberRank(space, item.actorId ?? ""));
}
export function liftMeasure(state: SocialState, { caseId, reason, at }: Op<"measure_lift">): Result<SocialState, Failure> {
  const item = findMeasure(state, caseId);
  if (!item || !canLift(state, item)) return no("No puedes retirar esta medida.");
  if (!fits(reason, 1, 500)) return no("Explica por qué la retiras.");
  const appeal = item.appeal && !item.appeal.decision
    ? { ...item.appeal, decision: { outcome: "lifted" as const, reply: reason.trim(), at, deciderId: state.ownerId } }
    : item.appeal;
  const next = undo(state, item, at);
  return ok({ ...next, measureCases: put(next.measureCases, { ...item, lifted: { at, reason: reason.trim() }, ...(appeal && { appeal }) }) });
}

/** Why the person cannot ask for a review, or null when they can. */
export function appealError(item: MeasureCase, userId: string, now: number): string | null {
  if (item.targetId !== userId) return "Solo puede recurrir la persona afectada.";
  if (item.lifted) return "Esta medida ya no está en vigor.";
  if (item.appeal) return "Ya has pedido que se revise.";
  return now - Date.parse(item.at) > APPEAL_DAYS * DAY ? "Han pasado más de 30 días." : null;
}
export function sendAppeal(state: SocialState, { caseId, text, at }: Op<"appeal_send">): Result<SocialState, Failure> {
  const item = findMeasure(state, caseId);
  if (!item) return no("Esta medida ya no está disponible.");
  const problem = appealError(item, state.ownerId, Date.parse(at));
  if (problem) return no(problem);
  if (!fits(text, 1, 1000)) return no("Cuéntalo en 1.000 caracteres como máximo.");
  return ok({ ...state, measureCases: put(state.measureCases, { ...item, appeal: { text: text.trim(), at } }) });
}

/** Everyone of the team who could decide an appeal: with the permission, and neither who acted nor the person. */
export function appealReviewers(state: SocialState, space: SocialSpace, item: MeasureCase): string[] {
  const team = new Set([space.ownerId, ...(space.admins ?? []), ...(space.moderators ?? []), ...(space.presentation?.roles.flatMap((role) => role.memberIds) ?? [])]);
  return [...team].filter((id): id is string =>
    !!id && id !== item.actorId && id !== item.targetId && allows(state, space, measurePermissions(item.kind, item.content?.kind), id));
}
/** Who answers: the operators when the owner acted, the owner alone when nobody else is left, or anyone else from the team. */
export function appealRoute(state: SocialState, item: MeasureCase): "operators" | "owner" | "team" {
  const space = spaceOf(state, item.spaceId);
  if (item.byOwner || !space) return "operators";
  const others = appealReviewers(state, space, item);
  return others.some((id) => id !== space.ownerId) ? "team" : others.length ? "owner" : "operators";
}
export const isOperator = (state: SocialState) => !!state.installationOperators?.some((row) => row.id === state.ownerId);
export function canDecideAppeal(state: SocialState, item: MeasureCase) {
  const space = spaceOf(state, item.spaceId), me = state.ownerId;
  if (!item.appeal || item.appeal.decision || item.lifted || item.targetId === me || item.actorId === me) return false;
  return appealRoute(state, item) === "operators" ? isOperator(state) && space?.ownerId !== me : appealReviewers(state, space!, item).includes(me);
}
/** Whether `next` is milder than what the person has now. */
export const isMilder = (item: Pick<MeasureCase, "kind" | "expiresAt">, next: { kind: MeasureKind; expiresAt: string | null }) =>
  next.kind === item.kind
    ? next.expiresAt !== null && (item.expiresAt === null || Date.parse(next.expiresAt) < Date.parse(item.expiresAt)) && (item.kind === "mute" || item.kind === "ban")
    : next.kind !== "remove" && severity(next.kind) < severity(item.kind);
export function decideAppeal(state: SocialState, { caseId, outcome, reply, reduced, at }: Op<"appeal_decide">): Result<SocialState, Failure> {
  const item = findMeasure(state, caseId);
  if (!item || !canDecideAppeal(state, item)) return no("Este recurso lo tiene que decidir otra persona.");
  if (!fits(reply, 1, 500)) return no("Escribe una respuesta de hasta 500 caracteres.");
  if ((outcome === "reduced") !== !!reduced) return no("Elige en qué se queda la medida.");
  const decision = { outcome, reply: reply.trim(), at, deciderId: state.ownerId, ...(appealRoute(state, item) === "owner" && { alone: true }) };
  const appeal = { ...item.appeal!, decision };
  if (outcome === "upheld") return ok({ ...state, measureCases: put(state.measureCases, { ...item, appeal }) });
  if (!reduced) {
    const next = undo(state, item, at);
    return ok({ ...next, measureCases: put(next.measureCases, { ...item, appeal, lifted: { at, reason: decision.reply } }) });
  }
  if (!isMilder(item, reduced) || !validEnd(reduced.kind, reduced.expiresAt, at)) return no("Rebajar es elegir algo más leve o más corto.");
  const changed: MeasureCase = { ...item, ...reduced, appeal, original: { kind: item.kind, expiresAt: item.expiresAt } };
  // What was withdrawn stays so: only the sanction is milder. After a shorter ban or an exit the person is still out.
  const next = reduced.kind === "ban" || reduced.kind === "kick" ? state : undo(state, item, at, true);
  const live = reduced.kind === "mute" || reduced.kind === "kick" || reduced.kind === "ban" ? reduced.kind : null;
  return ok({
    ...next,
    measureCases: put(next.measureCases, changed),
    moderationActions: next.moderationActions?.map((action) => (action.id === item.id && live ? { ...action, kind: live, expiresAt: reduced.expiresAt, revokedAt: undefined } : action)),
  });
}
