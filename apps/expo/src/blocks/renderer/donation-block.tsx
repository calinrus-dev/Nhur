import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { canTrade, lxBalance, supportEntry } from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, Icon, Progress, T, toast, useTheme } from "@/ui";

export function DonationBlock({ title, goal, entryId }: { title: string; goal: number; entryId?: string }) {
  const theme = useTheme(), { demo } = useSocialStatus(), { update } = useSocialActions();
  const { total, own, known, balance, trades } = useSocialSelector((s) => {
    const entry = s.entries.find((item) => item.id === entryId);
    return {
      total: (s.supportLedger ?? []).filter((item) => item.entryId === entryId).reduce((sum, item) => sum + item.amount, 0),
      own: entry?.authorId === s.ownerId,
      known: !!entry,
      balance: lxBalance(s),
      trades: canTrade(s),
    };
  });
  const [busy, setBusy] = useState(false);
  async function send(amount: number) {
    if (!entryId) return;
    const id = randomUUID(), now = new Date().toISOString();
    setBusy(true);
    const result = await update((s) => {
      const next = supportEntry(s, entryId, amount, id, now);
      if (!next.ok) throw next.error;
      return next.value;
    });
    setBusy(false);
    if (result.ok) toast.success(`Has aportado ${amount} LX de prueba.`);
    else toast.error(result.error.message);
  }
  return (
    <View style={{ gap: 14, padding: 16, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Icon name="gift" size={20} color={theme.accentInk} />
        <T variant="subheading" style={{ flex: 1 }}>{title || "Apoya este proyecto"}</T>
      </View>
      <View style={{ gap: 7 }}>
        <Progress ratio={total / goal} label="Apoyo recibido" />
        <T variant="caption" tone="muted">{total.toLocaleString("es-ES")} de {goal.toLocaleString("es-ES")} LX</T>
      </View>
      {demo && trades && known && !own && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {[5, 10, 25].map((amount) => (
            <Button key={amount} size="sm" variant="glass" icon="coins" disabled={busy || balance < amount} onPress={() => void send(amount)}>{`${amount} LX`}</Button>
          ))}
        </View>
      )}
      <T variant="caption" tone="faint">
        {own
          ? "Este es tu bloque de apoyo."
          : !trades
            ? "Los apoyos son para personas adultas."
            : demo
              ? `Saldo de prueba: ${balance} LX, sin valor económico.`
              : "Los apoyos todavía no están disponibles."}
      </T>
    </View>
  );
}
