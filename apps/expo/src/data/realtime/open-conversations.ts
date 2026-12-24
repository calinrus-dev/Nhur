/** Conversations on screen and the topic that brings each one. `RealtimeBridge` listens to them, and typing marks end when a message arrives. */
const open = new Map<string, { topic: string; times: number }>();
const watchers = new Set<() => void>();
const arrivals = new Set<(conversationId: string, authorId: string) => void>();
let current: readonly string[] = [];

function publish() {
  current = [...open.keys()];
  watchers.forEach((watcher) => watcher());
}
export function enterConversation(id: string, topic: string) {
  open.set(id, { topic, times: (open.get(id)?.times ?? 0) + 1 });
  publish();
  return () => {
    const times = (open.get(id)?.times ?? 1) - 1;
    if (times) open.set(id, { topic, times });
    else open.delete(id);
    publish();
  };
}
export const openConversations = {
  subscribe(watcher: () => void) {
    watchers.add(watcher);
    return () => void watchers.delete(watcher);
  },
  read: () => current,
  topics: () => [...open.values()].map(({ topic }) => topic),
};

export function onArrival(listener: (conversationId: string, authorId: string) => void) {
  arrivals.add(listener);
  return () => void arrivals.delete(listener);
}
export const announceArrival = (conversationId: string, authorId: string) =>
  arrivals.forEach((listener) => listener(conversationId, authorId));
