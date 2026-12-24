import { View } from "react-native";
import type { Cosmetics, MemberView } from "@nhur/domain";
import { Aura as AuraScene, Avatar, Halo } from "@/ui";

type Frame = NonNullable<Cosmetics["frame"]>;
type Aura = NonNullable<Cosmetics["aura"]>;

export const nameLabels: Record<NonNullable<Cosmetics["name"]>, string> = {
  plain: "Sencillo", gradient: "Degradado", neon: "Neón", holo: "Holograma", gold: "Oro", frost: "Escarcha", ember: "Brasa",
};
export const frameLabels: Record<Frame, string> = {
  none: "Sin marco", ring: "Anillo", prism: "Prisma", orbit: "Órbita", flame: "Llama", petals: "Pétalos", circuit: "Circuito", laurel: "Laurel",
};
export const auraLabels: Record<Aura, string> = {
  none: "Sin aura", halo: "Halo", sparks: "Chispas", bubbles: "Burbujas", snow: "Nieve", petals: "Pétalos", storm: "Tormenta",
};

/** Face of a person with what they wear. Without a chosen frame, the ring of their plan. */
export function DressedAvatar({ member, size, frame = member.cosmetics?.frame, halo = false }: { member: Pick<MemberView, "name" | "avatar" | "plan" | "cosmetics">; size: number; frame?: Frame; halo?: boolean }) {
  return (
    <View style={{ width: size, height: size }}>
      {halo && <Halo size={size * 1.9} />}
      <Avatar name={member.name} picture={member.avatar} size={size} frame={frame} ring={frame ? "none" : member.plan === "glow_up" ? "prism" : member.plan === "glow" ? "glow" : "none"} />
    </View>
  );
}
/** Light and particles behind a person. Fills its parent, up to `height`. */
export const AuraLayer = ({ aura, height }: { aura: Aura | undefined; height: number }) => <AuraScene kind={aura} style={{ maxHeight: height }} />;
