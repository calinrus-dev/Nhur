import type { SocialState } from "../social/model";

/** Characters have a place here: a roleplay Channel, one that asks for them, or someone who already made one. */
export const spaceUsesMasks = (state: SocialState, spaceId: string) =>
  !!state.masks?.some((mask) => mask.spaceId === spaceId && !mask.archived) ||
  state.channels.some((channel) => channel.spaceId === spaceId && !channel.archivedAt && (channel.kind === "roleplay" || channel.features?.masks === "required"));
