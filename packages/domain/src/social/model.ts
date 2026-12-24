import { canReadConversation } from "./conversations";
import type { ConversationFolder } from "./conversation-folders";
import { hasSpacePermission, membershipRestriction } from "./roles";
import { isNewChannel, isNewEntityId, isNewSpace, type NewChannel, type NewSpace } from "./space-creation";
import type { Block } from "../entities/block";
import {
  MESSAGE_LIMIT,
  type ChannelExtras,
  type EntryExtras,
  type FeatureCollections,
  type FeatureMutation,
  type MessageExtras,
  type PresentationExtras,
  type ProfileCard,
  type ReportOutcome,
  type SpaceCounters,
} from "./features";
import { canWriteChannel } from "../channels";
import type { RoleShape } from "../channels/role-look";
import { canOpenSpace, NOT_FOR_YOU } from "../safety/access";
import { guardMutation } from "../safety/handlers";
import type { AgeRecord, ReportCategory, SensitiveChoices } from "../safety/types";
import { publishFiltered } from "../governance/filters";
import { applyFeature } from "./feature-dispatch";
import { rewardEntry, chargeChannelImage } from "./economy";
import { isDirectBody, messageImageCount } from "./message-content";
import { canAccessChannel, managesSpace, publicationError } from "./publishing";
import {
  err,
  ok,
  ValidationFailure,
  type Failure,
  type Result,
} from "@nhur/core";
export type Accent =
  | "cyan"
  | "violet"
  | "rose"
  | "amber"
  | "mint"
  | "blue"
  | "coral"
  | "lime"
  | "stone";
export type Artwork = "pixel" | "world" | "role";
export type RolePermission =
  | "manage_space"
  | "manage_roles"
  | "manage_channels"
  | "manage_invites"
  | "delete_channels"
  | "view_private_channels"
  | "hide_entries"
  | "delete_entries"
  | "review_entries"
  | "delete_messages"
  | "ban_members"
  | "kick_members"
  | "mute_members"
  | "hide_profiles"
  | "publish_global";
export const legacyChatBubbleStyles = ["soft", "outline", "square"] as const;
export const chatBubblePresets = ["aurora", "letter", "onyx", "stitched", "cloud", "pulse"] as const;
export const chatBubbleStyles = [...legacyChatBubbleStyles, ...chatBubblePresets] as const;
export const chatFonts = ["outfit", "system", "serif", "mono"] as const;
export interface Appearance {
  customColor?: string;
  savedColors?: string[];
  glowEnabled?: boolean;
  frame: "none" | "glow" | "prism";
  bubble: (typeof legacyChatBubbleStyles)[number];
  bubblePreset?: (typeof chatBubblePresets)[number];
  chatFont?: (typeof chatFonts)[number];
  style: "editorial" | "rounded" | "terminal";
  density: "comfortable" | "compact";
  cover: Artwork;
}
export interface SpaceRole {
  rank?: number;
  permissions?: RolePermission[];
  customColor?: string;
  background?: string;
  glow?: boolean;
  id: string;
  name: string;
  color: Accent;
  memberIds: string[];
  publishGlobal?: boolean;
  /** Drawing of its crest. Missing falls back to the one of its rank. */
  icon?: string;
  shape?: RoleShape;
}
export interface SpacePresentation extends PresentationExtras {
  catalog?: string[];
  featuredEntryIds?: string[];
  customColor?: string;
  glow?: boolean;
  icon: string;
  layout: "list" | "cards";
  welcome: string;
  slowMode: number;
  requireReview: boolean;
  allowLinks: boolean;
  roles: SpaceRole[];
}
export interface SocialSpace extends SpaceCounters {
  id: string;
  name: string;
  description: string;
  category: string;
  art: Artwork;
  accent: Accent;
  rules: string[];
  visibility: "public" | "private";
  ownerId?: string;
  moderators?: string[];
  admins?: string[];
  presentation?: SpacePresentation;
}
export interface SocialChannel extends ChannelExtras {
  id: string;
  spaceId: string;
  name: string;
  description: string;
  accent?: Accent;
  access?: "open" | "invite";
  memberIds?: string[];
  imageCost?: number;
  customColor?: string;
  archivedAt?: string;
}
export interface SocialProfile {
  name: string;
  bio: string;
  interests: string;
  avatar: string;
  identities: Record<string, string>;
  card?: ProfileCard;
}
export type EntryAudience = "global" | "space" | "channel";
export interface PublicationOptions {
  category?: string;
  tags?: string[];
  collaborators?: {
    userId: string;
    name: string;
    role: "editor" | "reviewer";
  }[];
  coverStyle?: "plain" | "frame" | "glow";

