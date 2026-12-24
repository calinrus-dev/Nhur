import type { Failure, Result } from "@nhur/core";
import { changeConversationFolders, type ConversationFolder, type ConversationKey } from "../social/conversation-folders";
import type { SocialState } from "../social/model";

export { changeConversationFolders, folderNameLimit, type ConversationFolder, type ConversationKey } from "../social/conversation-folders";

/**
 * Pinned and muted conversations are two folders with a fixed identifier. They are choices of this
 * device, like the rest of the folders, and share their storage, limits and validation.
 */
export type ConversationMark = "pinned" | "muted";
const marks: Record<ConversationMark, { id: string; name: string }> = {
  pinned: { id: "00000000-0000-4000-8000-000000000001", name: "Fijadas" },
  muted: { id: "00000000-0000-4000-8000-000000000002", name: "Silenciadas" },
};
export const conversationKey = (state: SocialState, id: string): ConversationKey =>
  id.startsWith("dm:") ? (id as ConversationKey) : state.conversations?.some((item) => item.id === id) ? `chat:${id}` : `channel:${id}`;

export const hasConversationMark = (state: SocialState, id: string, mark: ConversationMark) =>
  !!state.conversationFolders?.find((folder) => folder.id === marks[mark].id)?.members.includes(conversationKey(state, id));

export function markConversation(state: SocialState, id: string, mark: ConversationMark, on: boolean): Result<SocialState, Failure> {
  const members = new Set([conversationKey(state, id)]);
  const { id: folder, name } = marks[mark];
  return state.conversationFolders?.some((item) => item.id === folder)
    ? changeConversationFolders(state, { kind: on ? "add" : "remove", id: folder, members })
    : changeConversationFolders(state, { kind: "create", id: folder, name, members: on ? members : new Set() });
}
/** Ids of the muted ones, as the server names them. */
export const mutedConversations = (state: SocialState): string[] =>
  (state.conversationFolders?.find((folder) => folder.id === marks.muted.id)?.members ?? []).map((key) => (key.startsWith("dm:") ? key : key.slice(key.indexOf(":") + 1)));
/** Folders made by the person. */
export const personalFolders = (state: SocialState): ConversationFolder[] =>
  (state.conversationFolders ?? []).filter((folder) => !Object.values(marks).some((mark) => mark.id === folder.id));
