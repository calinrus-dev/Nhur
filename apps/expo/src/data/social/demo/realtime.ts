import type { SocialState } from "@nhur/domain";
import type { SpacePresence } from "@/data/realtime/hub";
import { demoPeople } from "./people";

const connected: SpacePresence = {
  [demoPeople.me.id]: "online",
  [demoPeople.artesana.id]: "online",
  [demoPeople.noa.id]: "online",
  [demoPeople.luna.id]: "away",
  [demoPeople.kai.id]: "online",
  [demoPeople.bruma.id]: "away",
  [demoPeople.vega.id]: "online",
};
/** Fictional presence of the demonstration, limited to the people who take part in the Space. */
export function demoPresence(state: SocialState, spaceId: string): SpacePresence {
  const members = new Set(state.spaceProfiles?.filter((p) => p.spaceId === spaceId).map((p) => p.userId));
  if (state.memberships.includes(spaceId)) members.add(state.ownerId);
  return Object.fromEntries(Object.entries(connected).filter(([userId]) => members.has(userId)));
}
