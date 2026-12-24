import type { Href } from "expo-router";
import { canReadConversation, canReadEntry, canReadWikiPage, measuresOf, memberView, messageLine, openOffer, type MeasureKind, type SocialState } from "@nhur/domain";
import type { LocalSocialState } from "@/data/social/local-state";
import { useContentQuery } from "@/features/content/derived";
import { useSocialSelector } from "@/features/social/social-context";
import { changeDevicePrefs, useDevicePrefs, useDevicePrefsReady, type DevicePrefs } from "@/hooks/use-device-prefs";
import { routes } from "@/ui";

export type NoticeKind = "reply" | "mention" | "reaction" | "comment" | "moderation" | "wiki" | "direct";
/** Where an answer goes without leaving the list. */
export type ReplyTarget = { to: "message"; conversationId: string; messageId: string } | { to: "comment"; commentId: string };
/** One thing that someone did and that concerns this account. */
export interface NoticeEvent {
  id: string;
  kind: NoticeKind;
  /** Events about the same thing are told together. */
  about: string;
  userId: string;
  name: string;
  spaceId: string | null;
  /** What follows the names, for one person and for several. */
  does: [string, string];
  preview?: string;
  /** Null for reactions, which carry no date. */
  at: string | null;
  /** Date of the event, or of what it is about. Only for ordering. */
  order: string;
  href: Href;
  conversationId?: string;
  reply?: ReplyTarget;
  /** The text already names who acts, such as a Space. */
  plain?: boolean;
  /** Opens in place, with its reason and how to appeal. */
  measureId?: string;
}
/** A line of the list: one or several events about the same thing. */
export interface ActivityNotice {
  id: string;
  kind: NoticeKind;
  people: { id: string; name: string }[];
  spaceId: string | null;
  text: string;
  preview?: string;
  at: string | null;
  order: string;
  href: Href;
  reply?: ReplyTarget;
  measureId?: string;
  unread: boolean;
  events: string[];
}
const measures: Record<MeasureKind, string> = {
  remove: "retiró algo que publicaste", warn: "te ha dado un aviso", mute: "ha silenciado tus mensajes", kick: "te ha sacado", ban: "ha suspendido tu acceso",
};
/** Opens a chat at one message. */
const messageHref = (conversationId: string, message: string): Href => ({ pathname: "/chat", params: { id: conversationId, message } });
const entryHref = (id: string, comment: string): Href => ({ pathname: "/entry", params: { id, focus: "comments", comment } });

