/** Shapes shared by the client, the local store and the server operations. Owned by the base. */
import type { Failure, Result } from "@nhur/core";
import type { ModerationAction, SocialChannel, SocialEntry, SocialSpace, SocialState, SpacePresentation, SpaceRole } from "./model";
import type { PictureRef, ThemeSpec } from "./theme-spec";
import type { GovernanceCollections, GovernanceMutation } from "../governance/types";
import type { PackCollections, PackMutation } from "../packs/types";
import type { PortabilityCollections, PortabilityMutation } from "../portability/types";
import type { ContentRating, ReportCategory, SafetyCollections, SafetyMutation } from "../safety/types";

/** Long enough for a written roleplay turn. */
export const MESSAGE_LIMIT = 4000;

// ── Conversation ────────────────────────────────────────────────────────────
export type MessageKind = "text" | "action" | "narration" | "ooc" | "roll" | "system";
export interface MessageMask { id: string; name: string; avatar: PictureRef | null; color: string }
export interface MessageReply { id: string; authorName: string; preview: string }
export interface DiceRoll { formula: string; dice: number[]; sides: number; modifier: number; total: number; label?: string }
export interface MessageExtras {
  kind?: MessageKind;
  /** Character speaking. The account in `authorId` stays accountable. */
  mask?: MessageMask;
  replyTo?: MessageReply;
  roll?: DiceRoll;
  mentions?: string[];
  /** Bubble of the collection that its author was wearing, by its id in `storeCatalog`. */
  bubble?: string;
  /** Covers the message until the reader opens it. */
  rating?: ContentRating;
}
export interface PinnedMessage { channelId: string; messageId: string; pinnedBy: string; pinnedAt: string }

// ── Channels ────────────────────────────────────────────────────────────────
export type ChannelKind = "text" | "roleplay" | "announcements" | "gallery" | "voice" | "stage";
export interface ChannelGroup { id: string; spaceId: string; name: string; position: number }
export interface ChannelRoleAccess { roleId: string; read: boolean; write: boolean }
export interface ChannelFeatures {
  masks: "off" | "optional" | "required";
  dice: boolean;
  media: boolean;
  links: boolean;
  reactions: boolean;
}
export interface ChannelExtras {
  kind?: ChannelKind;
  groupId?: string | null;
  position?: number;
  icon?: string;
  cover?: PictureRef | null;
  topic?: string;
  rules?: string;
  theme?: ThemeSpec;
  /** Seconds between messages of the same person. */
  slowMode?: number;
  roleAccess?: ChannelRoleAccess[];
  features?: ChannelFeatures;
  rating?: ContentRating;
}

// ── Spaces ──────────────────────────────────────────────────────────────────
export type HomeSectionKind =
  | "announcement" | "featured" | "latest" | "channels" | "wiki" | "members" | "checkin" | "links" | "text" | "gallery";
export interface HomeSection {
  id: string;
  kind: HomeSectionKind;
  title?: string;
  text?: string;
  image?: PictureRef | null;
  images?: PictureRef[];
  entryIds?: string[];
  links?: { label: string; url: string; icon?: string }[];
  layout?: "carousel" | "grid" | "list" | "banner";
  hidden?: boolean;
}
export interface PresentationExtras {
  theme?: ThemeSpec;
  tagline?: string;
  cover?: PictureRef | null;
  avatar?: PictureRef | null;
  language?: string;
  tags?: string[];
  home?: HomeSection[];
  levels?: { enabled: boolean; names: string[] };
  maskTemplates?: MaskTemplate[];
  rating?: ContentRating;
}
export interface SpaceCounters { memberCount?: number; onlineCount?: number }

