import { useGlobalSearchParams, usePathname } from "expo-router";
import { useSocialSelector } from "@/features/social/social-context";

/** Space of the current address, also for pages that only carry the id of something inside it. */
export function useCurrentSpaceId(): string | null {
  const pathname = usePathname();
  const { space, id, channel } = useGlobalSearchParams<{ space?: string; id?: string; channel?: string }>();
  return useSocialSelector((s) => {
    if (pathname === "/chat") return s.channels.find((c) => c.id === id)?.spaceId ?? s.conversations?.find((c) => c.id === id)?.spaceId ?? null;
    if (pathname === "/call") return s.channels.find((c) => c.id === channel)?.spaceId ?? null;
    if (pathname === "/entry") return s.entries.find((e) => e.id === id)?.spaceId ?? null;
    if (pathname === "/wiki-page") return s.wikiPages?.find((p) => p.id === id)?.spaceId ?? null;
    if (pathname === "/mask") return s.masks?.find((m) => m.id === id)?.spaceId ?? null;
    return space && s.spaces.some((item) => item.id === space) ? space : null;
  });
}
