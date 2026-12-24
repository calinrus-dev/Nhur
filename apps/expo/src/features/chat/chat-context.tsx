import { createContext, useContext } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import type { MediaAttachment, SocialMessage } from "@nhur/domain";

export interface Frame { x: number; y: number; width: number; height: number }
/** A message over the conversation, with the place it came from and the shape it had there. */
export interface RaisedMessage { message: SocialMessage; frame: Frame; first: boolean; last: boolean }
/** What is happening in one open conversation. Rows subscribe only to the piece they need. */
export interface ChatUi {
  replyTo: SocialMessage | null;
  editing: SocialMessage | null;
  /** Message to light up after a jump. `turn` repeats the effect on the same message. */
  highlight: { id: string; turn: number } | null;
  raised: RaisedMessage | null;
  reactions: string | null;
  /** Pictures open on the whole screen and the one in view. */
  image: { album: MediaAttachment[]; index: number; /** Came from another picture, so the screen is already dark. */ turned?: boolean } | null;
  /** Message that waits for a reaction from the whole emoji picker. */
  picking: SocialMessage | null;
  /** Message on its way out, just before it is deleted. */
  leaving: string | null;
  search: string | null;
  info: boolean;
}
export type ChatUiStore = StoreApi<ChatUi>;
export const createChatUi = (): ChatUiStore =>
  createStore<ChatUi>(() => ({ replyTo: null, editing: null, highlight: null, raised: null, reactions: null, image: null, picking: null, leaving: null, search: null, info: false }));

export interface ChatContextValue {
  id: string;
  kind: "channel" | "direct" | "group";
  spaceId: string | null;
  channelId: string | null;
  ownerId: string;
  demo: boolean;
  /** Messages newer than this arrive with movement. */
  openedAt: number;
  /** Messages that already made their entrance, so scrolling back does not repeat it. */
  arrived: Set<string>;
  /** Long messages that were opened to read them whole. */
  unfolded: Set<string>;
  ui: ChatUiStore;
  react: (message: SocialMessage, emoji: string) => void;
  jumpTo: (messageId: string) => void;
}
export const ChatContext = createContext<ChatContextValue | null>(null);
export function useChat() {
  const chat = useContext(ChatContext);
  if (!chat) throw new Error("Use it inside a conversation");
  return chat;
}
export const useChatUi = <T,>(select: (ui: ChatUi) => T): T => useStore(useChat().ui, select);
