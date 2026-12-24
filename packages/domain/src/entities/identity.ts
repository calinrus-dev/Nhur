/**
 * Multi-layered identity. A single User presents differently depending
 * on context: one GlobalProfile, one SpaceIdentity per Space, and one
 * ChannelMask per Channel (Masks are per-channel identities).
 */

/** Account-wide public identity shown in the Global feed. */
export interface GlobalProfile {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  bio?: string;
}

/** Identity override within a specific Space. */
export interface SpaceIdentity {
  id: string;
  userId: string;
  spaceId: string;
  displayName: string;
  avatarUrl?: string;
}

/** Mask — per-Channel identity, the most specific layer. */
export interface ChannelMask {
  id: string;
  userId: string;
  channelId: string;
  displayName: string;
  avatarUrl?: string;
  /** Whether authors are anonymized to others in this Channel. */
  anonymous: boolean;
}
