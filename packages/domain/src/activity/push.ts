import { conversationPlace } from "../chat/access";
import { hasConversationMark } from "../chat/marks";
import { messageLine, messageSpeaker } from "../chat/preview";
import { plainText } from "../chat/rich-text";
import { canReadWikiPage } from "../content/wiki";
import { FILTERS_ACTOR } from "../governance/measures";
import type { MeasureCase, MeasureKind } from "../governance/types";
import { memberView } from "../identity/member-view";
import type { ChannelForward } from "../portability/types";
import { canOpenSpace, channelRating, coveredLine, entryRating, placedRating, spaceRating } from "../safety/access";
import { reachesAge } from "../safety/age";
import { quietHour } from "../safety/privacy";
import { strictestRating } from "../safety/rating";
import type { ContentRating } from "../safety/types";
import { canReadConversation } from "../social/conversations";
import type { SocialComment } from "../social/features";
import type { SocialMessage, SocialState } from "../social/model";
import { canReadEntry } from "../social/publishing";

/** Where a push leads. It comes back from the phone as loose data: read it with `pushTarget`. */
export type PushTarget =
  | { to: "chat"; id: string; message?: string }
  | { to: "entry"; id: string; comment: string }
  | { to: "wiki"; id: string }
  | { to: "wall"; id: string; space?: string }
  | { to: "measure"; id: string };
/** Something that someone has just done and that can speak to one person. What is only news is a dot inside the app. */
export type PushEvent =
  | { kind: "message"; message: SocialMessage }
  | { kind: "comment"; comment: SocialComment }
  /** Someone brings this account into a private group. */
  | { kind: "group"; conversationId: string; byId: string }
  | { kind: "move"; forward: ChannelForward }
  /** Just taken, or with the answer to its appeal. */
  | { kind: "measure"; measure: MeasureCase };
export interface Push {
  /** The phone keeps together what has the same one. */
  thread: string;
  title: string;
  body: string;
  target: PushTarget;
}

const taken: Record<MeasureKind, string> = {
  remove: "retiró algo que publicaste", warn: "te ha dado un aviso", mute: "ha silenciado tus mensajes", kick: "te ha sacado", ban: "ha suspendido tu acceso",
};
export const measureNotice = (place: string, kind: MeasureKind) => `${place} ${taken[kind]}`;
export const appealNotice = (place: string) => `Han respondido a tu recurso en ${place}`;

const LINE = 180;
const line = (text: string) => (text.length > LINE ? `${text.slice(0, LINE - 1)}…` : text);
/** A lock screen is in front of every door, so what asks for a warning is never told there, whatever this device chose to show. */
const covered = (state: SocialState, rating: ContentRating | undefined) => coveredLine(state, { authorId: "", rating }, true);

