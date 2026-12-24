import { allowedCosmetics, canWear, cosmeticPlans, defaultEconomy, storeCatalog, type Cosmetics } from "@nhur/domain";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { useIdentity } from "@/features/profile/use-identity";
import { useSocialActions, useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { toast } from "@/ui";
import type { Plan } from "./plans";

export type LookKind = keyof Cosmetics;
/** A look on its hanger: what it changes and which one it is. */
export type LookPiece = { [K in LookKind]-?: { kind: K; id: NonNullable<Cosmetics[K]> } }[LookKind];

/** What it takes to wear a piece: nothing, a plan or an amount of LX. */
export type Access = { state: "worn" | "ready" } | { state: "plan"; plan: Plan } | { state: "price"; price: number };

/** The own look, with what the account can wear and how to put it on. */
export function useWardrobe() {
  const store = useSocialStore(), { update } = useSocialActions(), { saveCard } = useIdentity();
  const member = useMember(useOwnerId());
  const economy = useSocialSelector((s) => s.economy);
  const allowed = allowedCosmetics({ economy });
  const bubble = economy?.equippedBubble;
  const worn: Cosmetics = { ...member.cosmetics, bubble: canWear(allowed, "bubble", bubble) ? bubble : undefined };
  const wears = ({ kind, id }: LookPiece) => (worn[kind] ?? (kind === "name" ? "plain" : "none")) === id;
  return {
    member,
    worn,
    access(piece: LookPiece): Access {
      if (wears(piece)) return { state: "worn" };
      if (canWear(allowed, piece.kind, piece.id)) return { state: "ready" };
      if (piece.kind === "bubble") return { state: "price", price: storeCatalog.find((item) => item.id === piece.id)?.price ?? 0 };
      const plans: Record<string, Plan> = cosmeticPlans[piece.kind];
      return { state: "plan", plan: plans[piece.id] };
    },
    /** Without an id it takes the piece off. */
    async wear(kind: LookKind, id: string | undefined) {
      if (kind === "bubble") {
        // New messages read it from here, and the profile shows it from the card.
        const result = await update((s) => ({ ...s, economy: { ...(s.economy ?? defaultEconomy()), equippedBubble: id } }));
        if (!result.ok) {
          toast.error(result.error.message);
          return false;
        }
      }
      return saveCard({ cosmetics: { ...store.getState().profile.card?.cosmetics, [kind]: id } });
    },
  };
}
