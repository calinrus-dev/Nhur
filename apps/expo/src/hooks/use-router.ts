import { useMemo } from "react";
// eslint-disable-next-line no-restricted-imports -- this is the one that everything else uses
import { useNavigationContainerRef, useRouter as useExpoRouter, type Href } from "expo-router";
import { useSocialStore } from "@/features/social/social-context";
import { mainHref } from "./home-address";

interface Opened { index?: number; routes: { name: string; state?: Opened }[] }
/** Whether one of the five destinations is in front, with nothing opened over it. */
export function mainInFront(root: Opened | undefined): boolean {
  const top = root?.routes[root.index ?? root.routes.length - 1];
  return top?.name === "__root" ? mainInFront(top.state) : top?.name === "(tabs)";
}

/**
 * The router of Expo, knowing where things live: a destination, or a Space of this person, is gone back to
 * instead of piling up a second copy of the app over what is open.
 */
export function useRouter() {
  const router = useExpoRouter(), container = useNavigationContainerRef(), store = useSocialStore();
  return useMemo(() => {
    const go = (open: (href: Href) => void) => (href: Href) => {
      const main = mainHref(href, (space) => store.getState().memberships.includes(space));
      if (!main) return open(href);
      // Between destinations there is nothing to dismiss, and Expo would do nothing at all.
      if (mainInFront(container.getRootState() as Opened | undefined)) router.navigate(main);
      else router.dismissTo(main);
    };
    return { ...router, push: go(router.push), replace: go(router.replace) };
  }, [container, router, store]);
}
