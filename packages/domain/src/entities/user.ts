/**
 * User — the account-level entity. Presentation identity is layered
 * on top via GlobalProfile / SpaceIdentity / ChannelMask (see identity.ts).
 */

export interface User {
  id: string;
  email?: string;
  username: string;
  createdAt: string; // ISO 8601
  lastSeenAt?: string; // ISO 8601
}
