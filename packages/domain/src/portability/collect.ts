import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { canReadChannel, normalizeChannel } from "../channels/access";
import { conversationPlace } from "../chat/access";
import { messageLine } from "../chat/preview";
import { canReadWiki, canReadWikiPage } from "../content/wiki";
import { countVotes } from "../content/questions";
import { memberView } from "../identity/member-view";
import { maskIsShut, veilOf } from "../safety/access";
import { isContentRating } from "../safety/rating";
import { canReadConversation } from "../social/conversations";
import { blockUnlocked, entryUnlocked } from "../social/economy";
import { messageExpired, messageUnlocked } from "../social/message-lifecycle";
import { parseMedia } from "../social/message-content";
import type { EntryDraft, SocialChannel, SocialEntry, SocialMessage, SocialSpace, SocialState } from "../social/model";
import { canReadEntry } from "../social/publishing";
import { spacePresentation } from "../spaces/home";
import { canManageSpace } from "../spaces";
import { inRange } from "./options";
import type { ArchivePeople } from "./people";
import type {
  ArchiveAccount, ArchiveChannel, ArchiveConversation, ArchiveDraft, ArchiveEntry, ArchiveLists, ArchiveMessage, ArchiveSpace, ExportOptions, ExportTarget,
} from "./types";

const no = (message: string) => err(new ValidationFailure(message));
/** An archived Channel stops being shown, but whoever could read it can still keep it. */
const opened = (state: SocialState): SocialState => ({ ...state, channels: state.channels.map((channel) => (channel.archivedAt ? { ...channel, archivedAt: undefined } : channel)) });
const readsChannel = (open: SocialState, id: string) => {
  const channel = open.channels.find((item) => item.id === id);
  return !!channel && open.memberships.includes(channel.spaceId) && canReadChannel(open, channel);
};

export interface ExportRights {
  title: string;
  spaceId: string | null;
  channelId: string | null;
  /** Everything of the place. Otherwise, what the account wrote and the Channels it reads. */
  whole: boolean;
}
/** What this account can take of something, or why it cannot. Nobody takes what they cannot read. */
export function exportRights(state: SocialState, target: ExportTarget): Result<ExportRights, Failure> {
  const open = opened(state), gone = "Esto ya no está disponible para ti.";
  if (target.kind === "account") return ok({ title: "Tu cuenta", spaceId: null, channelId: null, whole: true });
  const { id } = target;
  switch (target.kind) {
    case "space": {
      const space = state.spaces.find((item) => item.id === id);
      if (!space) return no(gone);
      if (!state.memberships.includes(id)) return no("Únete al Entorno para guardar una copia.");
      return canReadWiki(state, id) ? ok({ title: space.name, spaceId: id, channelId: null, whole: canManageSpace(state, id) }) : no(gone);
    }
    case "wiki": {
      const space = state.spaces.find((item) => item.id === id);
      return space && canReadWiki(state, id) ? ok({ title: `Wiki de ${space.name}`, spaceId: id, channelId: null, whole: canManageSpace(state, id) }) : no(gone);
    }
    case "channel": {
      const channel = state.channels.find((item) => item.id === id);
      return channel && readsChannel(open, id) ? ok({ title: channel.name, spaceId: channel.spaceId, channelId: id, whole: true }) : no("No tienes acceso a este Canal.");
    }
    case "chat": {
      const { kind, conversation, peerId, space } = conversationPlace(state, id);
      if (kind === "channel") return exportRights(state, { kind: "channel", id });
      if (kind === "missing" || !canReadConversation(open, id)) return no("No tienes acceso a este chat.");
      return ok({ title: conversation?.name ?? memberView(state, peerId!).name, spaceId: space?.id ?? null, channelId: null, whole: true });
    }
    case "entry": {
      const entry = state.entries.find((item) => item.id === id);
      if (!entry || !canReadEntry(open, entry)) return no(gone);
      return entryUnlocked(state, entry) ? ok({ title: entry.title, spaceId: entry.spaceId, channelId: entry.channelId, whole: true }) : no("Abre primero el contenido de esta Entrada.");
    }
    case "mask": {
      const mask = state.masks?.find((item) => item.id === id);
      return mask && !state.blocked.includes(mask.ownerId) && !maskIsShut(state, mask) && (mask.ownerId === state.ownerId || canReadWiki(state, mask.spaceId))
        ? ok({ title: mask.name, spaceId: mask.spaceId, channelId: null, whole: true }) : no(gone);
    }
  }
}