  kind?: "entry" | "template";
  audience?: EntryAudience;
  unlockPrice?: number;
  creatorPlan?: "free" | "glow" | "glow_up";
}
export interface EntryTemplate {
  id: string;
  title: string;
  body: string;
  art: Artwork | null;
  updatedAt: string;
  sourceEntryId?: string;
  archived?: boolean;
}
export interface SpaceInvite {
  id: string;
  code: string;
  spaceId: string;
  channelId: string | null;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  maxUses: number | null;
  revoked: boolean;
  joins: { userId: string; name: string; joinedAt: string }[];
}
export interface SupportTransfer {
  id: string;
  entryId: string;
  fromId: string;
  toId: string;
  amount: number;
  fee?: number;
  createdAt: string;
}
export interface SocialEntry extends PublicationOptions, EntryExtras {
  revision?: number;
  editedAt?: string;
  revisions?: { revision: number; editorId: string; editedAt: string }[];
  reviewStatus?: "pending" | "published" | "hidden";
  moderation?: {
    reason: string;
    actorId: string;
    expiresAt: string | null;
    kind: "hide" | "delete";
  };
  id: string;
  spaceId: string | null;
  channelId: string | null;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  art: Artwork | null;
  createdAt: string;
}
export interface SocialMessage extends MessageExtras {
  editedAt?: string;
  deletedAt?: string;
  deletedBody?: string;
  deletedBy?: string;
  moderationReason?: string;
  expiresAt?: string;
  unlockPrice?: number;
  creatorPlan?: "free" | "glow" | "glow_up";
  maxViews?: number;
  revealedBy?: { userId: string; count: number; lastAt: string }[];
  readBy?: { userId: string; readAt: string }[];
  reactions?: Record<string, string[]>;
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}
export interface EntryDraft extends PublicationOptions, Pick<EntryExtras, "format" | "cover" | "rating"> {
  editingEntryId?: string;
  sourceRevision?: number;
  archived?: boolean;
  editingTemplateId?: string;
  id: string;
  spaceId: string | null;
  channelId: string | null;
  title: string;
  body: string;
  art: Artwork | null;
  updatedAt: string;
}
export interface ContentReport {
  id: string;
  entryId: string;
  reason: string;
  category?: ReportCategory;
  createdAt: string;
}
export type DirectPolicy = "shared" | "existing" | "closed";
export interface DirectContact {
  userId: string;
  name: string;
  canSend: boolean;
  hasHistory: boolean;
}
export interface SocialSnapshot {
  spaces: SocialSpace[];
  channels: SocialChannel[];
  entries: SocialEntry[];
  messages: SocialMessage[];
  memberships: string[];
  profile: SocialProfile;
  blocked: string[];
  directContacts?: DirectContact[];
  directPolicy?: DirectPolicy;
  blockedAccounts?: { userId: string; name: string }[];
  /** Private: only its own account ever receives it. */
  age?: AgeRecord;
}
export type SocialMutation =
  | { type: "create_space"; space: NewSpace; generalChannelId: string }
  | { type: "create_channel"; channel: NewChannel }
  | { type: "join"; spaceId: string }
  | { type: "entry"; entry: SocialEntry }
  | { type: "message"; message: SocialMessage }
  | { type: "profile"; profile: SocialProfile }
  | { type: "report"; report: ContentReport }
  | { type: "block"; userId: string; name?: string }
  | { type: "unblock"; userId: string }
  | { type: "direct_policy"; policy: DirectPolicy }
  | ({ type: "direct_message"; peerId: string; messageId: string; body: string; createdAt: string } & Omit<MessageExtras, "mask">)
  | FeatureMutation;
