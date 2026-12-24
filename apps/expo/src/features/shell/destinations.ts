import { usePathname } from "expo-router";
import { useUnreadNotices } from "@/features/activity/notices";
import { useSocialSelector } from "@/features/social/social-context";
import type { IconName } from "@/ui";
import { useCurrentSpaceId } from "./current-space";
import { useSignals } from "./unread";

/** The five places that never change, in this order, on every screen size. */
export const destinations = [
  { key: "global", icon: "home" },
  { key: "explore", icon: "compass" },
  { key: "chats", icon: "chats" },
  { key: "notifications", icon: "bell" },
  { key: "profile", icon: "user" },
] as const satisfies { key: string; icon: IconName }[];
export type Destination = (typeof destinations)[number]["key"];

/** What waits behind each one. A number is always something said to this person. */
export function useCounts(): Partial<Record<Destination, number>> & { total: number } {
  const { chats } = useSignals(), failed = useSocialSelector((s) => s.outbox.filter((item) => item.status === "failed").length), notifications = useUnreadNotices() + failed;
  return { chats, notifications, total: chats + notifications };
}
/** Inside a Space, or in a conversation, the place takes the whole window and the panels fold. */
export function useInside() {
  const pathname = usePathname(), spaceId = useCurrentSpaceId(), talking = pathname === "/chat" || pathname === "/call";
  return { spaceId, talking, inside: !!spaceId || talking };
}
