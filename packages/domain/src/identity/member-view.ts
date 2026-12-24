import type { Cosmetics, MemberTitle } from "../social/features";
import type { SocialState, SpaceRole } from "../social/model";
import type { PictureRef } from "../social/theme-spec";
import { publicCard } from "./pins";

/** Reputation needed to enter each level, starting at level 1. */
export const levelThresholds = [
  0, 20, 60, 120, 220, 360, 560, 820, 1150, 1600, 2200, 3000, 4000, 5300, 7000, 9200, 12000, 15500, 20000, 26000,
] as const;
export const levelFor = (reputation: number) =>
  Math.max(1, levelThresholds.findLastIndex((minimum) => reputation >= minimum) + 1);
export function levelProgress(reputation: number) {
  const level = levelFor(reputation);
  const from = levelThresholds[level - 1];
  const to = levelThresholds[level];
  return { level, from, to: to ?? from, ratio: to === undefined ? 1 : (reputation - from) / (to - from) };
}

export interface MemberView {
  userId: string;
  own: boolean;
  name: string;
  avatar: PictureRef | null;
  cover: PictureRef | null;
  /** Highest visible role of this person in the Space. */
  role: SpaceRole | null;
  staff: "owner" | "admin" | "moderator" | null;
  titles: MemberTitle[];
  reputation: number;
  level: number;
  plan: "free" | "glow" | "glow_up";
  /** Name style, frame, aura and bubble that this person wears everywhere. */
  cosmetics?: Cosmetics;
  /** Undefined while nobody has told how many there are. */
  followers?: number;
}
// One shared empty list: a new one on every read would never compare equal in a subscription.
const noTitles: MemberTitle[] = [];
/** How a person looks inside a Space, or in Global when `spaceId` is empty. */
export function memberView(
  state: SocialState,
  userId: string,
  spaceId?: string | null,
  knownName?: string,
): MemberView {
  const own = userId === state.ownerId;
  const space = spaceId ? state.spaces.find((item) => item.id === spaceId) : undefined;
  const local = spaceId
    ? state.spaceProfiles?.find((item) => item.userId === userId && item.spaceId === spaceId)
    : undefined;
  const roles = space?.presentation?.roles.filter((role) => role.memberIds.includes(userId)) ?? [];
  const card = publicCard(state, userId);
  // Elsewhere the person may only be known by a local profile or by what they wrote.
  const seenName = () =>
    state.spaceProfiles?.find((item) => item.userId === userId && item.name)?.name ??
    state.entries.find((entry) => entry.authorId === userId)?.authorName ??
    state.messages.find((message) => message.authorId === userId && !message.mask)?.authorName;
  return {
    userId,
    own,
    name:
      local?.name ||
      (own ? (spaceId && state.profile.identities[spaceId]) || state.profile.name : undefined) ||
      knownName ||
      state.directContacts?.find((contact) => contact.userId === userId)?.name ||
      seenName() ||
      "Miembro",
    avatar: local?.avatar ?? card?.photo ?? null,
    cover: local?.cover ?? card?.cover ?? null,
    role: roles.reduce<SpaceRole | null>((top, role) => (!top || (role.rank ?? 10) > (top.rank ?? 10) ? role : top), null),
    staff: space?.ownerId === userId
      ? "owner"
      : space?.admins?.includes(userId)
        ? "admin"
        : space?.moderators?.includes(userId)
          ? "moderator"
          : null,
    titles: local?.titles ?? noTitles,
    reputation: local?.reputation ?? 0,
    level: levelFor(local?.reputation ?? 0),
    cosmetics: card?.cosmetics,
    followers: (local ?? state.spaceProfiles?.find((item) => item.userId === userId && item.followerCount !== undefined))?.followerCount,
    plan: own
      ? (state.economy?.plan ?? "free")
      : (state.entries.find((entry) => entry.authorId === userId && entry.creatorPlan)?.creatorPlan ?? "free"),
  };
}
