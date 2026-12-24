import { isNewChannel, isNewEntityId, isNewSpace } from "./space-creation";
import { isConversationFolderList } from "./conversation-folders";
import { rolePermissions } from "./roles";
import { chatBubblePresets, chatFonts, legacyChatBubbleStyles, type SocialSnapshot, type SocialState } from "./model";
import { ENTRY_DRAFT_BODY_LIMIT } from "../entities/entry";
import { MESSAGE_LIMIT } from "./features";
import { isFeatureType } from "./feature-dispatch";
import { isDirectBody } from "./message-content";
import { reactionKindLimit } from "../chat/handlers";
import { roleShapes } from "../channels/role-look";
import { isBirthDate } from "../safety/age";
import { ageMethods } from "../safety/types";
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 12000): v is string =>
  typeof v === "string" && v.length <= max;
const nullable = (v: unknown) => v === null || str(v, 160);
const strings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= 5000 && v.every((i) => str(i, 500));
const list = (v: unknown, check: (i: Record<string, unknown>) => boolean) =>
  Array.isArray(v) &&
  v.length <= 10000 &&
  v.every((i) => record(i) && check(i));
const art = (v: unknown) => ["pixel", "world", "role"].includes(String(v));
const accent = (v: unknown) =>
  [
    "cyan",
    "violet",
    "rose",
    "amber",
    "mint",
    "blue",
    "coral",
    "lime",
    "stone",
  ].includes(String(v));
const hex = (v: unknown) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
/** A reason that this version does not know still covers what it is on. */
const rating = (v: unknown) =>
  v === undefined || (record(v) && [0, 16, 18].includes(Number(v.age)) && strings(v.reasons) && v.reasons.length <= 20);
const age = (v: unknown) =>
  v === undefined ||
  (record(v) &&
    str(v.declaredAt, 80) &&
    (v.birthDate === undefined || isBirthDate(v.birthDate)) &&
    (v.refused === undefined || v.refused === true) &&
    (v.correction === undefined || (record(v.correction) && isBirthDate(v.correction.birthDate) && str(v.correction.at, 80))) &&
    (v.proof === undefined ||
      (record(v.proof) && [16, 18].includes(Number(v.proof.threshold)) && str(v.proof.at, 80) && ageMethods.some((method) => method === (v.proof as { method?: unknown }).method))));
const appearance = (v: unknown) =>
  record(v) &&
  (v.customColor === undefined || hex(v.customColor)) &&
  (v.savedColors === undefined ||
    (Array.isArray(v.savedColors) &&
      v.savedColors.length <= 12 &&
      v.savedColors.every(hex))) &&
  (v.glowEnabled === undefined || typeof v.glowEnabled === "boolean") &&
  ["none", "glow", "prism"].includes(String(v.frame)) &&
  legacyChatBubbleStyles.some((style) => style === v.bubble) &&
  (v.bubblePreset === undefined || chatBubblePresets.some((style) => style === v.bubblePreset)) &&
  (v.chatFont === undefined || chatFonts.some((font) => font === v.chatFont)) &&
  ["editorial", "rounded", "terminal"].includes(String(v.style)) &&
  ["comfortable", "compact"].includes(String(v.density)) &&
  art(v.cover);
const presentation = (v: unknown) =>
  record(v) &&
  (v.catalog === undefined ||
    (Array.isArray(v.catalog) &&
      v.catalog.length <= 20 &&
      v.catalog.every((c) => str(c, 40)))) &&
  (v.featuredEntryIds === undefined || strings(v.featuredEntryIds)) &&
  str(v.icon, 12) &&
  (v.customColor === undefined || hex(v.customColor)) &&
  (v.glow === undefined || typeof v.glow === "boolean") &&
  ["list", "cards"].includes(String(v.layout)) &&
  str(v.welcome, 240) &&
  typeof v.slowMode === "number" &&
  [0, 5, 15, 30, 60].includes(v.slowMode) &&
  typeof v.requireReview === "boolean" &&
  typeof v.allowLinks === "boolean" &&
  rating(v.rating) &&
  list(
    v.roles,
    (r) =>
      str(r.id, 160) &&
      str(r.name, 40) &&
      (r.rank === undefined ||
        (Number.isSafeInteger(r.rank) &&
          Number(r.rank) >= 0 &&
          Number(r.rank) <= 899)) &&
      (r.permissions === undefined ||
        (Array.isArray(r.permissions) &&
          r.permissions.length <= rolePermissions.length &&
          r.permissions.every((p) => rolePermissions.includes(p as never)))) &&
      (r.customColor === undefined || hex(r.customColor)) &&
      (r.background === undefined || hex(r.background)) &&
      (r.glow === undefined || typeof r.glow === "boolean") &&
      (r.icon === undefined || str(r.icon, 40)) &&
      (r.shape === undefined || roleShapes.some((shape) => shape === r.shape)) &&
      accent(r.color) &&
      strings(r.memberIds) &&
      (r.publishGlobal === undefined || typeof r.publishGlobal === "boolean"),
  );
