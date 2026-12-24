import { parseMedia, parseSticker } from "../social/message-content";
import { messageTime, type SocialMessage, type SocialState } from "../social/model";
import { emojiCount } from "./rich-text";

export type ChatRow =
  | { kind: "day"; id: string; at: string }
  | { kind: "unread"; id: string; count: number }
  | MessageChatRow;
export interface MessageChatRow {
  kind: "message";
  id: string;
  message: SocialMessage;
  first: boolean;
  last: boolean;
  /** Its bubble touches the one above, so both can be drawn as one shape. */
  joined: boolean;
  /** Pictures sent one after another, `message` included, that are shown as one mosaic. */
  album?: SocialMessage[];
}

const groupMs = 5 * 60_000;
const standalone = (message: SocialMessage) =>
  message.kind === "narration" || message.kind === "system" || message.kind === "roll" || !!message.deletedAt;
/** Two messages that read as one turn: same voice, same day and less than five minutes apart. */
export const sameTurn = (a: SocialMessage, b: SocialMessage) =>
  a.authorId === b.authorId &&
  a.mask?.id === b.mask?.id &&
  !standalone(a) &&
  !standalone(b) &&
  messageTime(b.createdAt) - messageTime(a.createdAt) < groupMs &&
  sameDay(a.createdAt, b.createdAt);

export function sameDay(a: string | number, b: string | number) {
  const left = new Date(a), right = new Date(b);
  return left.getDate() === right.getDate() && left.getMonth() === right.getMonth() && left.getFullYear() === right.getFullYear();
}
const guarded = (message: SocialMessage) => !!message.expiresAt || !!message.maxViews || !!message.unlockPrice;
/** Emojis of a message that is shown large and without bubble, or 0. */
export function looseEmojis(message: SocialMessage) {
  if (guarded(message) || message.replyTo || message.body.length > 60) return 0;
  const count = emojiCount(message.body);
  return count <= 6 ? count : 0;
}
const boxed = (message: SocialMessage) =>
  (message.kind ?? "text") === "text" && !message.deletedAt && !looseEmojis(message) && (guarded(message) || !parseSticker(message.body));
const hasReactions = (message: SocialMessage) => Object.values(message.reactions ?? {}).some((people) => people.length);
const isPicture = (message: SocialMessage) =>
  !guarded(message) && !message.deletedAt && (message.kind ?? "text") === "text" && parseMedia(message.body)?.kind === "image";
const albumLimit = 10;

/** Rows of a conversation. `messages` go from oldest to newest and `unreadFrom` is the first one not seen. */
export function chatRows(messages: readonly SocialMessage[], unreadFrom?: string | null): ChatRow[] {
  const rows: ChatRow[] = [];
  const unreadAt = unreadFrom ? messages.findIndex((message) => message.id === unreadFrom) : -1;
  for (let index = 0; index < messages.length; index++) {
    const message = messages[index], previous = messages[index - 1];
    if (!previous || !sameDay(previous.createdAt, message.createdAt))
      rows.push({ kind: "day", id: "day:" + new Date(message.createdAt).toDateString(), at: message.createdAt });
    if (index === unreadAt) rows.push({ kind: "unread", id: "unread", count: messages.length - index });
    const first = !previous || index === unreadAt || !sameTurn(previous, message);
    let end = index;
    if (isPicture(message))
      while (
        end + 1 < messages.length && end + 1 !== unreadAt && end + 1 - index < albumLimit &&
        !messages[end + 1].replyTo && isPicture(messages[end + 1]) && sameTurn(messages[end], messages[end + 1])
      ) end++;
    const next = messages[end + 1];
    rows.push({
      kind: "message",
      id: message.id,
      message,
      first,
      last: !next || end + 1 === unreadAt || !sameTurn(messages[end], next),
      joined: !first && boxed(previous) && boxed(message) && !hasReactions(previous) && previous.bubble === message.bubble,
      ...(end > index ? { album: messages.slice(index, end + 1) } : {}),
    });
    index = end;
  }
  return rows;
}
const sameAlbum = (a?: SocialMessage[], b?: SocialMessage[]) =>
  a === b || (!!a && a.length === b?.length && a.every((message, index) => message === b[index]));
export const sameChatRow = (a: ChatRow, b: ChatRow) =>
  a === b ||
  (a.kind === "message" && b.kind === "message"
    ? a.message === b.message && a.first === b.first && a.last === b.last && a.joined === b.joined && sameAlbum(a.album, b.album)
    : a.kind === b.kind && a.id === b.id && (a.kind !== "unread" || b.kind !== "unread" || a.count === b.count));
/** Place of a message in the rows, also when it is inside a mosaic. */
export const rowOfMessage = (rows: readonly ChatRow[], id: string) =>
  rows.findIndex((row) => row.kind === "message" && (row.id === id || !!row.album?.some((message) => message.id === id)));

/** Whether what is unread speaks to this account: a direct, a mention or an answer to something it said. */
export function callsForMe(state: SocialState, id: string, unread: number): boolean {
  if (!unread) return false;
  if (id.startsWith("dm:")) return true;
  let left = unread;
  for (let index = state.messages.length - 1; index >= 0 && left > 0; index--) {
    const message = state.messages[index];
    if (message.channelId !== id || message.authorId === state.ownerId || message.deletedAt || state.blocked.includes(message.authorId)) continue;
    left--;
    if (message.mentions?.includes(state.ownerId)) return true;
    const answered = message.replyTo?.id;
    if (answered && state.messages.some((item) => item.id === answered && item.authorId === state.ownerId)) return true;
  }
  return false;
}

export function dayLabel(at: string, now: number) {
  const date = new Date(at);
  if (sameDay(at, now)) return "Hoy";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (sameDay(at, yesterday.getTime())) return "Ayer";
  const text = date.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(date.getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" }),
  });
  return text[0].toUpperCase() + text.slice(1);
}
export const clockLabel = (at: string) => new Date(at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
/** Time for a list: the hour today, then the day and later the date. */
export function shortWhen(at: string, now: number) {
  if (sameDay(at, now)) return clockLabel(at);
  const label = dayLabel(at, now);
  if (label === "Ayer") return label;
  const date = new Date(at);
  return now - date.getTime() < 6 * 86_400_000
    ? date.toLocaleDateString("es-ES", { weekday: "short" })
    : date.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}
