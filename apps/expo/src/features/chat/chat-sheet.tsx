import type { PropsWithChildren } from "react";
import { Sheet, type SheetProps } from "@/ui";
import { ChatContext, useChat } from "./chat-context";

/** Sheets are drawn at the root of the app, so the conversation has to travel with their content. */
export function ChatSheet({ children, ...props }: PropsWithChildren<SheetProps>) {
  const chat = useChat();
  return (
    <Sheet {...props}>
      <ChatContext.Provider value={chat}>{children}</ChatContext.Provider>
    </Sheet>
  );
}
