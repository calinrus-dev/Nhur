import { useEffect } from "react";
import type { Href } from "expo-router";
import { useSocialStatus } from "@/features/social/social-context";
import { useRouter } from "@/hooks/use-router";

/** For an address that is only a way in to another one. It goes back to the main screens instead of opening them again. */
export function Relocate({ href }: { href: Href }) {
  const router = useRouter(), { ready } = useSocialStatus(), to = JSON.stringify(href);
  useEffect(() => {
    // Until the data opens nobody knows which Spaces are theirs, and an address opened from outside is still settling.
    if (ready) router.replace(JSON.parse(to) as Href);
  }, [ready, router, to]);
  return null;
}