const DOCUMENT = "[nhur:document:v1]\n";
/** Blocks sold for LX that this account has not opened stay out, and so do the pictures that its age does not open. */
export function openBody(state: SocialState, entryId: string, body: string, own = false): string {
  if (!body.startsWith(DOCUMENT) || !(body.includes('"locked"') || body.includes('"rating"'))) return body;
  const closed = (rating: unknown) => isContentRating(rating) && veilOf(state, rating, own) === "closed";
  const said = (id: unknown, content: string) => ({ id, type: "callout", props: { content }, children: [] });
  const open = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(open);
    if (typeof node !== "object" || !node) return node;
    const block = node as { id?: unknown; type?: unknown; props?: { rating?: unknown; images?: unknown }; children?: unknown };
    if (block.type === "locked" && !blockUnlocked(state, entryId, String(block.id))) return said(block.id, "Aquí hay contenido que no habías abierto.");
    if (closed(block.props?.rating)) return said(block.id, "No está disponible para tu cuenta.");
    const images = Array.isArray(block.props?.images) ? (block.props.images as ({ rating?: unknown } | null)[]) : null;
    const kept = images?.filter((image) => !closed(image?.rating));
    if (images?.length && !kept!.length) return said(block.id, "No está disponible para tu cuenta.");
    return { ...block, ...(kept && { props: { ...block.props, images: kept } }), children: open(block.children) };
  };
  try {
    return DOCUMENT + JSON.stringify(open(JSON.parse(body.slice(DOCUMENT.length))));
  } catch {
    // A broken document is never read, so neither is it copied.
    return "";
  }
}

export interface CollectedArchive {
  rights: ExportRights;
  account: ArchiveAccount | null;
  lists: ArchiveLists;
  /** Conversations to read next. `source` is the id in the app, which does not go in the copy. */
  conversations: (Omit<ArchiveConversation, "messages" | "complete"> & { source: string })[];
  leftOut: string[];
}

const stamp = (options: ExportOptions, at: string, editedAt?: string) => (options.dates ? { at, ...(editedAt ? { editedAt } : {}) } : {});

function archiveSpace(space: SocialSpace, whole: boolean): ArchiveSpace {
  const { id, name, description, category, art, accent, rules, visibility } = space;
  const look = spacePresentation(space);
  return {
    id, name, description, category, art, accent, rules, visibility, whole,
    theme: look.theme, customColor: look.customColor, cover: look.cover, avatar: look.avatar, icon: look.icon, tagline: look.tagline, rating: look.rating,
    ...(whole
      ? {
          welcome: look.welcome, language: look.language, tags: look.tags, home: look.home, levels: look.levels, maskTemplates: look.maskTemplates,
          slowMode: look.slowMode, requireReview: look.requireReview, allowLinks: look.allowLinks,
        }
      : {}),
    roles: whole ? look.roles.map(({ memberIds, ...role }) => ({ ...role, members: memberIds.length })) : [],
  };
}
function archiveChannelRow(channel: SocialChannel): ArchiveChannel {
  const { id, spaceId, name, description, kind, groupId, position, access, icon, cover, topic, rules, theme, accent, customColor, slowMode, features, rating, roleAccess } = normalizeChannel(channel);
  return {
    id, spaceId, name, description, kind, groupId, position, icon, cover, topic, rules, theme, accent, customColor, slowMode, features, rating,
    // Outside its Space nobody has those roles, so it stays closed.
    access: roleAccess.some((role) => role.read) ? "invite" : access,
    ...(channel.archivedAt ? { archived: true } : {}),
  };
}
const archiveDraft = (draft: EntryDraft, options: ExportOptions): ArchiveDraft => {
  const { id, spaceId, title, body, art, format, cover, rating, category, tags } = draft;
  return { id, spaceId, title, body, art, format, cover, rating, category, tags, ...(options.dates ? { at: draft.updatedAt } : {}) };
};
function archiveEntry(state: SocialState, entry: SocialEntry, options: ExportOptions, people: ArchivePeople): ArchiveEntry {
  const { id, spaceId, channelId, title, art, format, cover, coverStyle, category, tags, rating, audience } = entry;
  const by = people.of(entry.authorId, entry.authorName);
  const votes = options.reactions ? (state.votes ?? []).filter((vote) => vote.entryId === id) : [];
  const blocks = [...new Set(votes.map((vote) => vote.blockId))].map((blockId) => {
    const own = votes.filter((vote) => vote.blockId === blockId);
    return [blockId, countVotes(Math.max(0, ...own.flatMap((vote) => vote.choices)) + 1, own)] as const;
  });
  return {
    id, spaceId, channelId, title, body: openBody(state, id, entry.body, entry.authorId === state.ownerId), art, format, cover, coverStyle, category, tags, rating, audience,
    by: by.id, author: by.name, ...stamp(options, entry.createdAt, entry.editedAt),
    ...(options.reactions && entry.likeCount ? { likes: entry.likeCount } : {}),
    ...(blocks.length ? { votes: Object.fromEntries(blocks) } : {}),
  };
}

