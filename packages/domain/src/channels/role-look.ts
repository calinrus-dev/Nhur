import type { SpaceRole } from "../social/model";

export const roleShapes = ["shield", "hexagon", "star", "gem", "round", "banner"] as const;
export type RoleShape = (typeof roleShapes)[number];
/** Drawn part of a role, once completed. Its two colours are `customColor` and `background`. */
export interface RoleLook {
  /** Name of an icon of the app. An unknown one falls back to the one of its tier. */
  icon: string;
  shape: RoleShape;
}

/** 0 is an everyday role and 3 is next to the team. Each step adds light to the crest. */
export const roleTier = ({ rank = 10 }: Pick<SpaceRole, "rank">): 0 | 1 | 2 | 3 => (rank >= 400 ? 3 : rank >= 200 ? 2 : rank >= 80 ? 1 : 0);
const byTier = [
  { icon: "sparkles", shape: "round" },
  { icon: "gem", shape: "gem" },
  { icon: "star", shape: "hexagon" },
  { icon: "crown", shape: "shield" },
] as const;
/** Every role has a crest, also those saved before icons and shapes existed. */
export function roleLook(role: SpaceRole): RoleLook {
  const base = byTier[roleTier(role)];
  return { icon: role.icon ?? base.icon, shape: role.shape && roleShapes.includes(role.shape) ? role.shape : base.shape };
}
