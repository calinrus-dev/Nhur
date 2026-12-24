import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import { economyChange, economyRules, lxBalance, rewardEntry, type EconomyTransaction, type SocialState } from "@nhur/domain";
import { sampleSupportEntry } from "@/data/social/demo/wallet";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { AnimatedNumber, Badge, Button, Card, Empty, Halo, Icon, Notice, Reveal, Row, Screen, ScreenHeader, Section, T, toast, useTheme, type IconName } from "@/ui";
import { productName } from "./catalog";
import { Coin } from "./coin";
import { planInfo } from "./plans";

const PAGE = 30;
const topUps = [100, 550, 1200];
interface Movement { id: string; createdAt: string; label: string; delta: number; fee: number; icon: IconName }
const icons: Record<EconomyTransaction["type"], IconName> = { purchase: "store", reward: "sparkles", topup: "plus", unlock: "unlock", media: "image" };

const topUp = (amount: number) => (state: SocialState): SocialState => {
  const result = economyChange(state, { id: randomUUID(), type: "topup", units: amount * 100, deltaUnits: amount * 100, feeUnits: 0, label: "Recarga de demostración", createdAt: new Date().toISOString() });
  if (!result.ok) throw result.error;
  return result.value;
};
const sampleVisit = (entryId: string) => (state: SocialState): SocialState => {
  const result = rewardEntry(state, entryId, "view", "demo-visitor-one", new Date().toISOString());
  if (!result.ok) throw result.error;
  return result.value;
};

function useMovements(): Movement[] {
  const [ownerId, ledger, transactions, entries] = useSocialSelector((s) => [s.ownerId, s.supportLedger, s.economy?.transactions, s.entries] as const);
  const gifts = (ledger ?? [])
    .filter((t) => t.fromId === ownerId || t.toId === ownerId)
    .map((t): Movement => {
      const sent = t.fromId === ownerId;
      return { id: t.id, createdAt: t.createdAt, label: entries.find((e) => e.id === t.entryId)?.title ?? "Apoyo", delta: sent ? -t.amount : t.amount - (t.fee ?? 0), fee: t.fee ?? 0, icon: "gift" };
    });
  const own = (transactions ?? []).map((t): Movement => ({ id: t.id, createdAt: t.createdAt, label: (t.itemId && productName(t.itemId)) || t.label, delta: t.deltaUnits / 100, fee: t.feeUnits / 100, icon: icons[t.type] }));
  return [...gifts, ...own].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function dayLabel(iso: string) {
  const date = new Date(iso), day = date.toDateString(), yesterday = new Date();
  if (day === yesterday.toDateString()) return "Hoy";
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === yesterday.toDateString()) return "Ayer";
  return date.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
}

export function WalletScreen() {
  return (
    <Screen title="Cartera" header={<ScreenHeader title="Cartera" fallback="/profile" />}>
      <Wallet />
    </Screen>
  );
}