/** Everything but the messages, which are read by parts. Each row lists its fields one by one, so that nothing private slips in later. */
export function collectArchive(state: SocialState, target: ExportTarget, options: ExportOptions, people: ArchivePeople): Result<CollectedArchive, Failure> {
  const allowed = exportRights(state, target);
  if (!allowed.ok) return allowed;
  const rights = allowed.value, open = opened(state), me = state.ownerId;
  const { spaceId, whole } = rights, { kind } = target;
  const account = kind === "account";
  /** Written by this account, or part of a place that it can take whole. */
  const takes = (authorId: string) => !state.blocked.includes(authorId) && (authorId === me || (!account && whole && options.scope === "all"));
  const near = (at: string) => inRange(options, at);
  const inPlace = (row: { spaceId: string | null }) => account || (kind === "space" && row.spaceId === spaceId);

  const entries = state.entries.filter((entry) => {
    if (kind === "entry") return entry.id === target.id;
    if (kind !== "channel" && !inPlace(entry)) return false;
    if (kind === "channel" && entry.channelId !== target.id) return false;
    // What someone wrote is theirs, also in a Space that they have left.
    return takes(entry.authorId) && near(entry.createdAt) && (entry.authorId === me || (canReadEntry(open, entry) && entryUnlocked(state, entry)));
  });
  const wikiPages = kind !== "account" && kind !== "space" && kind !== "wiki" ? [] : (state.wikiPages ?? []).filter((page) =>
    (account || page.spaceId === spaceId) && takes(page.authorId) && (kind === "wiki" || near(page.createdAt)) && (page.authorId === me || canReadWikiPage(state, page)));
  const masks = (state.masks ?? []).filter((mask) =>
    kind === "mask" ? mask.id === target.id : options.masks && inPlace(mask) && takes(mask.ownerId) && !maskIsShut(state, mask));
  const parents = new Set([...entries, ...wikiPages].map((row) => row.id));
  const comments = (state.comments ?? []).filter((comment) => {
    if (comment.deletedAt || state.blocked.includes(comment.authorId) || !near(comment.createdAt)) return false;
    if (options.scope === "mine" && comment.authorId !== me) return false;
    if (parents.has(comment.targetId)) return true;
    return account && (comment.authorId === me || (comment.target === "profile" && comment.targetId === me));
  });
  const channels = kind === "space"
    ? state.channels.filter((channel) => channel.spaceId === spaceId && readsChannel(open, channel.id))
    : kind === "channel" ? state.channels.filter((channel) => channel.id === target.id) : [];
  const spaces = state.spaces.filter((space) => (account ? state.memberships.includes(space.id) : space.id === spaceId));
  const drafts = !options.drafts || (kind !== "account" && kind !== "space" && kind !== "channel") ? [] : state.drafts.filter((draft) =>
    !draft.archived && (account || (kind === "space" ? draft.spaceId === spaceId : draft.channelId === target.id)));
  const wikiSpaces = new Set(wikiPages.map((page) => page.spaceId));

  const lists: ArchiveLists = {
    spaces: spaces.map((space) => archiveSpace(space, whole && kind === "space")),
    groups: kind === "space" ? (state.channelGroups ?? []).filter((group) => group.spaceId === spaceId) : [],
    channels: channels.map(archiveChannelRow),
    members: kind === "space" && whole && options.scope === "all"
      ? (state.spaceProfiles ?? []).filter((row) => row.spaceId === spaceId && !state.blocked.includes(row.userId)).map((row) => ({
          ...people.of(row.userId, memberView(state, row.userId, spaceId).name),
          spaceId: row.spaceId, titles: row.titles, reputation: row.reputation, ...(options.dates ? { joinedAt: row.joinedAt } : {}),
          roles: spacePresentation(spaces[0]).roles.filter((role) => role.memberIds.includes(row.userId)).map((role) => role.name),
        }))
      : [],
    entries: entries.map((entry) => archiveEntry(state, entry, options, people)),
    comments: comments.map((comment) => {
      const by = people.of(comment.authorId, comment.authorName);
      return {
        id: comment.id, target: comment.target, targetId: comment.target === "profile" ? "me" : comment.targetId, parentId: comment.parentId,
        by: by.id, author: by.name, body: people.scrub(comment.body), ...stamp(options, comment.createdAt, comment.editedAt),
        ...(options.reactions && comment.likes.length ? { likes: comment.likes.length } : {}),
      };
    }),
    wikiCategories: (state.wikiCategories ?? []).filter((category) => wikiSpaces.has(category.spaceId)),
    wikiPages: wikiPages.map((page) => {
      const by = people.of(page.authorId, page.authorName);
      const { id, categoryId, title, summary, cover, body, infobox, tags, status, rating } = page;
      return { id, spaceId: page.spaceId, categoryId, title, summary, cover, body: openBody(state, id, body, page.authorId === me), infobox, tags, status, rating, by: by.id, author: by.name, ...stamp(options, page.createdAt, page.updatedAt) };
    }),
    masks: masks.map((mask) => {
      const by = people.of(mask.ownerId, memberView(state, mask.ownerId, mask.spaceId).name);
      const { id, name, tagline, avatar, cover, color, sections, archived, rating } = mask;
      return { id, spaceId: mask.spaceId, name, tagline, avatar, cover, color, sections, archived, rating, by: by.id, author: by.name, ...(options.dates ? { at: mask.updatedAt } : {}) };
    }),
    drafts: drafts.map((draft) => archiveDraft(draft, options)),
  };

  const chats = account ? privateChats(state) : [], spoken = account ? ownChannels(state) : [];
  const sources = kind === "channel" || kind === "chat" ? [target.id] : kind === "space" ? channels.map((channel) => channel.id) : [...chats, ...spoken];
  const conversations = sources.map((source, index) => {
    const { kind: place, channel, conversation, peerId, space } = conversationPlace(state, source);
    const person = peerId ? people.of(peerId, memberView(state, peerId).name) : null, mine = spoken.includes(source);
    return {
      source,
      id: place === "channel" || mine ? source : `chat-${index + 1}`,
      kind: place === "channel" || mine ? "channel" as const : person ? "direct" as const : "group" as const,
      name: person?.name ?? conversation?.name ?? channel?.name ?? (mine ? "Un Canal que ya no ves" : "Chat"),
      ...(mine && { mine }),
      spaceId: space?.id ?? null,
      roleplay: channel?.kind === "roleplay",
      folder: String(index + 1).padStart(3, "0"),
    };
  });
  return ok({ rights, account: account ? archiveAccount(state, options) : null, lists, conversations, leftOut: missingFrom(state, target, rights, options) });
}

