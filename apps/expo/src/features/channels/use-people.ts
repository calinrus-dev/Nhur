import { activeModeration, memberView, type MemberView, type SocialState } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";

/** Everyone known in a Space: profiles, team, role holders and authors, without banned or expelled people. */
function peopleOf(state: SocialState, spaceId: string) {
  const space = state.spaces.find((item) => item.id === spaceId);
  if (!space) return [];
  const names = new Map<string, string | undefined>();
  const add = (id: string | undefined, name?: string) => {
    if (id) names.set(id, names.get(id) ?? name);
  };
  add(space.ownerId);
  space.admins?.forEach((id) => add(id));
  space.moderators?.forEach((id) => add(id));
  space.presentation?.roles.forEach((role) => role.memberIds.forEach((id) => add(id)));
  state.spaceProfiles?.forEach((profile) => profile.spaceId === spaceId && add(profile.userId, profile.name));
  const channels = new Set(state.channels.filter((channel) => channel.spaceId === spaceId).map((channel) => channel.id));
  state.messages.forEach((message) => channels.has(message.channelId) && add(message.authorId, message.authorName));
  state.entries.forEach((entry) => entry.spaceId === spaceId && add(entry.authorId, entry.authorName));
  if (state.memberships.includes(spaceId)) add(state.ownerId);
  else names.delete(state.ownerId);
  return [...names]
    .filter(([id]) => {
      if (activeModeration(state, spaceId, id).some((action) => action.kind === "ban")) return false;
      const joined = state.spaceProfiles?.find((profile) => profile.spaceId === spaceId && profile.userId === id)?.joinedAt ?? "";
      return !state.moderationActions?.some(
        (action) => action.spaceId === spaceId && action.targetId === id && action.kind === "kick" && !action.revokedAt && action.createdAt >= joined,
      );
    })
    .map(([id, name]) => memberView(state, id, spaceId, name));
}

/** Strings keep the selection stable for the one-level comparison of the store. */
export function useSpacePeople(spaceId: string): MemberView[] {
  return useSocialSelector((s) => peopleOf(s, spaceId).map((person) => JSON.stringify(person))).map(
    (person) => JSON.parse(person) as MemberView,
  );
}
