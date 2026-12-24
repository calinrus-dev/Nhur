import { allowedCosmetics, defaultEconomy, type Appearance, type Cosmetics, type EconomyState, type SocialState } from "@nhur/domain";
import { useIdentity } from "@/features/profile/use-identity";
import { useSocialActions, useSocialStore } from "@/features/social/social-context";
import { toast } from "@/ui";

export type Plan = EconomyState["plan"];
export const defaultAppearance: Appearance = { frame: "none", bubble: "soft", style: "editorial", density: "comfortable", cover: "world" };

export const planOrder: Plan[] = ["free", "glow", "glow_up"];
/** Every difference is a look. What can be done, earned or received is the same on all of them. */
export const planInfo = {
  free: { name: "Gratis", tagline: "Participas en todo, con un estilo sencillo.", ring: "none", frame: "none" },
  glow: { name: "Glow", tagline: "Tu color y tu luz, allí donde escribes.", ring: "glow", frame: "glow" },
  glow_up: { name: "Glow Up", tagline: "Tu luz en movimiento y los estilos exclusivos.", ring: "prism", frame: "prism" },
} as const;

/** What a plan puts on the first day. Changing it afterwards is free. */
export const planLook: Record<Plan, Required<Omit<Cosmetics, "bubble">>> = {
  free: { name: "plain", frame: "none", aura: "none" },
  glow: { name: "neon", frame: "ring", aura: "halo" },
  glow_up: { name: "holo", frame: "prism", aura: "storm" },
};
export const planAllows = (plan: Plan) => allowedCosmetics({ economy: { ...defaultEconomy(), plan } });

const withPlan = (plan: Plan) => (state: SocialState): SocialState => ({
  ...state,
  economy: { ...(state.economy ?? defaultEconomy()), plan },
  appearance: { ...(state.appearance ?? defaultAppearance), frame: planInfo[plan].frame },
});
/** Demonstration only: it never stands for a purchase. Resolves to whether the plan and its look are on. */
export function useActivatePlan() {
  const store = useSocialStore(), { update } = useSocialActions(), { saveCard } = useIdentity();
  return async (plan: Plan) => {
    const result = await update(withPlan(plan));
    if (!result.ok) {
      toast.error(result.error.message);
      return false;
    }
    return saveCard({ cosmetics: { ...store.getState().profile.card?.cosmetics, ...planLook[plan] } });
  };
}