/** What other people did that concerns this account, newest first. Derived from data this account can already read. */
export function noticeEvents(state: SocialState): NoticeEvent[] {
  const me = state.ownerId, events: NoticeEvent[] = [];
  const blocked = new Set(state.blocked), readable = new Map<string, boolean>();
  const canRead = (id: string) => {
    if (!readable.has(id)) readable.set(id, canReadConversation(state, id));
    return readable.get(id)!;
  };
  const channels = new Map(state.channels.map((channel) => [channel.id, channel]));
  const mine = new Set(state.messages.filter((message) => message.authorId === me).map((message) => message.id));
  const directs = new Map<string, NoticeEvent>();
  for (const message of state.messages) {
    if (message.deletedAt || !canRead(message.channelId)) continue;
    const conversationId = message.channelId, spaceId = channels.get(conversationId)?.spaceId ?? null;
    const href = messageHref(conversationId, message.id);
    if (message.authorId === me) {
      const people = new Map<string, string[]>();
      for (const [emoji, ids] of Object.entries(message.reactions ?? {}))
        for (const id of ids) if (id !== me && !blocked.has(id)) people.set(id, [...(people.get(id) ?? []), emoji]);
      for (const [userId, emojis] of people)
        events.push({ id: `react:${message.id}:${userId}`, kind: "reaction", about: message.id, userId, name: memberView(state, userId, spaceId).name, spaceId, does: [`reaccionó ${emojis.join("")} a tu mensaje`, "reaccionaron a tu mensaje"], preview: messageLine(state, message), at: null, order: message.createdAt, href, conversationId });
      continue;
    }
    if (blocked.has(message.authorId)) continue;
    const reply = !!message.replyTo && mine.has(message.replyTo.id), mention = !!message.mentions?.includes(me);
    const base = { id: message.id, userId: message.authorId, name: message.mask?.name ?? message.authorName, spaceId, preview: messageLine(state, message), at: message.createdAt, order: message.createdAt, href, conversationId, reply: { to: "message", conversationId, messageId: message.id } as const };
    const place = channels.get(conversationId)?.name;
    const where = place ? ` en ${place}` : "";
    if (reply || mention) events.push({ ...base, kind: reply ? "reply" : "mention", about: conversationId, does: reply ? [`te respondió${where}`, `te respondieron${where}`] : [`te mencionó${where}`, `te mencionaron${where}`] });
    // Directs already have their own place in Chats. Here they only serve the floating notice.
    else if (conversationId.startsWith("dm:")) directs.set(conversationId, { ...base, kind: "direct", about: conversationId, does: ["te ha escrito", "te han escrito"] });
  }
  events.push(...directs.values());
  const entries = new Map(state.entries.filter((entry) => canReadEntry(state, entry)).map((entry) => [entry.id, entry]));
  const comments = new Map((state.comments ?? []).map((comment) => [comment.id, comment]));
  for (const comment of comments.values()) {
    if (comment.deletedAt) continue;
    const entry = comment.target === "entry" ? entries.get(comment.targetId) : undefined;
    const page = comment.target === "wiki" ? state.wikiPages?.find((item) => item.id === comment.targetId) : undefined;
    if ((comment.target === "entry" && !entry) || (comment.target === "wiki" && !(page && canReadWikiPage(state, page)))) continue;
    const href: Href = entry ? entryHref(entry.id, comment.id) : page ? routes.wikiPage(page.id) : comment.targetId === me ? routes.profile(comment.spaceId) : routes.member(comment.targetId, comment.spaceId);
    if (comment.authorId === me) {
      for (const userId of comment.likes)
        if (userId !== me && !blocked.has(userId))
          events.push({ id: `like:${comment.id}:${userId}`, kind: "reaction", about: comment.id, userId, name: memberView(state, userId, comment.spaceId).name, spaceId: comment.spaceId, does: ["dio me gusta a tu comentario", "dieron me gusta a tu comentario"], preview: comment.body, at: null, order: comment.createdAt, href });
      continue;
    }
    if (blocked.has(comment.authorId)) continue;
    const answered = !!comment.parentId && comments.get(comment.parentId)?.authorId === me;
    const wall = comment.target === "profile" && comment.targetId === me;
    const about = entry?.authorId === me ? entry : undefined;
    if (!answered && !wall && !about) continue;
    events.push({
      id: comment.id,
      kind: answered ? "reply" : "comment",
      about: answered ? comment.parentId! : comment.targetId,
      userId: comment.authorId,
      name: comment.authorName,
      spaceId: comment.spaceId,
      does: answered ? ["respondió a tu comentario", "respondieron a tu comentario"] : about ? [`comentó «${about.title}»`, `comentaron «${about.title}»`] : ["escribió en tu muro", "escribieron en tu muro"],
      preview: comment.body,
      at: comment.createdAt,
      order: comment.createdAt,
      href,
      reply: { to: "comment", commentId: comment.id },
    });
  }
  const team = (id: string, spaceId: string, text: string, order: string, at: string | null, href: Href, preview?: string, kind: NoticeKind = "moderation") =>
    events.push({ id, kind, about: id, userId: "", name: "", spaceId, does: [text, text], preview, at, order, href, plain: true });
  for (const page of state.wikiPages ?? [])
    if (page.authorId === me && (page.status === "approved" || page.status === "rejected"))
      team(`wiki-${page.id}-${page.status}`, page.spaceId, page.status === "approved" ? `«${page.title}» ya está en la wiki` : `«${page.title}» necesita cambios`, page.updatedAt, page.updatedAt, routes.wikiPage(page.id), page.reviewNote, "wiki");
  for (const entry of state.entries)
    if (entry.authorId === me && entry.spaceId && entry.moderation)
      team(`entry-${entry.id}-${entry.moderation.kind}`, entry.spaceId, `El equipo ${entry.moderation.kind === "hide" ? "ocultó" : "retiró"} «${entry.title}»`, entry.createdAt, null, routes.entry(entry.id), entry.moderation.reason);
  for (const { id: spaceId, name } of state.spaces) {
    for (const measure of measuresOf(state, spaceId)) {
      if (measure.targetId !== me) continue;
      const decision = measure.appeal?.decision;
      team(measure.id, spaceId, `${name} ${measures[measure.kind]}`, measure.at, measure.at, routes.space(spaceId), measure.reason);
      events.at(-1)!.measureId = measure.id;
      if (decision) {
        team(`${measure.id}-appeal`, spaceId, `Han respondido a tu recurso en ${name}`, decision.at, decision.at, routes.space(spaceId), decision.reply);
        events.at(-1)!.measureId = measure.id;
      }
    }
    const offer = openOffer(state, spaceId, Date.now());
    if (offer?.toId === me) team(offer.id, spaceId, `Quieren darte ${name}`, offer.at, offer.at, routes.space(spaceId), "Decide si quieres llevarlo tú.");
  }
  return events.sort((a, b) => b.order.localeCompare(a.order));
}