function privateChats(state: SocialState): string[] {
  const direct = new Set((state.directContacts ?? []).filter((contact) => contact.hasHistory).map((contact) => "dm:" + contact.userId));
  for (const message of state.messages) if (message.channelId.startsWith("dm:")) direct.add(message.channelId);
  const groups = (state.conversations ?? []).filter((conversation) => conversation.kind !== "voice").map((conversation) => conversation.id);
  return [...direct, ...groups].filter((id) => canReadConversation(state, id));
}
/** Channels where this account has spoken. From them, its copy only takes its own messages. */
const ownChannels = (state: SocialState) => [...new Set(state.messages
  .filter((message) => message.authorId === state.ownerId && !message.channelId.startsWith("dm:") && !state.conversations?.some((conversation) => conversation.id === message.channelId))
  .map((message) => message.channelId))];
function archiveAccount(state: SocialState, options: ExportOptions): ArchiveAccount {
  const { name, bio, interests, card } = state.profile;
  const { pinnedEntryIds: _old, ...look } = card ?? {};
  return {
    name, bio, interests, ...(card ? { card: look } : {}),
    spaces: state.spaces.filter((space) => state.memberships.includes(space.id)).map((space) => {
      const local = state.spaceProfiles?.find((row) => row.spaceId === space.id && row.userId === state.ownerId);
      return {
        id: space.id, name: space.name, as: memberView(state, state.ownerId, space.id).name,
        ...(local ? { bio: local.bio, reputation: local.reputation, ...(options.dates ? { joinedAt: local.joinedAt } : {}) } : {}),
      };
    }),
    saved: state.bookmarks,
    ...(options.drafts
      ? {
          library: {
            templates: state.templates ?? [], blocks: state.blockTemplates ?? [],
            folders: (state.entryFolders ?? []).filter((folder) => folder.ownerId === state.ownerId).map(({ id, parentId, name: title, items }) => ({ id, parentId, name: title, items })),
          },
        }
      : {}),
  };
}

