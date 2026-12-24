import { auras, avatarFrames, nameStyles, type Cosmetics } from "../social/features";
import { storeCatalog } from "../social/economy";
import type { EconomyState, SocialState } from "../social/model";

type Plan = EconomyState["plan"];
type Name = NonNullable<Cosmetics["name"]>;
type Frame = NonNullable<Cosmetics["frame"]>;
type Aura = NonNullable<Cosmetics["aura"]>;

/** Cheapest plan that includes each look. Bubbles are not here: they are bought one by one. */
export const cosmeticPlans: { name: Record<Name, Plan>; frame: Record<Frame, Plan>; aura: Record<Aura, Plan> } = {
  name: { plain: "free", gradient: "free", neon: "glow", frost: "glow", ember: "glow", holo: "glow_up", gold: "glow_up" },
  frame: { none: "free", laurel: "free", ring: "glow", orbit: "glow", petals: "glow", prism: "glow_up", flame: "glow_up", circuit: "glow_up" },
  aura: { none: "free", bubbles: "free", halo: "glow", sparks: "glow", petals: "glow", snow: "glow_up", storm: "glow_up" },
};
const rank: Record<Plan, number> = { free: 0, glow: 1, glow_up: 2 };

export interface AllowedCosmetics { name: Name[]; frame: Frame[]; aura: Aura[]; bubble: string[] }
/** What this account may wear today, by its plan and its purchases. */
export function allowedCosmetics(state: Pick<SocialState, "economy">): AllowedCosmetics {
  const level = rank[state.economy?.plan ?? "free"], owned = state.economy?.owned ?? [];
  return {
    name: nameStyles.filter((value) => rank[cosmeticPlans.name[value]] <= level),
    frame: avatarFrames.filter((value) => rank[cosmeticPlans.frame[value]] <= level),
    aura: auras.filter((value) => rank[cosmeticPlans.aura[value]] <= level),
    bubble: storeCatalog.filter((item) => item.kind === "bubble" && owned.includes(item.id)).map((item) => item.id),
  };
}
/** Whether one look can be worn. An empty one always can. */
export const canWear = (allowed: AllowedCosmetics, kind: keyof Cosmetics, value: string | undefined) =>
  value === undefined || (allowed[kind] as string[]).includes(value);

/** Only what changes is checked, so a look kept from an old plan never blocks the rest of the profile. */
export function cosmeticsError(state: SocialState, next: Cosmetics | undefined) {
  const current = state.profile.card?.cosmetics, allowed = allowedCosmetics(state);
  return (["name", "frame", "aura", "bubble"] as const).some((kind) => next?.[kind] !== current?.[kind] && !canWear(allowed, kind, next?.[kind]))
    ? "Ese aspecto no está en tu plan ni en tu colección."
    : null;
}