// ── Identity ────────────────────────────────────────────────────────────────
export type MaskSectionKind = "text" | "fields" | "stats" | "tags" | "gallery";
export interface MaskSection {
  id: string;
  kind: MaskSectionKind;
  title: string;
  text?: string;
  fields?: { label: string; value: string }[];
  stats?: { label: string; value: number; max: number }[];
  tags?: string[];
  images?: PictureRef[];
}
export interface MaskTemplate { id: string; name: string; description: string; sections: MaskSection[] }
/** A character an account plays inside a Space. */
export interface SocialMask {
  id: string;
  ownerId: string;
  spaceId: string;
  name: string;
  tagline: string;
  avatar: PictureRef | null;
  cover: PictureRef | null;
  color: string;
  sections: MaskSection[];
  archived?: boolean;
  rating?: ContentRating;
  updatedAt: string;
}
export interface MemberTitle { text: string; color: string }
/** Local profile of one person inside one Space. */
export interface SpaceProfile {
  userId: string;
  spaceId: string;
  name: string;
  avatar: PictureRef | null;
  cover: PictureRef | null;
  bio: string;
  titles: MemberTitle[];
  theme?: ThemeSpec;
  joinedAt: string;
  reputation: number;
  streak: number;
  /** Local calendar day of the last check-in, `YYYY-MM-DD`. */
  lastCheckIn: string | null;
  pinnedEntryIds: string[];
  /** Followers of the account, when the server tells it. */
  followerCount?: number;
  /** Decorated card of the account, for whoever may see this profile. */
  card?: ProfileCard;
}
export const nameStyles = ["plain", "gradient", "neon", "holo", "gold", "frost", "ember"] as const;
export const avatarFrames = ["none", "ring", "prism", "orbit", "flame", "petals", "circuit", "laurel"] as const;
export const auras = ["none", "halo", "sparks", "bubbles", "snow", "petals", "storm"] as const;
/** How a person looks to everyone. Plans and purchases decide which values may be chosen, never who may see them. */
export interface Cosmetics {
  name?: (typeof nameStyles)[number];
  frame?: (typeof avatarFrames)[number];
  /** Light and particles behind the profile and its quick card. */
  aura?: (typeof auras)[number];
  /** Bubble skin id from the store catalogue. */
  bubble?: string;
}
/** Something a person keeps at the top of their profile. */
export type ProfilePin =
  | { kind: "entry" | "mask" | "wiki" | "space"; id: string }
  | { kind: "image"; picture: PictureRef; caption?: string }
  | { kind: "quote"; text: string; author?: string }
  | { kind: "link"; label: string; url: string };
/** Decorated part of the global profile. */
export interface ProfileCard {
  pins?: ProfilePin[];
  cosmetics?: Cosmetics;
  photo?: PictureRef | null;
  cover?: PictureRef | null;
  theme?: ThemeSpec;
  pronouns?: string;
  status?: { emoji: string; text: string } | null;
  links?: { label: string; url: string }[];
  pinnedEntryIds?: string[];
}

