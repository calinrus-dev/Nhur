import type { Block } from './block';

export const ENTRY_BODY_LIMIT = 12_000;
export const ENTRY_DRAFT_BODY_LIMIT = 100_000;

/**
 * Entry — block-based content. NEVER call these "posts".
 * An Entry is a tree of Smart Blocks authored by a user under an identity layer.
 */

/** Where an Entry is published: Global feed, a Space, a Channel, or a user profile. */
export enum EntryContext {
  Global = 'global',
  Space = 'space',
  Channel = 'channel',
  User = 'user',
}

export interface Entry {
  id: string;
  context: EntryContext;
  /** Context target: spaceId / channelId / userId depending on `context`. */
  contextId?: string;
  authorId: string;
  /** Mask used by the author in this context, if any. */
  maskId?: string;
  blocks: Block[];
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}
