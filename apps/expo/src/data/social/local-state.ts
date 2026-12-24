import type { MessageCursor, SocialState } from '@nhur/domain';

/** What this device keeps besides the shared state. It never travels to the server. */
export interface LocalSocialState extends SocialState {
  /** Date of the last message read in each conversation. `*` is when this device started counting. */
  lastRead?: Record<string, string>;
  /** First message after each stretch still missing from the local history, newest first. */
  historyGaps?: Record<string, MessageCursor[]>;
}