function Wallet() {
  const router = useRouter();
  const { demo } = useSocialStatus();
  const { update } = useSocialActions();
  const balance = useSocialSelector(lxBalance);
  const plan = useSocialSelector((s) => s.economy?.plan ?? "free");
  const ownEntry = useSocialSelector((s) => s.entries.find((e) => e.authorId === s.ownerId)?.id);
  const movements = useMovements();
  const [shown, setShown] = useState(PAGE);

  async function simulate(amount: number) {
    const result = await update(topUp(amount));
    if (result.ok) toast.success(`+${amount} LX de prueba. No se ha cobrado nada.`);
    else toast.error(result.error.message);
  }
  async function visit(entryId: string) {
    const result = await update(sampleVisit(entryId));
    if (!result.ok) return toast.error(result.error.message);
    if (lxBalance(result.value) === balance) toast.info("Esa visita ya estaba contada: cada visitante suma una vez.");
    else toast.success("Visita de prueba registrada.");
  }
  async function openSample() {
    const entry = sampleSupportEntry(new Date().toISOString());
    const result = await update((s) => (s.entries.some((e) => e.id === entry.id) ? s : { ...s, entries: [...s.entries, entry] }));
    if (result.ok) router.push({ pathname: "/entry", params: { id: entry.id } });
    else toast.error(result.error.message);
  }
  if (!demo)
    return <Empty icon="coins" title="Cartera no disponible" body="Los LX solo existen en la demostración por ahora." action={{ children: "Ver Glow", href: "/glow" }} />;

  const days = new Map<string, Movement[]>();
  for (const movement of movements.slice(0, shown)) {
    const day = dayLabel(movement.createdAt);
    days.set(day, [...(days.get(day) ?? []), movement]);
  }
  return (
    <>
      <Reveal>
        <Card glow={0.7} style={{ alignItems: "center", paddingVertical: 28, gap: 8 }}>
          <View style={{ marginBottom: 4 }}>
            <Halo size={220} />
            <Coin size={72} />
          </View>
          <T variant="caption" tone="muted">Saldo disponible</T>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
            <AnimatedNumber value={balance} variant="display" style={{ fontSize: 52, lineHeight: 60 }} />
            <T variant="heading" tone="muted" style={{ paddingBottom: 6 }}>LX</T>
          </View>
          <Badge style={{ alignSelf: "center" }} icon="sparkles">{`Plan ${planInfo[plan].name}`}</Badge>
          <T variant="caption" tone="faint" align="center">Sin valor monetario: no se retiran ni salen de este dispositivo.</T>
        </Card>
      </Reveal>
      <Section title="Recargar" subtitle="Recargas simuladas, sin cobro.">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {topUps.map((amount) => (
            <Button key={amount} variant="glass" icon="plus" style={{ flexGrow: 1 }} onPress={() => void simulate(amount)}>
              {`${amount.toLocaleString("es-ES")} LX`}
            </Button>
          ))}
        </View>
      </Section>
      <Section title="Cómo se ganan">
        <Card style={{ gap: 4 }}>
          <Row icon="feather" title="Publicar una Entrada" right={<T variant="label" tone="success">{`+${economyRules.publish} LX`}</T>} />
          <Row icon="eye" title="Cada persona que la visita" right={<T variant="label" tone="success">{`+${economyRules.view} LX`}</T>} />
          <Row icon="gift" title="Recibir un apoyo" subtitle={`Con un ${economyRules.feePercent} % de comisión, ya incluida en lo que se paga`} right={null} />
          <T variant="caption" tone="faint">Las mismas reglas con cualquier plan. Cada publicación y cada visitante cuentan una vez.</T>
          <Button full variant="ghost" icon="eye" onPress={() => void openSample()}>Abrir una Entrada de ejemplo</Button>
          <Button full variant="ghost" icon="users" disabled={!ownEntry} hint={ownEntry ? undefined : "Publica una Entrada primero"} onPress={() => ownEntry && void visit(ownEntry)}>
            Simular una visita a mi Entrada
          </Button>
          {!ownEntry && <Notice>Publica tu primera Entrada para simular visitas.</Notice>}
        </Card>
      </Section>
      <Section title="Movimientos">
        {!movements.length && <Empty icon="history" title="Sin movimientos" body="Las compras, apoyos y recompensas aparecerán aquí." action={{ children: "Ir a la Tienda", href: "/store" }} />}
        {[...days].map(([day, items]) => (
          <View key={day} style={{ gap: 6 }}>
            <T variant="label" tone="muted">{day}</T>
            <Card padded={false} style={{ padding: 4, gap: 0 }}>
              {items.map((movement) => (
                <MovementRow key={movement.id} movement={movement} />
              ))}
            </Card>
          </View>
        ))}
        {movements.length > shown && <Button variant="glass" full onPress={() => setShown(shown + PAGE)}>Ver más</Button>}
      </Section>
    </>
  );
}

function MovementRow({ movement }: { movement: Movement }) {
  const theme = useTheme(), gain = movement.delta > 0;
  const time = new Date(movement.createdAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  return (
    <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10 }}>
      <View style={{ width: 38, height: 38, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}>
        <Icon name={movement.icon} size={18} color={theme.accentInk} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="label" numberOfLines={2}>{movement.label}</T>
        <T variant="caption" tone="faint">{movement.fee > 0 ? `${time} · incluye ${movement.fee.toLocaleString("es-ES")} LX de comisión` : time}</T>
      </View>
      <T variant="subheading" tone={gain ? "success" : "ink"}>{`${gain ? "+" : ""}${movement.delta.toLocaleString("es-ES")}`}</T>
    </View>
  );
}