export interface OutboxItem {
  id: string;
  payload: SocialMutation;
  attempts: number;
  nextAttemptAt: number;
  status: "pending" | "failed";
  error: string | null;
}
export interface BlockTemplate {
  id: string;
  title: string;
  block: Block;
  updatedAt: string;
  archived?: boolean;
}
export interface EconomyTransaction {
  id: string;
  type: "purchase" | "reward" | "topup" | "unlock" | "media";
  units: number;
  deltaUnits: number;
  feeUnits: number;
  label: string;
  createdAt: string;
  itemId?: string;
}
export interface EconomyState {
  plan: "free" | "glow" | "glow_up";
  owned: string[];
  unlockedEntries: string[];
  unlockedBlocks?: string[];
  unlockedMessages?: string[];
  rewardReceipts: string[];
  equippedBubble?: string;
  transactions: EconomyTransaction[];
}
export interface ModerationAction {
  id: string;
  spaceId: string;
  targetId: string;
  actorId: string;
  kind: "ban" | "kick" | "mute" | "hide_profile";
  reason: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt?: string;
}
/** Report about a person or about one of their messages. The server only sends it to whoever can resolve it. */
export interface MemberReport {
  id: string;
  spaceId: string | null;
  userId: string;
  reason: string;
  createdAt: string;
  userName?: string;
  category?: ReportCategory;
  messageId?: string;
  channelId?: string;
  /** Text of the message when it was reported. It goes away once resolved. */
  excerpt?: string;
  resolution?: { outcome: ReportOutcome; note: string; actorId: string; at: string };
}
export interface PrivacyPreferences {
  status: "online" | "away" | "invisible";
  /** `mutual`: only people who follow each other. It is the most open one that a minor has. */
  presence: "everyone" | "mutual" | "private" | "nobody";
  receipts: "all" | "mutual" | "private" | "none";
  directMessages: "everyone" | "invite" | "nobody";
  sounds: boolean;
  soundVolume: number;
}
export interface SocialConversation {
  id: string;
  name: string;
  description: string;
  spaceId: string | null;
  channelId: string | null;
  kind: "text" | "voice" | "bot";
  access: "public" | "private";
  ownerId: string;
  participantIds: string[];
}
export type BotTool =
  | "read_entries"
  | "search_content"
  | "send_messages"
  | "draft_entries"
  | "moderate_content";
export interface BotConfiguration {
  id: string;
  name: string;
  ownerId: string;
  spaceId: string | null;
  systemPrompt: string;
  provider: "openai" | "anthropic" | "custom";
  model: string;
  tools: BotTool[];
  textEnabled: boolean;
  voiceEnabled: boolean;
  enabled: boolean;
}
export interface SocialState extends SocialSnapshot, FeatureCollections {
  cacheGeneration?: string;
  messageDrafts?: Record<string, string>;
  conversationFolders?: ConversationFolder[];
  conversations?: SocialConversation[];
  bots?: BotConfiguration[];
  privacy?: PrivacyPreferences;
  /** What this person wants to do with each sensitive reason, on this device. */
  sensitive?: SensitiveChoices;
  moderationActions?: ModerationAction[];
  memberReports?: MemberReport[];
  version: 1;
  ownerId: string;
  drafts: EntryDraft[];
  outbox: OutboxItem[];
  bookmarks: string[];
  likes: string[];
  reports: ContentReport[];
  mode: "reduced" | "balanced" | "immersive";
  accent: Accent;
  economy?: EconomyState;
  blockTemplates?: BlockTemplate[];
  templates?: EntryTemplate[];
  invites?: SpaceInvite[];
  supportLedger?: SupportTransfer[];
  signals?: Record<string, ("inspired" | "useful" | "curious")[]>;
  appearance?: Appearance;
  lastSyncedAt: string | null;
}
export const emptyProfile = (): SocialProfile => ({
  name: "Explorador",
  bio: "Un universo por descubrir.",
  interests: "Arte, historias y mundos por crear",
  avatar: "spark",
  identities: {},
});
export function emptySocialState(ownerId: string): SocialState {
  return {
    version: 1,
    ownerId,
    spaces: [],
    channels: [],
    entries: [],
    messages: [],
    memberships: [],
    profile: emptyProfile(),
    blocked: [],
    drafts: [],
    outbox: [],
    bookmarks: [],
    likes: [],
    reports: [],
    mode: "balanced",
    accent: "cyan",
    lastSyncedAt: null,
  };
}
export function identityFor(
  state: SocialState,
  spaceId?: string | null,
  channelId?: string | null,
) {
  const alias = (key?: string | null) =>
    key && Object.prototype.hasOwnProperty.call(state.profile.identities, key)
      ? state.profile.identities[key]
      : undefined;
  return alias(channelId) || alias(spaceId) || state.profile.name;
}
/** Keeps the visible total in step until the server sends its own. */
export const countMember = (spaces: SocialSpace[], spaceId: string, change: 1 | -1) =>
  spaces.map((space) =>
    space.id === spaceId && space.memberCount !== undefined
      ? { ...space, memberCount: Math.max(0, space.memberCount + change) }
      : space,
  );
