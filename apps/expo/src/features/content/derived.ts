import { useStore } from "zustand";
import type { SocialState } from "@nhur/domain";
import { useSocialStore, type SocialStore } from "@/features/social/social-context";

interface Derived { inputs: unknown[]; value: unknown }
const caches = new WeakMap<SocialStore, Map<string, Derived>>();
/**
 * Lists built from several collections. They are computed again only when one of the `inputs`
 * is another object. `key` names the query with its arguments. The age and what each person
 * hides decide what can be read, so every list depends on them without having to say it.
 */
export function useContentQuery<T>(key: string, inputs: (state: SocialState) => unknown[], compute: (state: SocialState) => T): T {
  const store = useSocialStore();
  return useStore(store, (state) => {
    let cache = caches.get(store);
    if (!cache) caches.set(store, (cache = new Map()));
    const known = cache.get(key), next = [...inputs(state), state.age, state.sensitive];
    if (known && known.inputs.every((input, index) => input === next[index])) return known.value as T;
    const value = compute(state);
    cache.set(key, { inputs: next, value });
    return value;
  });
}
