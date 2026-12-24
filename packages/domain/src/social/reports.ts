import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { canReadChannel } from "../channels/access";
import { canReadConversation } from "./conversations";
import type { ChannelMutation, ChatMutation } from "./features";
import { messagePreview } from "./message-content";
import type { MemberReport, SocialSpace, SocialState } from "./model";
import { hasSpacePermission, memberRank } from "./roles";

const fail = (message: string) => err(new ValidationFailure(message));
const EXCERPT_LIMIT = 500;

export const handlesReports = (state: SocialState, space: SocialSpace) =>
  hasSpacePermission(state, space, "delete_messages") || hasSpacePermission(state, space, "ban_members");
/** Whether this account can see and close a report: never one about itself or about someone of its rank. */
export function canResolveReport(state: SocialState, report: MemberReport) {
  const space = state.spaces.find((item) => item.id === report.spaceId);
  return !!space && report.userId !== state.ownerId && handlesReports(state, space) &&
    memberRank(space, state.ownerId) > memberRank(space, report.userId);
}

/** A second open report of the same thing changes nothing. */
function addReport(state: SocialState, report: MemberReport): Result<SocialState, Failure> {
  if (!report.id || !report.reason.trim() || report.reason.length > 500) return fail("Explica el motivo en 500 caracteres como máximo.");
  if (report.userId === state.ownerId) return fail("No puedes denunciarte.");
  const reports = state.memberReports ?? [];
  const repeated = reports.some((item) => item.id === report.id ||
    (!item.resolution && item.userId === report.userId && item.spaceId === report.spaceId && item.messageId === report.messageId));
  return ok(repeated ? state : { ...state, memberReports: [...reports, report] });
}

export function reportMessage(
  state: SocialState,
  { id, messageId, reason, category, at }: Extract<ChatMutation, { type: "message_report" }>,
): Result<SocialState, Failure> {
  const message = state.messages.find((item) => item.id === messageId);
  if (!message || message.deletedAt) return fail("Este mensaje ya no está disponible.");
  const channel = state.channels.find((item) => item.id === message.channelId);
  if (channel ? !canReadChannel(state, channel) : !canReadConversation(state, message.channelId))
    return fail("No tienes acceso a esta conversación.");
  return addReport(state, {
    id,
    messageId,
    channelId: message.channelId,
    userId: message.authorId,
    userName: message.authorName,
    spaceId: channel?.spaceId ?? state.conversations?.find((item) => item.id === message.channelId)?.spaceId ?? null,
    excerpt: messagePreview(message.body).slice(0, EXCERPT_LIMIT),
    reason: reason.trim(),
    ...(category && { category }),
    createdAt: at,
  });
}

export const reportMember = (
  state: SocialState,
  { id, userId, spaceId, reason, category, at }: Extract<ChannelMutation, { type: "member_report" }>,
): Result<SocialState, Failure> =>
  spaceId && !state.spaces.some((space) => space.id === spaceId)
    ? fail("El Entorno no está disponible.")
    : addReport(state, { id, userId, spaceId, reason: reason.trim(), ...(category && { category }), createdAt: at });

export function resolveReport(
  state: SocialState,
  { reportId, outcome, note, at }: Extract<ChannelMutation, { type: "report_resolve" }>,
): Result<SocialState, Failure> {
  const report = state.memberReports?.find((item) => item.id === reportId);
  if (!report || !canResolveReport(state, report)) return fail("Esta denuncia ya no está disponible para ti.");
  if (note.length > 500) return fail("La nota admite 500 caracteres.");
  if (report.resolution) return ok(state);
  const resolution = { outcome, note: note.trim(), actorId: state.ownerId, at };
  return ok({
    ...state,
    memberReports: state.memberReports!.map((item) => {
      const same = item === report || (outcome === "acted" && !!report.messageId && item.messageId === report.messageId);
      if (!same || item.resolution) return item;
      const { excerpt: _, ...rest } = item;
      return { ...rest, resolution };
    }),
  });
}
