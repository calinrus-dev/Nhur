import { canReadChannelMessages, canReadConversation, type SocialState } from "@nhur/domain";

export interface RoomParams { id?: string; space?: string; channel?: string; chat?: string }
export interface Room {
  name: string;
  spaceId: string | null;
  channelId: string | null;
  /** People registered in the room. Presence says who is here. */
  participantIds: string[];
}

/** A voice conversation by id or Channel, or a voice Channel that has none yet. */
export function findRoom(state: SocialState, { id, chat, space, channel }: RoomParams): Room | undefined {
  const target = id ?? chat ?? channel;
  if (!target) return;
  const conversation = state.conversations?.find(
    (c) => c.kind === "voice" && (c.id === target || c.channelId === target) && (!space || c.spaceId === space) && canReadConversation(state, c.id),
  );
  if (conversation) return conversation;
  const voice = state.channels.find((c) => c.id === target && (c.kind === "voice" || c.kind === "stage") && canReadChannelMessages(state, c));
  return voice && { name: voice.name, spaceId: voice.spaceId, channelId: voice.id, participantIds: [] };
}
