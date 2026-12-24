import { create } from "zustand";

/** The conversation that is open, alone or next to the inbox. `openConversations` also counts the rows of the inbox. */
export const useReading = create<{ id: string | null }>(() => ({ id: null }));
export function startReading(id: string) {
  useReading.setState({ id });
  return () => useReading.setState((now) => (now.id === id ? { id: null } : now));
}
