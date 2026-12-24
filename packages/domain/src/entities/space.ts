/**
 * Space — an immersive community. NEVER call these "servers" or "groups".
 * Pure domain entity: no framework imports allowed in domain/.
 */

export enum SpaceVisibility {
  Public = 'public',
  Unlisted = 'unlisted',
  Private = 'private',
}

export interface Space {
  id: string;
  name: string;
  description: string;
  iconUrl?: string;
  bannerUrl?: string;
  visibility: SpaceVisibility;
  ownerId: string;
  memberCount: number;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}
