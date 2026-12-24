import { memberView, type Mentionable, type SocialState } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";

const names = (state: SocialState, ids: readonly string[], spaceId: string | null) => ids.map((id) => memberView(state, id, spaceId).name);
const pair = (ids: readonly string[], found: readonly string[]): Mentionable[] => ids.map((userId, index) => ({ userId, name: found[index] }));

/** Names of these people as seen in the Space. */
export function useMemberNames(ids: readonly string[] | undefined, spaceId: string | null): Mentionable[] {
  const found = useSocialSelector((s) => (ids?.length ? names(s, ids, spaceId) : none));
  return ids?.length ? pair(ids, found) : nobody;
}
const none: string[] = [];
const nobody: Mentionable[] = [];

/** Everyone who takes part: members of the Space that are known here and people who have written. */
export function useParticipants(id: string, spaceId: string | null, channelId: string | null): Mentionable[] {
  const ids = useSocialSelector((s) => {
    if (id.startsWith("dm:")) return [id.slice(3), s.ownerId];
    const channel = s.channels.find((item) => item.id === channelId);
    const closed = channel?.access === "invite" ? new Set([...(channel.memberIds ?? []), s.ownerId]) : null;
    const found = new Set<string>();
    for (const message of s.messages) if (message.channelId === id) found.add(message.authorId);
    for (const profile of s.spaceProfiles ?? [])
      if (profile.spaceId === spaceId && (!closed || closed.has(profile.userId))) found.add(profile.userId);
    s.conversations?.find((item) => item.id === id)?.participantIds.forEach((person) => found.add(person));
    return [...found].filter((person) => !s.blocked.includes(person));
  });
  return useMemberNames(ids, spaceId);
}
