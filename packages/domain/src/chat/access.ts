import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { canReadChannel, canWriteChannel, isChannelStaff, normalizeChannel } from "../channels/access";
import { veilOf } from "../safety/access";
import { ratingRole } from "../safety/handlers";
import { canReadConversation } from "../social/conversations";
import { MESSAGE_LIMIT, type MessageKind } from "../social/features";
import { messageExpired, messageUnlocked } from "../social/message-lifecycle";
import { parseMedia, parseSticker } from "../social/message-content";
import { messageTime, type SocialChannel, type SocialConversation, type SocialMessage, type SocialSpace, type SocialState } from "../social/model";
import { hasSpacePermission, memberRank } from "../social/roles";

const no = (message: string) => err(new ValidationFailure(message));

/** Where a conversation lives. */
export interface ConversationPlace {
  kind: "channel" | "direct" | "group" | "missing";
  peerId: string | null;
  conversation: SocialConversation | undefined;
  channel: SocialChannel | undefined;
  space: SocialSpace | undefined;
}
export function conversationPlace(state: SocialState, id: string): ConversationPlace {
  const conversation = state.conversations?.find((item) => item.id === id);
  const channelId = conversation ? conversation.channelId : id;
  const channel = state.channels.find((item) => item.id === channelId);
  const spaceId = conversation?.spaceId ?? channel?.spaceId;
  return {
    kind: conversation ? "group" : id.startsWith("dm:") ? "direct" : channel ? "channel" : "missing",
    peerId: !conversation && id.startsWith("dm:") ? id.slice(3) : null,
    conversation,
    channel,
    space: spaceId ? state.spaces.find((item) => item.id === spaceId) : undefined,
  };
}
/** Whether this account can write here now. The message says why not. */
export function canWriteConversation(state: SocialState, id: string): Result<true, Failure> {
  const { kind, channel, peerId } = conversationPlace(state, id);
  if (kind === "channel") return canWriteChannel(state, channel!);
  if (kind === "missing" || !canReadConversation(state, id)) return no("Esta conversación no está disponible.");
  if (peerId && state.ownerId !== "demo-v1" && !state.directContacts?.some((contact) => contact.userId === peerId && contact.canSend))
    return no("Esta persona no recibe mensajes directos ahora.");
  return channel ? canWriteChannel(state, channel) : ok(true);
}

/** Seconds between messages of this account. The team never waits. */
export function writingPause(state: SocialState, id: string) {
  const { channel, space } = conversationPlace(state, id);
  if (!space || isChannelStaff(state, space)) return 0;
  return Math.max(channel?.slowMode ?? 0, space.presentation?.slowMode ?? 0);
}
/** Moment when this account can write again, or 0. */
export function writingResumesAt(state: SocialState, id: string) {
  const pause = writingPause(state, id);
  if (!pause) return 0;
  const last = state.messages.reduce(
    (latest, message) => (message.channelId === id && message.authorId === state.ownerId ? Math.max(latest, messageTime(message.createdAt)) : latest),
    0,
  );
  return last ? last + pause * 1000 : 0;
}

const links = /https?:\/\/|www\./i;
/** What the Channel does not accept from a new or edited message, or null. */
export function contentProblem(
  state: SocialState,
  id: string,
  content: { kind: MessageKind; body: string; masked: boolean; edited?: boolean },
): string | null {
  if (!content.body.trim() || content.body.length > MESSAGE_LIMIT) return "Escribe un mensaje de hasta 4.000 caracteres.";
  const { channel, space } = conversationPlace(state, id);
  if (!channel || !space) return content.masked ? "Las Máscaras viven dentro de un Entorno." : null;
  const { features } = normalizeChannel(channel);
  if (!content.edited) {
    if (content.masked && features.masks === "off") return "Este Canal no usa Máscaras.";
    if (!content.masked && features.masks === "required" && content.kind !== "ooc")
      return "Elige una Máscara para hablar aquí, o usa /ooc para salir del personaje.";
  }
  if (content.kind === "roll" && !features.dice) return "Este Canal no usa dados.";
  const media = parseMedia(content.body);
  if (media && !features.media) return "Este Canal no admite archivos.";
  if (!media && !isChannelStaff(state, space) && links.test(content.body) && !(features.links && (space.presentation?.allowLinks ?? true)))
    return "Este Canal no admite enlaces.";
  return null;
}

export interface MessageRights {
  /** The content can be seen now, so it can also be copied and quoted. */
  open: boolean;
  react: boolean;
  reply: boolean;
  edit: boolean;
  remove: boolean;
  /** Removing it is an act of moderation. */
  moderates: boolean;
  pin: boolean;
  report: boolean;
  /** Can say who it is for. */
  rate: boolean;
}
export const canPin = (state: SocialState, id: string) => {
  const { kind, space, conversation } = conversationPlace(state, id);
  if (kind === "direct") return canReadConversation(state, id);
  if (!space) return conversation?.ownerId === state.ownerId;
  return hasSpacePermission(state, space, "manage_channels") || hasSpacePermission(state, space, "delete_messages");
};
export function messageRights(state: SocialState, message: SocialMessage, now = Date.now()): MessageRights {
  const { channel, space, kind } = conversationPlace(state, message.channelId);
  const own = message.authorId === state.ownerId;
  const live = !message.deletedAt && !messageExpired(message, now) && message.kind !== "system";
  const readable = channel && kind === "channel"
    ? state.memberships.includes(channel.spaceId) && canReadChannel(state, channel)
    : canReadConversation(state, message.channelId);
  const writable = canWriteConversation(state, message.channelId).ok;
  const moderates =
    !own && !!space && hasSpacePermission(state, space, "delete_messages") &&
    memberRank(space, state.ownerId) > memberRank(space, message.authorId);
  // Not for this age or hidden in Settings: there is nothing to answer or copy.
  const shown = !["closed", "hide"].includes(veilOf(state, message.rating, own));
  const open = live && shown && messageUnlocked(state, message) && (own || !message.maxViews);
  return {
    open,
    react: live && shown && readable && (!channel || normalizeChannel(channel).features.reactions),
    reply: open && writable,
    edit: own && live && writable && message.kind !== "roll" && !parseMedia(message.body) && !parseSticker(message.body) && !message.body.startsWith("[nhur:"),
    remove: !message.deletedAt && (own || moderates),
    moderates,
    pin: live && canPin(state, message.channelId),
    report: !own && live,
    rate: live && readable && !!ratingRole(state, { kind: "message", id: message.id }),
  };
}