const profile = (v: unknown) =>
  record(v) &&
  str(v.name, 40) &&
  str(v.bio, 240) &&
  str(v.interests, 160) &&
  str(v.avatar, 40) &&
  record(v.identities) &&
  Object.keys(v.identities).length <= 500 &&
  Object.values(v.identities).every((n) => str(n, 40));
export function isSocialSnapshot(v: unknown): v is SocialSnapshot {
  return (
    record(v) &&
    profile(v.profile) &&
    strings(v.memberships) &&
    strings(v.blocked) &&
    age(v.age) &&
    (v.directPolicy === undefined || ["shared", "existing", "closed"].includes(String(v.directPolicy))) &&
    (v.directContacts === undefined || list(v.directContacts, (contact) => str(contact.userId, 160) && str(contact.name, 40) && typeof contact.canSend === "boolean" && typeof contact.hasHistory === "boolean")) &&
    (v.blockedAccounts === undefined || list(v.blockedAccounts, (account) => str(account.userId, 160) && str(account.name, 40))) &&
    list(
      v.spaces,
      (i) =>
        (i.ownerId === undefined || str(i.ownerId, 160)) &&
        (i.moderators === undefined || strings(i.moderators)) &&
        (i.admins === undefined || strings(i.admins)) &&
        str(i.id, 160) &&
        str(i.name, 80) &&
        str(i.description, 1000) &&
        str(i.category, 80) &&
        art(i.art) &&
        accent(i.accent) &&
        strings(i.rules) &&
        ["public", "private"].includes(String(i.visibility)) &&
        (i.presentation === undefined || presentation(i.presentation)),
    ) &&
    list(
      v.channels,
      (i) =>
        str(i.id, 160) &&
        str(i.spaceId, 160) &&
        str(i.name, 80) &&
        str(i.description, 500) &&
        rating(i.rating) &&
        (i.accent === undefined || accent(i.accent)) &&
        (i.customColor === undefined || hex(i.customColor)) &&
        (i.archivedAt === undefined || str(i.archivedAt, 80)) &&
        (i.access === undefined ||
          ["open", "invite"].includes(String(i.access))) &&
        (i.memberIds === undefined || strings(i.memberIds)) &&
        (i.imageCost === undefined ||
          (Number.isSafeInteger(i.imageCost) &&
            Number(i.imageCost) >= 0 &&
            Number(i.imageCost) <= 1000)),
    ) &&
    list(v.entries, entry) &&
    list(v.messages, message)
  );
}
const publication = (i: Record<string, unknown>) =>
  (i.category === undefined || str(i.category, 40)) &&
  (i.tags === undefined ||
    (Array.isArray(i.tags) &&
      i.tags.length <= 12 &&
      i.tags.every((t) => str(t, 40)))) &&
  (i.collaborators === undefined ||
    (Array.isArray(i.collaborators) &&
      i.collaborators.length <= 12 &&
      i.collaborators.every(
        (c) =>
          record(c) &&
          str(c.userId, 160) &&
          str(c.name, 40) &&
          ["editor", "reviewer"].includes(String(c.role)),
      ))) &&
  (i.coverStyle === undefined ||
    ["plain", "frame", "glow"].includes(String(i.coverStyle))) &&
  (i.kind === undefined || ["entry", "template"].includes(String(i.kind))) &&
  (i.audience === undefined ||
    ["global", "space", "channel"].includes(String(i.audience))) &&
  (i.unlockPrice === undefined ||
    (Number.isSafeInteger(i.unlockPrice) &&
      Number(i.unlockPrice) >= 0 &&
      Number(i.unlockPrice) <= 100000)) &&
  (i.creatorPlan === undefined ||
    ["free", "glow", "glow_up"].includes(String(i.creatorPlan)));