function messagePush(state: SocialState, message: SocialMessage): Push | null {
  const { channelId: thread, authorId } = message, me = state.ownerId;
  if (authorId === me || message.deletedAt || state.blocked.includes(authorId) || !canReadConversation(state, thread)) return null;
  const { kind, channel, conversation, space } = conversationPlace(state, thread);
  const answered = !!message.replyTo && state.messages.some((item) => item.id === message.replyTo!.id && item.authorId === me);
  if (kind !== "direct" && !answered && !message.mentions?.includes(me)) return null;
  // What is not for this age could not be opened either.
  if (!reachesAge(state, message.rating?.age ?? 0)) return null;
  const name = messageSpeaker(message), place = [conversation?.name ?? channel?.name, space?.name].filter(Boolean).join(" · ");
  return {
    thread,
    title: kind === "direct" ? name : `${name} ${answered ? "te respondió" : "te mencionó"} en ${place}`,
    body: covered(state, strictestRating(channel && channelRating(state, channel), message.rating)) ?? line(messageLine(state, message)),
    target: { to: "chat", id: thread, message: message.id },
  };
}
function commentPush(state: SocialState, comment: SocialComment): Push | null {
  const { authorId, spaceId } = comment, me = state.ownerId;
  const answered = state.comments?.find((item) => item.id === comment.parentId);
  if (answered?.authorId !== me || authorId === me || comment.deletedAt || state.blocked.includes(authorId)) return null;
  const about = { thread: answered.id, title: `${comment.authorName} respondió a tu comentario` };
  const said = (rating: ContentRating | undefined) => covered(state, rating) ?? line(plainText(comment.body).replace(/\s+/g, " ").trim());
  if (comment.target === "entry") {
    const entry = state.entries.find((item) => item.id === comment.targetId);
    return entry && canReadEntry(state, entry) ? { ...about, body: said(entryRating(state, entry)), target: { to: "entry", id: entry.id, comment: comment.id } } : null;
  }
  if (comment.target === "wiki") {
    const page = state.wikiPages?.find((item) => item.id === comment.targetId);
    return page && canReadWikiPage(state, page) ? { ...about, body: said(placedRating(state, page)), target: { to: "wiki", id: page.id } } : null;
  }
  return { ...about, body: said(spaceRating(state, spaceId)), target: { to: "wall", id: comment.targetId, ...(spaceId && { space: spaceId }) } };
}
function groupPush(state: SocialState, id: string, byId: string): Push | null {
  const group = state.conversations?.find((item) => item.id === id);
  if (!group || byId === state.ownerId || state.blocked.includes(byId) || !canReadConversation(state, id)) return null;
  return { thread: id, title: `${memberView(state, byId).name} te ha añadido a un grupo`, body: group.name, target: { to: "chat", id } };
}
function movePush(state: SocialState, { channelId, spaceId, toSpaceId, toChannelId, toName, invited, movedBy }: ChannelForward): Push | null {
  if (!invited.includes(state.ownerId) || state.blocked.includes(movedBy)) return null;
  // A private Space is unknown here until its invitation is accepted. The server knows its age.
  const to = state.spaces.find((space) => space.id === toSpaceId);
  if (to && !canOpenSpace(state, to)) return null;
  const name = state.channels.find((channel) => channel.id === channelId)?.name;
  return {
    thread: channelId,
    title: `${memberView(state, movedBy, spaceId).name} te invita a un Entorno`,
    body: toChannelId ? `El Canal ${name} se ha mudado a otro Entorno, como «${toName}».` : `El Canal ${name} ahora es un Entorno: «${toName}».`,
    target: { to: "chat", id: channelId },
  };
}
function measurePush(state: SocialState, { id, spaceId, targetId, actorId, kind, appeal }: MeasureCase): Push | null {
  // The pause of a filter lasts ten minutes and reaches someone who is writing in the app.
  if (targetId !== state.ownerId || actorId === FILTERS_ACTOR) return null;
  const place = state.spaces.find((space) => space.id === spaceId)?.name ?? "Un Entorno";
  return {
    thread: id,
    title: appeal?.decision ? appealNotice(place) : measureNotice(place, kind),
    // The reason is between the team and this person, so it waits inside.
    body: appeal?.decision ? "Toca para leer la respuesta." : "Lee el motivo y pide una revisión si no estás de acuerdo.",
    target: { to: "measure", id },
  };
}
function read(state: SocialState, event: PushEvent): Push | null {
  switch (event.kind) {
    case "message": return messagePush(state, event.message);
    case "comment": return commentPush(state, event.comment);
    case "group": return groupPush(state, event.conversationId, event.byId);
    case "move": return movePush(state, event.forward);
    case "measure": return measurePush(state, event.measure);
  }
}
/**
 * What this account is told with the app closed, or null. `hour` is the one of its device.
 * The server decides by itself with these same rules (`push_to` and its triggers): a change here goes there too.
 */
export function pushFor(state: SocialState, event: PushEvent, hour: number): Push | null {
  if (state.age?.refused || quietHour(state, hour)) return null;
  const push = read(state, event);
  return push && !hasConversationMark(state, push.thread, "muted") ? push : null;
}

const text = (value: unknown): value is string => typeof value === "string" && !!value && value.length <= 160;
/** What came back from the phone, or null when it leads nowhere that this version knows. */
export function pushTarget(data: unknown): PushTarget | null {
  if (typeof data !== "object" || data === null) return null;
  const { to, id, message, comment, space } = data as Record<string, unknown>;
  if (!text(id)) return null;
  switch (to) {
    case "chat": return { to, id, ...(text(message) && { message }) };
    case "entry": return text(comment) ? { to, id, comment } : null;
    case "wall": return { to, id, ...(text(space) && { space }) };
    case "wiki":
    case "measure": return { to, id };
    default: return null;
  }
}
