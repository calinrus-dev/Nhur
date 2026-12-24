import { callsForMe, hasConversationMark } from "@nhur/domain";
import { conversationInputs, listConversations } from "@/data/social/conversations";
import { useContentQuery } from "@/features/content/derived";

/** A number is something said to this person. Without it, `fresh` only says there is something new. */
export interface Signal { calls: number; fresh: boolean }
export interface Signals {
  /** Private conversations with something to read. */
  chats: number;
  /** Channels of each Space. */
  spaces: Partial<Record<string, Signal>>;
  channels: Partial<Record<string, Signal>>;
  /** All the Spaces together. */
  all: Signal;
}
const add = (one: Signal | undefined, other: Signal): Signal => ({ calls: (one?.calls ?? 0) + other.calls, fresh: true });

export function useSignals(): Signals {
  return useContentQuery("signals", (s) => [...conversationInputs(s), s.conversationFolders], (s) => {
    const signals: Signals = { chats: 0, spaces: {}, channels: {}, all: { calls: 0, fresh: false } };
    for (const { id, kind, spaceId, unread } of listConversations(s)) {
      if (!unread) continue;
      const muted = hasConversationMark(s, id, "muted");
      if (kind !== "channel") {
        if (!muted) signals.chats++;
        continue;
      }
      // Muting a Channel hides its news, not what someone says to this person.
      const calls = callsForMe(s, id, unread) ? 1 : 0;
      if (muted && !calls) continue;
      const signal = { calls, fresh: true };
      signals.channels[id] = signal;
      signals.spaces[spaceId!] = add(signals.spaces[spaceId!], signal);
      signals.all = add(signals.all, signal);
    }
    return signals;
  });
}
export const signalText = (signal: Signal | undefined) =>
  !signal?.fresh ? "" : signal.calls ? `te hablan en ${signal.calls === 1 ? "un Canal" : `${signal.calls} Canales`}` : "hay mensajes nuevos";
