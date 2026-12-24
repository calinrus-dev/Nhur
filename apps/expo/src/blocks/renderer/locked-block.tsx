import { useState, type PropsWithChildren } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { blockUnlocked, canTrade, unlockBlock } from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Badge, Button, Icon, T, toast, useTheme } from "@/ui";

export function LockedBlock({ entryId, blockId, title, price, children }: PropsWithChildren<{ entryId?: string; blockId: string; title: string; price: number }>) {
  const theme = useTheme(), { demo } = useSocialStatus(), { update } = useSocialActions();
  const open = useSocialSelector((s) => !entryId || blockUnlocked(s, entryId, blockId));
  const trades = useSocialSelector(canTrade);
  const [busy, setBusy] = useState(false);
  async function unlock() {
    if (!entryId) return;
    setBusy(true);
    const result = await update((s) => {
      const next = unlockBlock(s, entryId, blockId, randomUUID(), new Date().toISOString());
      if (!next.ok) throw next.error;
      return next.value;
    });
    setBusy(false);
    if (result.ok) toast.success("Contenido desbloqueado.");
    else toast.error(result.error.message);
  }
  return (
    <View style={{ gap: 14, padding: 16, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.washStrong, backgroundColor: theme.wash }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Icon name={open ? "unlock" : "lock"} size={19} color={theme.accentInk} />
        <T variant="subheading" style={{ flex: 1 }}>{title || "Contenido extra"}</T>
        <Badge icon="coins">{price} LX</Badge>
      </View>
      {open ? children : (
        <>
          <T variant="callout" tone="muted">{trades ? "Desbloquéalo para verlo aquí mismo, dentro de la Entrada." : "Las compras son para personas adultas."}</T>
          {trades && <Button size="sm" icon="unlock" loading={busy} disabled={!demo} onPress={() => void unlock()}>Desbloquear</Button>}
        </>
      )}
    </View>
  );
}
