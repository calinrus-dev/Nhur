import { canReadChannel, type SocialChannel, type SocialState } from "@nhur/domain";
import { useConversationList } from "@/data/social/selectors";
import type { LocalSocialState } from "@/data/social/local-state";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { isRoom } from "./channel-kinds";

/** What this device remembers about each Space. It never travels to the server. */
export type DeviceState = LocalSocialState & {
  /** Roles of this account that were already celebrated. */
  seenRoles?: Record<string, string[]>;
  /** Last Channel opened from a list. */
  lastChannels?: Record<string, string>;
};

export function useRememberChannel() {
  const { update } = useSocialActions();
  return ({ id, spaceId }: SocialChannel) =>
    void update((s: DeviceState): DeviceState => (s.lastChannels?.[spaceId] === id ? s : { ...s, lastChannels: { ...s.lastChannels, [spaceId]: id } }));
}

/** Channel to go back to: the last one opened, the last one written in or, failing that, the liveliest. */
export function useResumeChannel(spaceId: string): { channel: SocialChannel; visited: boolean } | null {
  const recent = useConversationList(spaceId).map((conversation) => conversation.id);
  const id = useSocialSelector((s: DeviceState) => {
    const open = (channelId?: string) => {
      const channel = s.channels.find((item) => item.id === channelId && item.spaceId === spaceId);
      return channel && !channel.archivedAt && !isRoom(channel) && canReadChannel(s, channel) ? channel.id : undefined;
    };
    return open(s.lastChannels?.[spaceId]) ?? open(lastWritten(s, spaceId)) ?? recent.find((channelId) => open(channelId));
  });
  const channel = useSocialSelector((s) => s.channels.find((item) => item.id === id));
  const visited = useSocialSelector((s: DeviceState) => !!id && (s.lastChannels?.[spaceId] === id || lastWritten(s, spaceId) === id));
  return channel ? { channel, visited } : null;
}
function lastWritten(state: SocialState, spaceId: string) {
  const inside = new Set(state.channels.filter((channel) => channel.spaceId === spaceId).map((channel) => channel.id));
  return state.messages.findLast((message) => message.authorId === state.ownerId && inside.has(message.channelId))?.channelId;
}
