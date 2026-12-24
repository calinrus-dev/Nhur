import { ageBand, isMinor, reachesAge, type ContentRating, type SocialState } from "@nhur/domain";
import { useAreaReady } from "@/features/social/areas";
import { useSocialSelector } from "@/features/social/social-context";

/** What this account may open and do because of its age. The date itself stays out: nothing outside its settings needs it. */
export function useAge() {
  const ready = useAreaReady("age");
  return useSocialSelector((s) => ({
    /** The server can keep the age. Until then nothing about it is offered. */
    ready,
    band: ageBand(s.age),
    minor: isMinor(s),
    declared: !!s.age?.birthDate,
    refused: !!s.age?.refused,
    /** The highest mark that opens. */
    reach: (reachesAge(s, 18) ? 18 : reachesAge(s, 16) ? 16 : 0) as ContentRating["age"],
    correcting: !!s.age?.correction,
  }));
}
/** A mark worked out from the state. It travels as text so that an equal one never renders again. */
export function useRating(read: (state: SocialState) => ContentRating | undefined): ContentRating | undefined {
  const text = useSocialSelector((s) => JSON.stringify(read(s)));
  return text === undefined ? undefined : (JSON.parse(text) as ContentRating);
}