const entry = (i: Record<string, unknown>) =>
  publication(i) &&
  rating(i.rating) &&
  (i.revision === undefined ||
    (Number.isSafeInteger(i.revision) && Number(i.revision) > 0)) &&
  (i.editedAt === undefined || str(i.editedAt, 80)) &&
  (i.revisions === undefined ||
    list(
      i.revisions,
      (r) =>
        Number.isSafeInteger(r.revision) &&
        str(r.editorId, 160) &&
        str(r.editedAt, 80),
    )) &&
  (i.moderation === undefined ||
    (record(i.moderation) &&
      str(i.moderation.reason, 500) &&
      str(i.moderation.actorId, 160) &&
      nullable(i.moderation.expiresAt) &&
      ["hide", "delete"].includes(String(i.moderation.kind)))) &&
  (i.reviewStatus === undefined ||
    ["pending", "published", "hidden"].includes(String(i.reviewStatus))) &&
  str(i.id, 160) &&
  nullable(i.spaceId) &&
  nullable(i.channelId) &&
  str(i.authorId, 160) &&
  str(i.authorName, 40) &&
  str(i.title, 120) &&
  str(i.body) &&
  str(i.createdAt, 80) &&
  (i.art === null || art(i.art));
const message = (i: Record<string, unknown>) =>
  rating(i.rating) &&
  (i.maxViews === undefined ||
    (Number.isSafeInteger(i.maxViews) &&
      Number(i.maxViews) >= 0 &&
      Number(i.maxViews) <= 100)) &&
  (i.revealedBy === undefined ||
    list(
      i.revealedBy,
      (v) =>
        str(v.userId, 160) &&
        Number.isSafeInteger(v.count) &&
        Number(v.count) >= 0 &&
        str(v.lastAt, 80),
    )) &&
  (i.readBy === undefined ||
    list(i.readBy, (r) => str(r.userId, 160) && str(r.readAt, 80))) &&
  (i.reactions === undefined ||
    (record(i.reactions) &&
      Object.keys(i.reactions).length <= reactionKindLimit &&
      Object.values(i.reactions).every(strings))) &&
  (i.deletedBy === undefined || str(i.deletedBy, 160)) &&
  (i.moderationReason === undefined || str(i.moderationReason, 500)) &&
  (i.editedAt === undefined || str(i.editedAt, 80)) &&
  (i.deletedAt === undefined || str(i.deletedAt, 80)) &&
  (i.deletedBody === undefined || str(i.deletedBody, MESSAGE_LIMIT)) &&
  (i.expiresAt === undefined || str(i.expiresAt, 80)) &&
  (i.unlockPrice === undefined ||
    (Number.isSafeInteger(i.unlockPrice) &&
      Number(i.unlockPrice) >= 0 &&
      Number(i.unlockPrice) <= 100000)) &&
  (i.creatorPlan === undefined ||
    ["free", "glow", "glow_up"].includes(String(i.creatorPlan))) &&
  str(i.id, 160) &&
  str(i.channelId, 160) &&
  str(i.authorId, 160) &&
  str(i.authorName, 40) &&
  str(i.body, MESSAGE_LIMIT) &&
  str(i.createdAt, 80);
const report = (i: Record<string, unknown>) =>
  str(i.id, 160) &&
  str(i.entryId, 160) &&
  str(i.reason, 500) &&
  (i.category === undefined || str(i.category, 40)) &&
  str(i.createdAt, 80);