// ── Content ─────────────────────────────────────────────────────────────────
export type EntryFormat = "blog" | "question" | "poll" | "quiz" | "gallery" | "link";
export interface EntryExtras {
  format?: EntryFormat;
  cover?: PictureRef | null;
  likeCount?: number;
  commentCount?: number;
  rating?: ContentRating;
}
export interface SocialComment {
  id: string;
  target: "entry" | "wiki" | "profile";
  targetId: string;
  spaceId: string | null;
  parentId: string | null;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
  editedAt?: string;
  deletedAt?: string;
  likes: string[];
}
/** Private folder of the library. Holds drafts, Entries, files and other folders. */
export interface EntryFolder {
  id: string;
  ownerId: string;
  parentId: string | null;
  name: string;
  icon: string;
  color: string;
  items: { kind: "draft" | "entry" | "template" | "file"; id: string }[];
  updatedAt: string;
}
/** One person's answer to one poll or quiz block. */
export interface BlockVote { entryId: string; blockId: string; userId: string; choices: number[]; votedAt: string }
export interface WikiCategory {
  id: string;
  spaceId: string;
  parentId: string | null;
  name: string;
  description: string;
  icon: string;
  cover: PictureRef | null;
  position: number;
}
export type WikiStatus = "draft" | "submitted" | "approved" | "rejected";
export interface WikiPage {
  id: string;
  spaceId: string;
  categoryId: string | null;
  title: string;
  summary: string;
  cover: PictureRef | null;
  /** Same serialized block document as an Entry body. */
  body: string;
  infobox: { label: string; value: string }[];
  tags: string[];
  rating?: ContentRating;
  authorId: string;
  authorName: string;
  status: WikiStatus;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

/** Collections added to `SocialState`. Missing means the store predates the feature. */
export interface FeatureCollections extends SafetyCollections, GovernanceCollections, PackCollections, PortabilityCollections {
  pins?: PinnedMessage[];
  channelGroups?: ChannelGroup[];
  masks?: SocialMask[];
  spaceProfiles?: SpaceProfile[];
  follows?: string[];
  comments?: SocialComment[];
  entryFolders?: EntryFolder[];
  votes?: BlockVote[];
  wikiCategories?: WikiCategory[];
  wikiPages?: WikiPage[];
}

// ── Operations. The JSON sent to `nhur_apply_operation` is exactly this. ─────
export type ChatMutation =
  | { type: "message_react"; messageId: string; emoji: string; on: boolean }
  | { type: "message_edit"; messageId: string; body: string; at: string }
  | { type: "message_delete"; messageId: string; at: string }
  | { type: "message_pin"; channelId: string; messageId: string; on: boolean; at: string }
  /** Private group, outside any Space. Only its owner changes it, and only adds people who accept their direct messages. */
  | { type: "group_save"; group: { id: string; name: string; memberIds: string[] } }
  /** If its owner leaves, the member who has been longest in it takes it. */
  | { type: "group_leave"; groupId: string }
  | { type: "message_report"; id: string; messageId: string; reason: string; category?: ReportCategory; at: string };
export type SpacePatch = Partial<Pick<SocialSpace, "name" | "description" | "category" | "rules" | "visibility" | "art" | "accent">> & {
  presentation?: Partial<Omit<SpacePresentation, "roles">>;
};
export type SpaceMutation =
  | { type: "space_update"; spaceId: string; patch: SpacePatch }
  | { type: "space_leave"; spaceId: string };
export type ChannelPatch = Partial<Pick<SocialChannel, "name" | "description" | "access" | "accent" | "customColor">> & ChannelExtras;
export type ReportOutcome = "acted" | "dismissed";
export type ChannelMutation =
  | { type: "channel_update"; channelId: string; patch: ChannelPatch }
  | { type: "channel_archive"; channelId: string; archived: boolean; at: string }
  | { type: "channel_arrange"; spaceId: string; order: { channelId: string; groupId: string | null; position: number }[] }
  | { type: "channel_group_save"; group: ChannelGroup }
  | { type: "channel_group_remove"; groupId: string }
  | { type: "role_save"; spaceId: string; role: Omit<SpaceRole, "memberIds"> }
  | { type: "role_remove"; spaceId: string; roleId: string }
  | { type: "role_assign"; spaceId: string; roleId: string; userId: string; on: boolean }
  | { type: "member_moderate"; action: ModerationAction }
  | { type: "member_restore"; actionId: string; at: string }
  | { type: "member_report"; id: string; userId: string; spaceId: string | null; reason: string; category?: ReportCategory; at: string }
  /** `acted` closes every open report about the same message; `dismissed` only this one. */
  | { type: "report_resolve"; reportId: string; outcome: ReportOutcome; note: string; at: string };
export type IdentityMutation =
  | { type: "profile_card"; card: ProfileCard }
  | { type: "space_profile_save"; spaceId: string; patch: Partial<Pick<SpaceProfile, "name" | "avatar" | "cover" | "bio" | "theme" | "pinnedEntryIds">> }
  | { type: "mask_save"; mask: SocialMask }
  | { type: "mask_remove"; maskId: string }
  | { type: "follow"; userId: string; on: boolean }
  | { type: "check_in"; spaceId: string; day: string };
/** What an edit changes. Its Space never does; `audience`, `channelId`, `collaborators`, `kind` and `unlockPrice` belong to the author. */
export type EntryPatch = Partial<Pick<SocialEntry,
  | "title" | "body" | "art" | "format" | "cover" | "coverStyle" | "category" | "tags" | "rating"
  | "audience" | "channelId" | "collaborators" | "kind" | "unlockPrice">>;
export type ContentMutation =
  /** `revision` is the one the edit started from. */
  | { type: "entry_edit"; entryId: string; revision: number; patch: EntryPatch; at: string }
  /** The author erases it. The team withdraws it, with a reason that the author reads. */
  | { type: "entry_remove"; entryId: string; reason: string; at: string }
  | { type: "entry_moderate"; entryId: string; action: "hide" | "restore"; reason: string; expiresAt: string | null; at: string }
  | { type: "entry_like"; entryId: string; on: boolean }
  | { type: "entry_folder_save"; folder: EntryFolder }
  | { type: "entry_folder_remove"; folderId: string }
  | { type: "comment_save"; comment: SocialComment }
  | { type: "comment_remove"; commentId: string; at: string }
  | { type: "comment_like"; commentId: string; on: boolean }
  | { type: "vote"; entryId: string; blockId: string; choices: number[]; at: string }
  | { type: "wiki_category_save"; category: WikiCategory }
  | { type: "wiki_category_remove"; categoryId: string }
  | { type: "wiki_page_save"; page: WikiPage }
  | { type: "wiki_page_review"; pageId: string; approve: boolean; note: string; at: string }
  | { type: "wiki_page_remove"; pageId: string };
export type FeatureMutation =
  | ChatMutation | SpaceMutation | ChannelMutation | IdentityMutation | ContentMutation
  | SafetyMutation | GovernanceMutation | PackMutation | PortabilityMutation;

/** One pure function per operation. Each feature folder implements its own table. */
export type FeatureHandlers<M extends FeatureMutation> = {
  [K in M["type"]]: (state: SocialState, mutation: Extract<M, { type: K }>) => Result<SocialState, Failure>;
};