/** Most Entries that the server sends to a device. */
const SENT_ENTRIES = 200;
function missingFrom(state: SocialState, { kind }: ExportTarget, { whole }: ExportRights, options: ExportOptions): string[] {
  const talks = kind === "account" || kind === "space" || kind === "channel" || kind === "chat";
  return [
    kind === "account" && "Lo que han escrito otras personas en los Canales: cada Entorno se guarda aparte, con los que lees.",
    kind === "space" && whole && "Los mensajes privados de los demás, las denuncias, las notas del equipo y las edades.",
    (kind === "space" || kind === "wiki") && !whole && "Lo que han escrito otras personas fuera de los Canales que lees: solo lo puede guardar quien lleva el Entorno.",
    kind === "space" && state.ownerId !== "demo-v1" && state.entries.length >= SENT_ENTRIES && "Las Entradas más antiguas que este dispositivo no ha llegado a recibir.",
    talks && "Los mensajes borrados, los que caducan y lo que se paga con LX y no has abierto.",
    !options.media && "Las imágenes y los archivos.",
    options.media && "Las imágenes que solo son un enlace a otra web.",
    options.names === "initials" && "Los nombres de los demás. Si alguien los escribió dentro de un texto, siguen ahí.",
  ].filter((line): line is string => !!line);
}

/** A message as it goes in the copy, or null when it stays out. */
export function archiveMessage(state: SocialState, message: SocialMessage, options: ExportOptions, people: ArchivePeople, now: number): ArchiveMessage | null {
  const own = message.authorId === state.ownerId;
  if (message.deletedAt || state.blocked.includes(message.authorId) || (!own && options.scope === "mine")) return null;
  if (!inRange(options, message.createdAt) || !messageUnlocked(state, message) || messageExpired(message, now)) return null;
  // Whoever sent it chose that it would not last.
  if (!own && (message.expiresAt || message.maxViews)) return null;
  if (veilOf(state, message.rating, own) === "closed") return null;
  const by = people.of(message.authorId, message.authorName);
  const media = parseMedia(message.body), wire = message.body.startsWith("[nhur:");
  const { replyTo, mask, roll, rating } = message;
  const reactions = options.reactions ? Object.entries(message.reactions ?? {}).filter(([, who]) => who.length).map(([emoji, who]) => [emoji, who.length] as const) : [];
  return {
    id: message.id,
    kind: message.kind ?? "text",
    by: by.id,
    author: by.name,
    ...stamp(options, message.createdAt, message.editedAt),
    text: wire || roll ? messageLine(state, message, now) : people.scrub(message.body),
    ...(wire && !media && message.body.startsWith("[nhur:chat:") ? { body: message.body } : {}),
    ...(mask ? { mask } : {}),
    ...(replyTo ? { replyTo: { id: replyTo.id, authorName: people.quoted(replyTo.authorName), preview: people.scrub(replyTo.preview) } } : {}),
    ...(roll ? { roll } : {}),
    ...(media ? { file: { ref: `media:${media.id}`, kind: media.kind, name: media.name, mime: media.mime, size: media.size } } : {}),
    ...(reactions.length ? { reactions: Object.fromEntries(reactions) } : {}),
    ...(rating ? { rating } : {}),
  };
}

/** Identifiers of the files named anywhere in some rows. */
export const filesNamed = (json: string): string[] =>
  // Old documents keep the identifier on its own, in `localMediaId`.
  [...new Set([...json.matchAll(/\b(?:(?:local|media):|localMediaId\W{1,8})([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\b/gi)].map((match) => match[1].toLowerCase()))];

const PICTURE_BYTES = 350_000, MESSAGE_BYTES = 160;
/** Rough size of the finished copy. Files whose size is unknown count as an average picture. */
export function estimateArchive({ lists, account }: Pick<CollectedArchive, "lists" | "account">, messages: readonly SocialMessage[], options: ExportOptions): number {
  const json = JSON.stringify([lists, account]);
  let total = 20_000 + json.length * 0.7 + messages.length * MESSAGE_BYTES;
  if (options.media) {
    total += filesNamed(json).length * PICTURE_BYTES;
    for (const message of messages) total += parseMedia(message.body)?.size ?? 0;
  }
  return Math.round(total);
}