function mutation(i: Record<string, unknown>): boolean {
  switch (i.type) {
    case "create_space":
      return isNewSpace(i.space) && isNewEntityId(i.generalChannelId) && i.generalChannelId !== i.space.id;
    case "create_channel":
      return isNewChannel(i.channel);
    case "join":
      return str(i.spaceId, 160);
    case "direct_policy":
      return ["shared", "existing", "closed"].includes(String(i.policy));
    case "direct_message":
      return str(i.peerId, 160) && isNewEntityId(i.messageId) && str(i.body, MESSAGE_LIMIT) && !!i.body.trim() &&
        isDirectBody(i.body) && str(i.createdAt, 80) && Number.isFinite(Date.parse(i.createdAt));
    case "block":
      return str(i.userId, 160) && !!i.userId.trim() && (i.name === undefined || (str(i.name, 40) && !!i.name.trim()));
    case "unblock":
      return str(i.userId, 160) && !!i.userId.trim();
    case "profile":
      return profile(i.profile);
    case "entry":
      return record(i.entry) && entry(i.entry);
    case "message":
      return record(i.message) && message(i.message);
    case "report":
      return record(i.report) && report(i.report);
    default:
      return isFeatureType(i.type);
  }
}
export function isSocialState(v: unknown, ownerId: string): v is SocialState {
  if (!isSocialSnapshot(v) || !record(v)) return false;
  return (
    (v.conversationFolders === undefined || isConversationFolderList(v.conversationFolders)) &&
    (v.messageDrafts === undefined ||
      (record(v.messageDrafts) &&
        Object.keys(v.messageDrafts).length <= 500 &&
        Object.values(v.messageDrafts).every((t) => str(t, MESSAGE_LIMIT)))) &&
    (v.conversations === undefined ||
      list(
        v.conversations,
        (c) =>
          str(c.id, 160) &&
          str(c.name, 80) &&
          str(c.description, 500) &&
          nullable(c.spaceId) &&
          nullable(c.channelId) &&
          ["text", "voice", "bot"].includes(String(c.kind)) &&
          ["public", "private"].includes(String(c.access)) &&
          str(c.ownerId, 160) &&
          strings(c.participantIds),
      )) &&
    (v.bots === undefined ||
      list(
        v.bots,
        (b) =>
          str(b.id, 160) &&
          str(b.name, 80) &&
          str(b.ownerId, 160) &&
          nullable(b.spaceId) &&
          str(b.systemPrompt, 8000) &&
          ["openai", "anthropic", "custom"].includes(String(b.provider)) &&
          str(b.model, 100) &&
          Array.isArray(b.tools) &&
          b.tools.length <= 5 &&
          b.tools.every((t) =>
            [
              "read_entries",
              "search_content",
              "send_messages",
              "draft_entries",
              "moderate_content",
            ].includes(String(t)),
          ) &&
          typeof b.textEnabled === "boolean" &&
          typeof b.voiceEnabled === "boolean" &&
          b.enabled === false,
      )) &&
    (v.privacy === undefined ||
      (record(v.privacy) &&
        ["online", "away", "invisible"].includes(String(v.privacy.status)) &&
        ["everyone", "mutual", "private", "nobody"].includes(
          String(v.privacy.presence),
        ) &&
        ["all", "mutual", "private", "none"].includes(String(v.privacy.receipts)) &&
        ["everyone", "invite", "nobody"].includes(
          String(v.privacy.directMessages),
        ) &&
        typeof v.privacy.sounds === "boolean" &&
        typeof v.privacy.soundVolume === "number" &&
        v.privacy.soundVolume >= 0 &&
        v.privacy.soundVolume <= 1)) &&
    (v.sensitive === undefined ||
      (record(v.sensitive) && Object.values(v.sensitive).every((choice) => ["show", "cover", "hide"].includes(String(choice))))) &&
    (v.moderationActions === undefined ||
      list(
        v.moderationActions,
        (a) =>
          str(a.id, 160) &&
          str(a.spaceId, 160) &&
          str(a.targetId, 160) &&
          str(a.actorId, 160) &&
          ["ban", "kick", "mute", "hide_profile"].includes(String(a.kind)) &&
          str(a.reason, 500) &&
          str(a.createdAt, 80) &&
          nullable(a.expiresAt) &&
          (a.revokedAt === undefined || str(a.revokedAt, 80)),
      )) &&
    (v.memberReports === undefined ||
      list(
        v.memberReports,
        (r) =>
          str(r.id, 160) &&
          nullable(r.spaceId) &&
          str(r.userId, 160) &&
          str(r.reason, 500) &&
          str(r.createdAt, 80) &&
          (r.category === undefined || str(r.category, 40)) &&
          (r.userName === undefined || str(r.userName, 40)) &&
          (r.messageId === undefined || str(r.messageId, 160)) &&
          (r.channelId === undefined || str(r.channelId, 160)) &&
          (r.excerpt === undefined || str(r.excerpt, 500)) &&
          (r.resolution === undefined ||
            (record(r.resolution) &&
              ["acted", "dismissed"].includes(String(r.resolution.outcome)) &&
              str(r.resolution.note, 500) &&
              str(r.resolution.actorId, 160) &&
              str(r.resolution.at, 80))),
      )) &&
    (v.economy === undefined ||
      (record(v.economy) &&
        ["free", "glow", "glow_up"].includes(String(v.economy.plan)) &&
        strings(v.economy.owned) &&
        strings(v.economy.unlockedEntries) &&
        (v.economy.unlockedBlocks === undefined ||
          strings(v.economy.unlockedBlocks)) &&
        (v.economy.unlockedMessages === undefined ||
          strings(v.economy.unlockedMessages)) &&
        strings(v.economy.rewardReceipts) &&
        (v.economy.equippedBubble === undefined ||
          str(v.economy.equippedBubble, 80)) &&
        list(
          v.economy.transactions,
          (t) =>
            str(t.id, 300) &&
            ["purchase", "reward", "topup", "unlock", "media"].includes(
              String(t.type),
            ) &&
            Number.isSafeInteger(t.units) &&
            Number(t.units) >= 0 &&
            Number.isSafeInteger(t.deltaUnits) &&
            Number.isSafeInteger(t.feeUnits) &&
            Number(t.feeUnits) >= 0 &&
            str(t.label, 200) &&
            str(t.createdAt, 80),
        ))) &&
    (v.blockTemplates === undefined ||
      list(
        v.blockTemplates,
        (i) =>
          str(i.id, 160) &&
          str(i.title, 120) &&
          str(i.updatedAt, 80) &&
          record(i.block) &&
          str(i.block.id, 128) &&
          str(i.block.type, 40) &&
          record(i.block.props) &&
          Array.isArray(i.block.children) &&
          JSON.stringify(i.block).length <= 12000 &&
          (i.archived === undefined || typeof i.archived === "boolean"),
      )) &&
    (v.templates === undefined ||
      list(
        v.templates,
        (i) =>
          str(i.id, 160) &&
          str(i.title, 120) &&
          str(i.body, ENTRY_DRAFT_BODY_LIMIT) &&
          (i.art === null || art(i.art)) &&
          str(i.updatedAt, 80) &&
          (i.archived === undefined || typeof i.archived === "boolean"),
      )) &&
    (v.invites === undefined ||
      list(
        v.invites,
        (i) =>
          str(i.id, 160) &&
          str(i.code, 80) &&
          str(i.spaceId, 160) &&
          nullable(i.channelId) &&
          str(i.createdBy, 160) &&
          str(i.createdAt, 80) &&
          str(i.expiresAt, 80) &&
          (i.maxUses === null ||
            (Number.isInteger(i.maxUses) && Number(i.maxUses) > 0)) &&
          typeof i.revoked === "boolean" &&
          list(
            i.joins,
            (j) => str(j.userId, 160) && str(j.name, 40) && str(j.joinedAt, 80),
          ),
      )) &&
    (v.supportLedger === undefined ||
      list(
        v.supportLedger,
        (i) =>
          str(i.id, 160) &&
          str(i.entryId, 160) &&
          str(i.fromId, 160) &&
          str(i.toId, 160) &&
          [5, 10, 25].includes(Number(i.amount)) &&
          str(i.createdAt, 80),
      )) &&
    (v.signals === undefined ||
      (record(v.signals) &&
        Object.keys(v.signals).length <= 10000 &&
        Object.values(v.signals).every(
          (a) =>
            Array.isArray(a) &&
            a.length <= 3 &&
            a.every((x) =>
              ["inspired", "useful", "curious"].includes(String(x)),
            ),
        ))) &&
    (v.cacheGeneration === undefined || isNewEntityId(v.cacheGeneration)) &&
    v.version === 1 &&
    v.ownerId === ownerId &&
    strings(v.bookmarks) &&
    strings(v.likes) &&
    ["reduced", "balanced", "immersive"].includes(String(v.mode)) &&
    accent(v.accent) &&
    (v.appearance === undefined || appearance(v.appearance)) &&
    nullable(v.lastSyncedAt) &&
    list(
      v.drafts,
      (i) =>
        publication(i) &&
        rating(i.rating) &&
        (i.archived === undefined || typeof i.archived === "boolean") &&
        (i.editingTemplateId === undefined || str(i.editingTemplateId, 160)) &&
        str(i.id, 160) &&
        nullable(i.spaceId) &&
        nullable(i.channelId) &&
        str(i.title, 120) &&
        str(i.body, ENTRY_DRAFT_BODY_LIMIT) &&
        str(i.updatedAt, 80) &&
        (i.art === null || art(i.art)),
    ) &&
    list(v.reports, report) &&
    list(
      v.outbox,
      (i) =>
        str(i.id, 160) &&
        record(i.payload) &&
        mutation(i.payload) &&
        typeof i.attempts === "number" &&
        Number.isFinite(i.attempts) &&
        typeof i.nextAttemptAt === "number" &&
        Number.isFinite(i.nextAttemptAt) &&
        ["pending", "failed"].includes(String(i.status)) &&
        (i.error === null || str(i.error, 1000)),
    )
  );
}
