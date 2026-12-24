import type {
  ChannelGroup, EntryFormat, HomeSection, MaskSection, MaskTemplate, MemberTitle, MessageKind, MessageMask, MessageReply, DiceRoll, ProfileCard,
  WikiStatus, ChannelFeatures, ChannelKind,
} from "../social/features";
import type {
  Accent, Artwork, BlockTemplate, EntryAudience, EntryDraft, EntryTemplate, PublicationOptions, SocialMutation, SpaceRole,
} from "../social/model";
import type { PictureRef, ThemeSpec } from "../social/theme-spec";
import type { ContentRating } from "../safety/types";

/** Operations of this area. Their JSON is what `nhur_apply_operation` receives. */
export type PortabilityMutation =
  /**
   * Leaves the new address of a Channel that has moved. Whoever has `delete_channels` in its Space and belongs to the destination.
   * The server checks that `toChannelId` is in `toSpaceId`, keeps in `invited` only current readers of the Channel (200 at most)
   * and notifies them. `movedBy` is the session and there is one row for each Channel.
   */
  | { type: "channel_forward"; forward: ChannelForward }
  /**
   * Enters the destination of a moved Channel. Whoever is in `invited`, or anyone if the destination is public.
   * The server checks bans there, adds the account to an `invite` destination Channel and sends `refresh` to `user:<userId>`.
   */
  | { type: "channel_follow"; channelId: string };

/** Where a Channel went. Whoever could read the Channel receives it. */
export interface ChannelForward {
  channelId: string;
  spaceId: string;
  toSpaceId: string;
  /** Null when the Channel became the whole Space. */
  toChannelId: string | null;
  toName: string;
  invited: string[];
  movedBy: string;
  movedAt: string;
}
/** Rows this area adds to `SocialState`. */
export interface PortabilityCollections {
  /** From the server, by `channelId`. */
  channelForwards?: ChannelForward[];
  /** Import or move under way, one at most. Only on this device, so that it can go on after a cut. */
  transfers?: TransferPlan[];
  /** How many of its steps are applied. Apart from the plan, so that each step writes one number. */
  transferMarks?: { planId: string; done: number }[];
}

/**
 * Whole copy of an account, which this device cannot make on its own. Not an operation: a read, like `nhur_channel_history`.
 *
 * `nhur_account_archive(section text, after_id text, page_size int) returns { rows, next }`
 *   section: 'entries' | 'comments' | 'masks' | 'wikiPages' | 'conversations' | 'messages' | 'media'
 *   Only rows whose author is the session, except `conversations` (directs and groups it reads) and `messages`, where
 *   `after_id` is `<conversationId>/<messageId>` and the other side is included. Same shapes as `nhur_snapshot` and
 *   `nhur_features`. `media` gives `{ id, mime, byteSize }`. `next` is the following `after_id`, or null at the end.
 *   At most 200 rows, and three copies each hour for each account.
 */
export interface AccountArchivePage<Row> { rows: Row[]; next: string | null }

// ── What to take ────────────────────────────────────────────────────────────
/** `wiki` goes by the id of its Space. */
export type ExportTarget = { kind: "account" } | { kind: "space" | "channel" | "chat" | "entry" | "wiki" | "mask"; id: string };
export interface ExportOptions {
  /** `mine` leaves out everything written by other people. */
  scope: "all" | "mine";
  media: boolean;
  names: "full" | "initials";
  dates: boolean;
  reactions: boolean;
  masks: boolean;
  drafts: boolean;
  /** Instants, both included. */
  from: string | null;
  until: string | null;
}