export const useNoticeEvents = (): NoticeEvent[] =>
  useContentQuery(
    "notice-events",
    (s) => [s.messages, s.comments, s.entries, s.channels, s.conversations, s.spaces, s.memberships, s.blocked, s.wikiPages, s.moderationActions, s.measureCases, s.ownershipOffers, s.directContacts, s.spaceProfiles],
    noticeEvents,
  );

type Marks = Pick<DevicePrefs, "noticesReadUntil" | "noticesFrom">;
const isRead = (event: NoticeEvent, marks: Marks, lastRead: LocalSocialState["lastRead"], one: Set<string>) =>
  one.has(event.id) ||
  (event.at === null
    ? event.order <= marks.noticesFrom
    : (event.at <= marks.noticesReadUntil ||
      // Reading the conversation is reading its replies and mentions.
      (!!event.conversationId && (event.at <= (lastRead?.[event.conversationId] ?? "") || event.at <= (lastRead?.["*"] ?? "")))));

const names = (people: { name: string }[]) =>
  people.length === 1 ? people[0].name : people.length === 2 ? `${people[0].name} y ${people[1].name}` : `${people[0].name} y ${people.length - 1} más`;
/** Groups what is about the same thing. What is new stays apart from what was already seen. */
export function groupNotices(events: readonly NoticeEvent[], unread: (event: NoticeEvent) => boolean): ActivityNotice[] {
  const groups = new Map<string, { unread: boolean; events: NoticeEvent[] }>();
  for (const event of events) {
    const fresh = unread(event), key = `${fresh ? "new" : "old"}:${event.kind}:${event.about}`;
    const group = groups.get(key);
    if (group) group.events.push(event);
    else groups.set(key, { unread: fresh, events: [event] });
  }
  return [...groups].map(([id, group]) => {
    const first = group.events[0], people = [...new Map(group.events.map((event) => [event.userId, { id: event.userId, name: event.name }])).values()];
    return {
      id,
      kind: first.kind,
      people: first.plain ? [] : people,
      spaceId: first.spaceId,
      text: first.plain ? first.does[0] : `${names(people)} ${first.does[people.length > 1 ? 1 : 0]}`,
      preview: first.preview,
      at: first.at,
      order: first.order,
      href: first.href,
      reply: first.reply,
      measureId: first.measureId,
      unread: group.unread,
      events: group.events.map((event) => event.id),
    };
  });
}
export function useNotices(): ActivityNotice[] {
  const events = useNoticeEvents(), lastRead = useSocialSelector((s) => s.lastRead);
  const noticesReadUntil = useDevicePrefs((prefs) => prefs.noticesReadUntil), noticesRead = useDevicePrefs((prefs) => prefs.noticesRead), noticesFrom = useDevicePrefs((prefs) => prefs.noticesFrom);
  // Until the marks are read from the device, calling everything new would be a false alarm.
  const loaded = useDevicePrefsReady(), one = new Set(noticesRead);
  return groupNotices(events.filter((event) => event.kind !== "direct"), (event) => loaded && !isRead(event, { noticesReadUntil, noticesFrom }, lastRead, one)).slice(0, 100);
}
export const useUnreadNotices = () => useNotices().filter((notice) => notice.unread).length;

/** Enough for everything that a device keeps, without growing for ever. */
const KEPT = 1500;
export const readNotices = (ids: readonly string[]) =>
  changeDevicePrefs(({ noticesRead }) => ({ noticesRead: [...new Set([...noticesRead, ...ids])].slice(-KEPT) }));
export const readAllNotices = (events: readonly NoticeEvent[]) =>
  changeDevicePrefs(({ noticesRead }) => {
    // Dated notices are covered by the mark. The rest have to be remembered one by one.
    const undated = events.filter((event) => event.at === null).map((event) => event.id);
    return { noticesReadUntil: new Date().toISOString(), noticesRead: [...new Set([...noticesRead.filter((id) => /^(react|like|entry):?/.test(id)), ...undated])].slice(-KEPT) };
  });
