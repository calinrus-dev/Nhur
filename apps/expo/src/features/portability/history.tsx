import { useEffect, useEffectEvent, useRef, useState } from "react";
import { conversationMessages } from "@/data/social/conversations";
import { useHistoryPage, useSocialActions, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import type { HistoryRead } from "./archive/write";

interface Request { id: string; onCount: (messages: number) => void; onEnd: (read: HistoryRead) => void }
const RETRIES = 2, RETRY_MS = 1500, OPEN_MS = 10_000;
/** Reads a conversation back to its beginning with the same pages as the chat, from the disk first and then from the server. */
export function useHistoryReader() {
  const [request, setRequest] = useState<Request | null>(null);
  const read = (id: string, onCount: Request["onCount"], signal: AbortSignal) =>
    new Promise<HistoryRead>((resolve) => {
      const onEnd = (found: HistoryRead) => {
        setRequest(null);
        resolve(found);
      };
      signal.addEventListener("abort", () => onEnd({ messages: [], complete: false }), { once: true });
      setRequest({ id, onCount, onEnd });
    });
  return { read, reader: request && <HistoryDriver key={request.id} {...request} /> };
}
function HistoryDriver({ id, onCount, onEnd }: Request) {
  const store = useSocialStore(), { history } = useSocialActions(), { demo, online } = useSocialStatus();
  // Every conversation that is not open shares one value, so this tells when the first page has arrived.
  const page = useHistoryPage(id), unopened = useHistoryPage("");
  const trail = useRef({ mark: "", tries: 0 });
  const advance = useEffectEvent(() => {
    const state = store.getState(), gap = state.historyGaps?.[id]?.[0]?.id ?? "";
    const total = state.messages.reduce((count, message) => count + Number(message.channelId === id), 0);
    const end = (complete: boolean) => onEnd({ messages: conversationMessages(state, id), complete: complete && (demo || online) });
    const { mark, tries } = trail.current, next = `${total}:${gap}`;
    onCount(total);
    if (mark && !page.hasOlder && !gap) return end(true);
    if (mark === next && tries >= RETRIES) return end(false);
    trail.current = { mark: next, tries: mark === next ? tries + 1 : 0 };
    return setTimeout(() => history.loadOlder(id), mark === next ? RETRY_MS : 0);
  });
  useEffect(() => {
    history.open(id);
    return () => history.close(id);
  }, [history, id]);
  const giveUp = useEffectEvent(() => onEnd({ messages: conversationMessages(store.getState(), id), complete: false }));
  useEffect(() => {
    if (page === unopened) {
      const late = setTimeout(() => giveUp(), OPEN_MS);
      return () => clearTimeout(late);
    }
    if (page.loadingOlder) return;
    const timer = advance();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [page, unopened]);
  return null;
}