const replaceById = <T extends { id: string }>(items: T[], item: T) => [
  ...items.filter((old) => old.id !== item.id),
  item,
];
export function applyMutation(
  state: SocialState,
  request: SocialMutation,
): Result<SocialState, Failure> {
  const fail = (message: string) => err(new ValidationFailure(message));
  const guarded = guardMutation(state, request);
  if (!guarded.ok) return guarded;
  const mutation = guarded.value;
  switch (mutation.type) {
    case "create_space": {
      const { space, generalChannelId } = mutation;
      if (!isNewSpace(space) || !isNewEntityId(generalChannelId) || generalChannelId === space.id)
        return fail("Revisa los datos del Entorno. Admite hasta 20 reglas de 500 caracteres y 2.000 en total.");
      if (state.spaces.some((s) => s.id === space.id) || state.channels.some((c) => c.id === generalChannelId))
        return fail("Este Entorno o su Canal General ya existe.");
      return ok({
        ...state,
        spaces: [...state.spaces, { ...space, accent: "cyan", ownerId: state.ownerId }],
        memberships: [...state.memberships, space.id],
        channels: [...state.channels, {
          id: generalChannelId, spaceId: space.id, name: "General", description: "Aquí empieza la conversación.",
        }],
      });
    }
    case "create_channel": {
      const { channel } = mutation;
      if (!isNewChannel(channel)) return fail("Revisa el nombre y la descripción del Canal.");
      const space = state.spaces.find((s) => s.id === channel.spaceId);
      if (!space || !state.memberships.includes(space.id) || !hasSpacePermission(state, space, "manage_channels"))
        return fail("Necesitas permiso para crear Canales en este Entorno.");
      if (state.channels.some((c) => c.id === channel.id)) return fail("Este Canal ya existe.");
      return ok({ ...state, channels: [...state.channels, channel] });
    }
    case "join": {
      const space = state.spaces.find((s) => s.id === mutation.spaceId);
      if (space && membershipRestriction(state, space.id)?.kind === "ban")
        return fail("Tu acceso al Entorno está suspendido.");
      if (!space || space.visibility !== "public")
        return fail("Este Entorno requiere una invitación.");
      if (!canOpenSpace(state, space)) return fail(NOT_FOR_YOU);
      if (state.memberships.includes(space.id)) return ok(state);
      return ok({
        ...state,
        memberships: [...state.memberships, space.id],
        spaces: countMember(state.spaces, space.id, 1),
      });
    }
    case "entry": {
      const e = mutation.entry;
      if (e.spaceId && membershipRestriction(state, e.spaceId))
        return fail(
          "Tienes una restricción activa en este Entorno. Consulta su motivo en tu perfil.",
        );
      const publication = publicationError(state, e);
      if (publication) return fail(publication);
      if (
        e.authorId !== state.ownerId ||
        !e.title.trim() ||
        e.title.length > 120 ||
        !e.body.trim() ||
        e.body.length > 12000
      )
        return fail(
          "Añade un título (máximo 120) y contenido (máximo 12.000 caracteres).",
        );
      if (e.spaceId && !state.memberships.includes(e.spaceId))
        return fail("Únete al Entorno antes de publicar.");
      if (
        e.channelId &&
        !state.channels.some(
          (c) => c.id === e.channelId && c.spaceId === e.spaceId,
        )
      )
        return fail("El Canal no pertenece a este Entorno.");
      return ok({
        ...state,
        entries: replaceById(state.entries, {
          ...e,
          reviewStatus: state.spaces.some(
            (s) =>
              s.id === e.spaceId &&
              s.presentation?.requireReview &&
              !managesSpace(state, s),
          )
            ? "pending"
            : "published",
        }),
        drafts: state.drafts.filter((d) => d.id !== e.id),
      });
    }
    case "message": {
      const m = mutation.message,
        conversation = state.conversations?.find((v) => v.id === m.channelId),
        c = state.channels.find(
          (c) => c.id === (conversation?.channelId ?? m.channelId),
        );
      if (!canReadConversation(state, m.channelId))
        return fail("No tienes acceso a esta conversación.");
      if (
        !conversation &&
        (!c ||
          !state.memberships.includes(c.spaceId) ||
          !canAccessChannel(state, c))
      )
        return fail("Únete al Entorno para conversar en este Canal.");
      if (!conversation && c) {
        const allowed = canWriteChannel(state, c);
        if (!allowed.ok) return allowed;
      }
      if (
        (c || conversation?.spaceId) &&
        membershipRestriction(state, c?.spaceId ?? conversation!.spaceId!)
      )
        return fail(
          "Tienes una restricción activa en este Entorno. Consulta su motivo en tu perfil.",
        );
      const space = state.spaces.find(
        (s) => s.id === (c?.spaceId ?? conversation?.spaceId),
      );
      if (space?.presentation && !managesSpace(state, space)) {
        if (!space.presentation.allowLinks && /https?:\/\/|www\./i.test(m.body))
          return fail("Este Entorno no permite enlaces en los mensajes.");
        const previous = state.messages
          .filter(
            (v) => v.channelId === m.channelId && v.authorId === state.ownerId,
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        if (
          previous &&
          Date.parse(m.createdAt) - Date.parse(previous.createdAt) <
            space.presentation.slowMode * 1000
        )
          return fail(
            "El modo lento está activo. Espera antes de volver a enviar.",
          );
      }
      if (
        m.authorId !== state.ownerId ||
        !m.body.trim() ||
        m.body.length > MESSAGE_LIMIT
      )
        return fail("Escribe un mensaje de hasta 4.000 caracteres.");
      return ok(space ? publishFiltered(state, space.id, m) : { ...state, messages: replaceById(state.messages, m) });
    }
    case "direct_policy":
      if (!["shared", "existing", "closed"].includes(mutation.policy)) return fail("Revisa la preferencia de mensajes.");
      return ok({ ...state, directPolicy: mutation.policy });
    case "direct_message": {
      const contact = state.directContacts?.find((person) => person.userId === mutation.peerId);
      if (!contact?.canSend || state.ownerId === mutation.peerId || state.blocked.includes(mutation.peerId))
        return fail("Esta conversación no admite mensajes.");
      if (!isNewEntityId(mutation.messageId) || !mutation.body.trim() || mutation.body.length > MESSAGE_LIMIT ||
          !isDirectBody(mutation.body) || !Number.isFinite(Date.parse(mutation.createdAt)))
        return fail("Escribe un mensaje de hasta 4.000 caracteres.");
      const { type: _type, peerId, messageId, ...content } = mutation;
      return ok({ ...state, messages: replaceById(state.messages, {
        ...content, id: "dmmsg:" + messageId, channelId: "dm:" + peerId, authorId: state.ownerId,
        authorName: state.profile.name,
      }) });
    }
    case "profile":
      if (
        !mutation.profile.name.trim() ||
        mutation.profile.name.length > 40 ||
        mutation.profile.bio.length > 240 ||
        mutation.profile.interests.length > 160 ||
        Object.values(mutation.profile.identities).some((n) => n.length > 40)
      )
        return fail(
          "Revisa la longitud del nombre, la biografía y las identidades.",
        );
      return ok({ ...state, profile: mutation.profile });
    case "report":
      if (
        !state.entries.some((e) => e.id === mutation.report.entryId) ||
        !mutation.report.reason.trim() ||
        mutation.report.reason.length > 500
      )
        return fail("Selecciona una Entrada y explica el motivo.");
      return ok({
        ...state,
        reports: replaceById(state.reports, mutation.report),
      });
    case "block":
      if (!mutation.userId.trim() || mutation.userId.length > 160 || (mutation.name !== undefined && (!mutation.name.trim() || mutation.name.length > 40)))
        return fail("La referencia de la cuenta no es válida.");
      if (mutation.userId === state.ownerId)
        return fail("No puedes bloquear tu propia cuenta.");
      return ok({
        ...state,
        blocked: [...new Set([...state.blocked, mutation.userId])],
        blockedAccounts: mutation.name
          ? [...(state.blockedAccounts ?? []).filter((account) => account.userId !== mutation.userId), { userId: mutation.userId, name: mutation.name }]
          : state.blockedAccounts,
      });
    case "unblock":
      if (!mutation.userId.trim() || mutation.userId.length > 160 || mutation.userId === state.ownerId)
        return fail("La referencia de la cuenta no es válida.");
      return ok({
        ...state,
        blocked: state.blocked.filter((id) => id !== mutation.userId),
        blockedAccounts: state.blockedAccounts?.filter((account) => account.userId !== mutation.userId),
      });
    default:
      return applyFeature(state, mutation);
  }
}
export function queueMutation(
  state: SocialState,
  payload: SocialMutation,
  operationId: string,
  demo: boolean,
): Result<SocialState, Failure> {
  if (!demo && payload.type === "create_space" &&
      state.spaces.filter((space) => space.ownerId === state.ownerId).length >= 20)
    return err(new ValidationFailure("Puedes crear hasta 20 Entornos por cuenta."));
  if (!demo && payload.type === "create_channel") {
    if (state.channels.filter((c) => c.spaceId === payload.channel.spaceId).length >= 100)
      return err(new ValidationFailure("Este Entorno ya tiene el máximo de 100 Canales."));
  }
  const written = payload.type === "entry" ? payload.entry : payload.type === "entry_edit" ? payload.patch : null;
  if (
    !demo &&
    written &&
    (written.kind === "template" ||
      !!written.unlockPrice ||
      /"type"\s*:\s*"(?:locked|donation)"/.test(written.body ?? ""))
  )
    return err(
      new ValidationFailure(
        "Con tu cuenta aún no se pueden publicar plantillas ni contenido con LX.",
      ),
    );
  // These pictures never left the device where they were chosen.
  if (!demo && written && (written.cover?.startsWith("local:") || /"localMediaId"\s*:\s*"|"local:[a-f0-9-]{36}"/.test(written.body ?? "")))
    return err(new ValidationFailure("Hay imágenes que solo están en este dispositivo. Vuelve a publicarla para subirlas."));
  if (!demo && payload.type === "message") {
    const { expiresAt, unlockPrice, maxViews, channelId } = payload.message;
    if (expiresAt || unlockPrice || maxViews)
      return err(new ValidationFailure("Con tu cuenta aún no se pueden enviar mensajes temporales ni con LX."));
    if (state.conversations?.some((c) => c.id === channelId && (c.spaceId || c.kind !== "text")))
      return err(new ValidationFailure("Esta conversación solo está en este dispositivo."));
  }
  const result = applyMutation(state, payload);
  if (!result.ok) return result;
  let next = result.value;
  if (
    demo &&
    payload.type === "entry" &&
    next.entries.find((e) => e.id === payload.entry.id)?.reviewStatus !==
      "pending"
  ) {
    const reward = rewardEntry(
      next,
      payload.entry.id,
      "publish",
      "",
      payload.entry.createdAt,
    );
    if (reward.ok) next = reward.value;
  }
  if (
    demo &&
    payload.type === "message" &&
    messageImageCount(payload.message.body) > 0
  ) {
    const charge = chargeChannelImage(
      next,
      payload.message.channelId,
      payload.message.id,
      payload.message.createdAt,
      messageImageCount(payload.message.body),
    );
    if (!charge.ok) return charge;
    next = charge.value;
  }
  return ok({
    ...next,
    outbox: demo
      ? state.outbox
      : [
          ...state.outbox,
          {
            id: operationId,
            payload,
            attempts: 0,
            nextAttemptAt: 0,
            status: "pending",
            error: null,
          },
        ],
  });
}
/** JSON equality: a missing field and an undefined one are the same. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const other = b as unknown[];
    return a.length === other.length && a.every((value, index) => sameValue(value, other[index]));
  }
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
  for (const key in left) if (!sameValue(left[key], right[key])) return false;
  for (const key in right) if (right[key] !== undefined && left[key] === undefined) return false;
  return true;
}
const keepValue = <T>(current: T, incoming: T): T => (sameValue(current, incoming) ? current : incoming);
/** Takes `incoming`, reusing every row that did not change and the whole list when none did. */
export function keepRows<T>(current: T[] | undefined, incoming: T[], key: (row: T) => string): T[] {
  if (!current) return incoming;
  let same = 0;
  while (same < incoming.length && same < current.length && incoming[same] === current[same]) same++;
  if (same === incoming.length && same === current.length) return current;
  const known = new Map<string, T>();
  for (let index = same; index < current.length; index++) known.set(key(current[index]), current[index]);
  const rows = incoming.map((row, index) => {
    if (index < same) return row;
    const old = known.get(key(row));
    return old !== undefined && sameValue(old, row) ? old : row;
  });
  return rows.length === current.length && rows.every((row, index) => row === current[index]) ? current : rows;
}
export interface MessageCursor { createdAt: string; id: string }
/** Millisecond of a message. The local stores sort and page by this same number. */
export const messageTime = (createdAt: string) => Date.parse(createdAt) || 0;
export function compareMessages(a: MessageCursor, b: MessageCursor) {
  // `toISOString` text sorts like its date, without parsing thousands of them.
  const time = a.createdAt === b.createdAt
    ? 0
    : a.createdAt.length === 24 && b.createdAt.length === 24 && a.createdAt.endsWith("Z") && b.createdAt.endsWith("Z")
      ? a.createdAt < b.createdAt ? -1 : 1
      : messageTime(a.createdAt) - messageTime(b.createdAt);
  return time || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
/** Oldest first. Returns the same list when it is already in order. */
export function orderMessages(messages: SocialMessage[]): SocialMessage[] {
  for (let index = 1; index < messages.length; index++)
    if (compareMessages(messages[index - 1], messages[index]) > 0) return [...messages].sort(compareMessages);
  return messages;
}
/** The server row wins, except for the reading marks that only this device has. */
export function mergeMessage(local: SocialMessage | undefined, incoming: SocialMessage): SocialMessage {
  if (!local) return incoming;
  const merged = { ...incoming };
  if (local.readBy && !merged.readBy) merged.readBy = local.readBy;
  if (local.revealedBy && !merged.revealedBy) merged.revealedBy = local.revealedBy;
  return keepValue(local, merged);
}
/** Applies again what this account did and the server has not confirmed. */
export function replayPending(state: SocialState): SocialState {
  let next = state;
  for (const op of state.outbox) {
    if (op.status === "failed") continue;
    const applied = applyMutation(next, op.payload);
    if (applied.ok) next = applied.value;
  }
  return next;
}
export type RemoteFeatures = FeatureCollections & Pick<SocialState, "moderationActions" | "memberReports" | "conversations"> & Partial<Pick<SocialState, "likes">>;
/** Rows that the server sends whole and already without what this account may not see. */
const sentWhole = [
  "careReports", "charters", "charterAcceptances", "spaceGovernance", "measureCases", "measureLog", "entryReports", "deskClaims", "memberNotes",
  "spaceFilters", "heldMessages", "proposals", "proposalBallots", "ownershipOffers", "successions", "closures", "installationOperators",
] as const satisfies readonly (keyof FeatureCollections)[];
/** Most Entries that `nhur_snapshot` returns. With fewer, the copy is complete. */
const SNAPSHOT_ENTRIES = 200;
/**
 * Merges the server copy by id. Local history that the copy leaves out stays, and
 * whatever the account can no longer see goes. `features` is absent on servers without `nhur_features`.
 */
export function mergeSnapshot(
  state: SocialState,
  snapshot: SocialSnapshot,
  now: string,
  features: RemoteFeatures = {},
): SocialState {
  const byId = (row: { id: string }) => row.id;
  const byUser = (row: { userId: string }) => row.userId;
  const spaces = keepRows(state.spaces, snapshot.spaces, byId);
  const channels = keepRows(state.channels, snapshot.channels, byId);
  const memberships = keepValue(state.memberships, snapshot.memberships);
  const blocked = keepValue(state.blocked, snapshot.blocked);
  // Never spread transport data into device-owned fields (owner, drafts, outbox).
  const access: SocialState = {
    ...state,
    spaces,
    channels,
    memberships,
    blocked,
    profile: keepValue(state.profile, snapshot.profile),
    directContacts: snapshot.directContacts && keepRows(state.directContacts, snapshot.directContacts, byUser),
    directPolicy: snapshot.directPolicy,
    // A server without this area says nothing about it.
    age: keepValue(state.age, snapshot.age ?? state.age),
    blockedAccounts: keepValue(
      state.blockedAccounts,
      (snapshot.blockedAccounts ?? state.blockedAccounts)?.filter((account) => blocked.includes(account.userId)),
    ),
    moderationActions: features.moderationActions
      ? keepRows(state.moderationActions, features.moderationActions, byId)
      : state.moderationActions,
    memberReports: features.memberReports
      ? keepRows(state.memberReports, features.memberReports, byId)
      : state.memberReports,
    // Its private groups. What only lives on this device, like a local call, stays.
    conversations: features.conversations
      ? keepRows(state.conversations, [...(state.conversations ?? []).filter((item) => item.spaceId || item.kind !== "text"), ...features.conversations], byId)
      : state.conversations,
    lastSyncedAt: now,
  };
  const hidden = new Set(blocked);
  // A filter kept them until the team looks, so they are not in the conversation although this device had put them there.
  const withheld = new Set(features.heldMessages?.filter((held) => held.action !== "flag").map((held) => held.message.id));
  const channelIds = new Set(channels.map(byId));
  const openSpaces = new Set(
    spaces.filter((space) => space.visibility === "public" || memberships.includes(space.id)).map(byId),
  );
  const inOpenSpace = (row: { spaceId: string | null }) => row.spaceId === null || openSpaces.has(row.spaceId);
  const conversations = new Map<string, boolean>();
  const canKeep = (id: string) => {
    let readable = conversations.get(id);
    if (readable === undefined) {
      const channel = channels.find((item) => item.id === id);
      // Archiving can be undone, so it does not discard the history.
      readable = channel
        ? memberships.includes(channel.spaceId) && canAccessChannel(access, { ...channel, archivedAt: undefined })
        : canReadConversation(access, id);
      conversations.set(id, readable);
    }
    return readable;
  };
  const rejected = new Set<string>();
  for (const { status, payload } of state.outbox) {
    if (status !== "failed") continue;
    if (payload.type === "message") rejected.add(payload.message.id);
    else if (payload.type === "direct_message") rejected.add("dmmsg:" + payload.messageId);
    else if (payload.type === "entry") rejected.add(payload.entry.id);
  }

  const received = new Set(snapshot.entries.map(byId));
  const oldestEntry = snapshot.entries.length < SNAPSHOT_ENTRIES
    ? ""
    : snapshot.entries.reduce((oldest, entry) => (entry.createdAt < oldest ? entry.createdAt : oldest), "~");
  const entries = keepRows(state.entries, [
    ...snapshot.entries,
    ...state.entries.filter((entry) =>
      !received.has(entry.id) && entry.createdAt < oldestEntry && !rejected.has(entry.id) &&
      !hidden.has(entry.authorId) && inOpenSpace(entry) && (!entry.channelId || channelIds.has(entry.channelId))),
  ], byId);

  const incoming = new Map(snapshot.messages.map((message) => [message.id, message]));
  const messages: SocialMessage[] = [];
  for (const local of state.messages) {
    const remote = incoming.get(local.id);
    if (remote) {
      messages.push(mergeMessage(local, remote));
      incoming.delete(local.id);
    } else if (!rejected.has(local.id) && !withheld.has(local.id) && !hidden.has(local.authorId) && canKeep(local.channelId)) messages.push(local);
  }
  messages.push(...incoming.values());

  /** `lasting` rows may be paged by the server: the ones it leaves out stay. */
  const refresh = <T>(
    current: T[] | undefined, fresh: T[] | undefined, key: (row: T) => string, visible: (row: T) => boolean, lasting = false,
  ) => {
    if (!current && !fresh) return undefined;
    let rows = fresh ?? current!;
    if (fresh && lasting) {
      const pending = new Map(fresh.map((row) => [key(row), row]));
      rows = (current ?? []).map((row) => {
        const update = pending.get(key(row));
        pending.delete(key(row));
        return update ?? row;
      });
      rows.push(...pending.values());
    }
    return keepRows(current, rows.filter(visible), key);
  };
  const entryIds = new Set(entries.map(byId));
  return replayPending({
    ...access,
    entries,
    likes: keepValue(state.likes, features.likes ?? state.likes),
    messages: keepRows(state.messages, orderMessages(messages), byId),
    pins: refresh(state.pins, features.pins, (pin) => pin.messageId, (pin) => canKeep(pin.channelId)),
    channelGroups: refresh(state.channelGroups, features.channelGroups, byId, inOpenSpace),
    masks: refresh(state.masks, features.masks, byId, (mask) => inOpenSpace(mask) && !hidden.has(mask.ownerId)),
    entryFolders: refresh(state.entryFolders, features.entryFolders, byId, (folder) => folder.ownerId === state.ownerId),
    ...Object.fromEntries(sentWhole.map((key) => [key, refresh<{ id: string }>(state[key], features[key], byId, () => true)])),
    channelForwards: refresh(state.channelForwards, features.channelForwards, (row) => row.channelId, () => true),
    spaceProfiles: refresh(state.spaceProfiles, features.spaceProfiles, (row) => row.spaceId + ":" + row.userId,
      (row) => inOpenSpace(row) && !hidden.has(row.userId), true),
    follows: keepValue(state.follows, (features.follows ?? state.follows)?.filter((id) => !hidden.has(id))),
    comments: refresh(state.comments, features.comments, byId, (row) => inOpenSpace(row) && !hidden.has(row.authorId), true),
    votes: refresh(state.votes, features.votes, (row) => row.entryId + ":" + row.blockId + ":" + row.userId,
      (row) => entryIds.has(row.entryId) && !hidden.has(row.userId), true),
    wikiCategories: refresh(state.wikiCategories, features.wikiCategories, byId, inOpenSpace),
    wikiPages: refresh(state.wikiPages, features.wikiPages, byId, (page) => inOpenSpace(page) && !hidden.has(page.authorId)),
  });
}