// ── Format `nhur-archive/1`, documented in docs/ARCHIVE_FORMAT.md ───────────
export const ARCHIVE_FORMAT = "nhur-archive/1";
/** `me` is whoever made the copy. The others are `p1`, `p2`… and their account id never leaves. */
export interface ArchivePerson { id: string; name: string }
interface Authored { by: string; author: string; at?: string; editedAt?: string }
export interface ArchiveRole extends Omit<SpaceRole, "memberIds"> { members?: number }
export interface ArchiveSpace {
  id: string;
  name: string;
  description: string;
  category: string;
  art: Artwork;
  accent: Accent;
  rules: string[];
  visibility: "public" | "private";
  /** The copy has the whole Space, not only what its author wrote. */
  whole: boolean;
  tagline?: string;
  welcome?: string;
  theme?: ThemeSpec;
  customColor?: string;
  cover?: PictureRef | null;
  avatar?: PictureRef | null;
  icon?: string;
  language?: string;
  tags?: string[];
  home?: HomeSection[];
  levels?: { enabled: boolean; names: string[] };
  maskTemplates?: MaskTemplate[];
  rating?: ContentRating;
  slowMode?: number;
  requireReview?: boolean;
  allowLinks?: boolean;
  roles: ArchiveRole[];
}
export interface ArchiveChannel {
  id: string;
  spaceId: string;
  name: string;
  description: string;
  kind: ChannelKind;
  groupId: string | null;
  position: number;
  access: "open" | "invite";
  icon?: string;
  cover?: PictureRef | null;
  topic?: string;
  rules?: string;
  theme?: ThemeSpec;
  accent?: Accent;
  customColor?: string;
  slowMode?: number;
  features?: ChannelFeatures;
  rating?: ContentRating;
  archived?: boolean;
}
export interface ArchiveMember extends ArchivePerson { spaceId: string; titles: MemberTitle[]; roles: string[]; reputation: number; joinedAt?: string }
export interface ArchiveEntry extends Authored, Pick<PublicationOptions, "category" | "tags" | "coverStyle"> {
  id: string;
  spaceId: string | null;
  channelId: string | null;
  title: string;
  /** Plain text, or a block document that starts with `[nhur:document:v1]`. */
  body: string;
  art: Artwork | null;
  format?: EntryFormat;
  cover?: PictureRef | null;
  rating?: ContentRating;
  audience?: EntryAudience;
  likes?: number;
  /** Votes for each option, by block. */
  votes?: Record<string, number[]>;
}
export interface ArchiveComment extends Authored { id: string; target: "entry" | "wiki" | "profile"; targetId: string; parentId: string | null; body: string; likes?: number }
export interface ArchiveWikiCategory { id: string; spaceId: string; parentId: string | null; name: string; description: string; icon: string; cover: PictureRef | null; position: number }
export interface ArchiveWikiPage extends Authored {
  id: string;
  spaceId: string;
  categoryId: string | null;
  title: string;
  summary: string;
  cover: PictureRef | null;
  body: string;
  infobox: { label: string; value: string }[];
  tags: string[];
  status: WikiStatus;
  rating?: ContentRating;
}
export interface ArchiveMask extends Omit<Authored, "editedAt"> {
  id: string;
  spaceId: string;
  name: string;
  tagline: string;
  avatar: PictureRef | null;
  cover: PictureRef | null;
  color: string;
  sections: MaskSection[];
  archived?: boolean;
  rating?: ContentRating;
}
export type ArchiveDraft = Pick<EntryDraft, "id" | "spaceId" | "title" | "body" | "art" | "format" | "cover" | "rating" | "category" | "tags"> & { at?: string };
export interface ArchiveMessage extends Authored {
  id: string;
  kind: MessageKind;
  /** What it says, already readable. */
  text: string;
  /** Original with its blocks, when it had format. */
  body?: string;
  mask?: MessageMask;
  replyTo?: MessageReply;
  roll?: DiceRoll;
  file?: { ref: PictureRef; kind: "image" | "audio" | "file"; name: string; mime: string; size: number };
  reactions?: Record<string, number>;
  rating?: ContentRating;
}
export interface ArchiveConversation {
  id: string;
  kind: "channel" | "direct" | "group";
  name: string;
  spaceId: string | null;
  /** Reads as a story instead of a chat. */
  roleplay: boolean;
  messages: number;
  /** False when the older part could not be reached. */
  complete: boolean;
  /** A Channel in the copy of an account: only what its owner wrote there. */
  mine?: boolean;
  /** Folder of its messages, inside `datos/mensajes/`. */
  folder: string;
}
/** Lists of `datos/`, each one in its folder and cut in numbered files. */
export interface ArchiveLists {
  spaces: ArchiveSpace[];
  groups: ChannelGroup[];
  channels: ArchiveChannel[];
  members: ArchiveMember[];
  entries: ArchiveEntry[];
  comments: ArchiveComment[];
  wikiCategories: ArchiveWikiCategory[];
  wikiPages: ArchiveWikiPage[];
  masks: ArchiveMask[];
  drafts: ArchiveDraft[];
}
export type ArchiveListName = keyof ArchiveLists;
export interface ArchiveAccount {
  name: string;
  bio: string;
  interests: string;
  card?: Omit<ProfileCard, "pinnedEntryIds">;
  /** Spaces of the account, with the name it uses there. */
  spaces: { id: string; name: string; as: string; bio?: string; reputation?: number; joinedAt?: string }[];
  saved: string[];
  library?: { templates: EntryTemplate[]; blocks: BlockTemplate[]; folders: { id: string; parentId: string | null; name: string; items: { kind: string; id: string }[] }[] };
}
export interface ArchiveFile { path: string; mime: string; size: number }
export interface ArchiveManifest {
  format: typeof ARCHIVE_FORMAT;
  createdAt: string;
  /** What it is a copy of. */
  target: ExportTarget["kind"];
  title: string;
  /** The account that made it: `me` in the data. Importing into another one credits it by its name. */
  madeBy: ArchivePerson;
  options: ExportOptions;
  counts: Record<ArchiveListName, number> & { conversations: number; messages: number; files: number };
  /** By the identifier that follows `local:` or `media:` in the data. */
  files: Record<string, ArchiveFile>;
  /** Sentences about what is not in the copy. */
  leftOut: string[];
}

// ── Imports and moves ───────────────────────────────────────────────────────
/** One step is one operation, or a group of drafts that stays on this device. */
export type TransferStep = { label: string; mutation: SocialMutation } | { label: string; drafts: EntryDraft[] };
export interface TransferPlan {
  id: string;
  kind: "import" | "copy" | "move" | "convert";
  title: string;
  createdAt: string;
  steps: TransferStep[];
  travels: string[];
  stays: string[];
  /** Place to open at the end. Without one, the drafts. */
  goTo: { kind: "space" | "channel" | "mask" | "wiki"; id: string } | null;
}
