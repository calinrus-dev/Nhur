import type { SocialEntry } from "@nhur/domain";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { routes, toast } from "@/ui";
import { shareLink } from "./share";

/** Like, save and share of one Entry, applied at once. */
export function useEntryReactions(entryId: string) {
  const { mutate, update } = useSocialActions();
  const { liked, saved } = useSocialSelector((s) => ({ liked: s.likes.includes(entryId), saved: s.bookmarks.includes(entryId) }));
  return {
    liked,
    saved,
    like: async (on: boolean) => {
      const result = await mutate({ type: "entry_like", entryId, on });
      if (!result.ok) toast.error(result.error.message);
    },
    save: async () => {
      const result = await update((s) => ({
        ...s,
        bookmarks: s.bookmarks.includes(entryId) ? s.bookmarks.filter((id) => id !== entryId) : [...s.bookmarks, entryId],
      }));
      if (!result.ok) toast.error(result.error.message);
      else toast.success(saved ? "Quitada de Guardado." : "Guardada para después.");
    },
    share: (entry: SocialEntry) => shareLink(entry.title, routes.entry(entry.id)),
  };
}
