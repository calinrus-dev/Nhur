import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { lxBalance } from "@nhur/domain";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { accentGradient, AnimatedNumber, glowShadow, Icon, Press, T, useTheme } from "@/ui";

export function Coin({ size = 24 }: { size?: number }) {
  const theme = useTheme();
  return (
    <View
      aria-hidden
      style={[
        { width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent, boxShadow: `${glowShadow(theme, 0.5) || "0 0 0 transparent"}, inset 0 1px 0 rgba(255, 255, 255, 0.5), inset 0 -${Math.round(size * 0.12)}px ${Math.round(size * 0.2)}px rgba(0, 0, 0, 0.18)` },
        accentGradient(theme),
      ]}
    >
      <Icon name="gem" size={size * 0.54} color={theme.onAccent} strokeWidth={2.2} />
    </View>
  );
}

/** Balance that stays in the header and opens the wallet. Without a demonstration there is no balance. */
export function BalancePill() {
  const router = useRouter(), theme = useTheme();
  const { demo } = useSocialStatus();
  const balance = useSocialSelector(lxBalance);
  return (
    <Press
      label={demo ? `Saldo: ${balance.toLocaleString("es-ES")} LX. Abrir cartera` : "Abrir cartera"}
      onPress={() => router.push("/wallet")}
      style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, paddingLeft: 8, paddingRight: 13, borderRadius: theme.radius.pill, backgroundColor: theme.wash, borderWidth: 1, borderColor: theme.line }}
    >
      <Coin />
      {demo ? <AnimatedNumber value={balance} variant="label" weight="display" /> : <T variant="label">—</T>}
    </Press>
  );
}
