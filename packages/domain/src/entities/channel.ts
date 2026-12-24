/**
 * Channel — a composite area inside a Space where Entries live.
 */

export enum ChannelVisibility {
  Public = 'public',
  Restricted = 'restricted',
  Private = 'private',
  RoleLocked = 'roleLocked',
}

export interface Channel {
  id: string;
  spaceId: string;
  name: string;
  topic?: string;
  visibility: ChannelVisibility;
  position: number;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}
