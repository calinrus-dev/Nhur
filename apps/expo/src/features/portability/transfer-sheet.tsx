import { View } from "react-native";
import type { Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { transferDone, type TransferPlan } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";
import { Button, Card, confirm, Notice, Progress, routes, Sheet, T } from "@/ui";
import { Lines } from "./parts";
import { hideTransfer, useTransfer, useTransferRunner } from "./run-transfer";

const placeOf = ({ goTo }: TransferPlan): { label: string; href: Href } => {
  switch (goTo?.kind) {
    case "space": return { label: "Entrar en el Entorno", href: routes.space(goTo.id) };
    case "channel": return { label: "Abrir el Canal", href: routes.chat(goTo.id) };
    case "mask": return { label: "Ver la Máscara", href: routes.mask(goTo.id) };
    case "wiki": return { label: "Abrir la wiki", href: routes.wiki(goTo.id) };
    default: return { label: "Ver los borradores", href: "/library" };
  }
};
const leave = async (drop: () => Promise<void>) => {
  if (await confirm({ title: "¿Dejar lo que falta?", body: "Lo que ya está hecho se queda como está.", action: "Dejarlo", danger: true })) await drop();
};

/** Progress of an import or a move, over any screen. */
export function TransferHost() {
  const router = useRouter(), { phase, plan, done, error } = useTransfer(), { run, skip, drop } = useTransferRunner();
  const step = plan?.steps.at(done), total = plan?.steps.length ?? 1;
  // Without the place there is nowhere to put the rest.
  const essential = !!step && "mutation" in step && ["create_space", "create_channel"].includes(step.mutation.type);
  return (
    <Sheet open={phase !== "idle"} onClose={() => phase !== "running" && hideTransfer()} title={plan?.title}>
      {plan && phase === "running" && (
        <View style={{ gap: 12, paddingVertical: 8 }}>
          <T variant="callout" tone="muted" numberOfLines={1}>{step?.label ?? "Terminando"}</T>
          <Progress ratio={done / total} label="Pasos hechos" />
          <T variant="caption" tone="muted">{`${Math.min(done + 1, total)} de ${total}`}</T>
        </View>
      )}
      {plan && phase === "failed" && (
        <>
          <Notice tone="danger">{step ? `${step.label}: ${error}` : error}</Notice>
          <T variant="callout" tone="muted">{`Van ${done} de ${total} pasos. Lo hecho se conserva y puedes seguir cuando quieras.`}</T>
          <Button full icon="refresh" onPress={() => void run()}>Volver a intentarlo</Button>
          {!essential && <Button full variant="glass" onPress={() => void skip()}>Saltar este paso</Button>}
          <Button full variant="ghost" onPress={() => void leave(drop)}>Dejar lo que falta</Button>
        </>
      )}
      {plan && phase === "done" && (
        <>
          <Notice tone="success">Hecho.</Notice>
          <Lines title="Se ha quedado fuera" icon="minus" items={plan.stays} />
          <Button full onPress={() => { hideTransfer(); router.push(placeOf(plan).href); }}>{placeOf(plan).label}</Button>
        </>
      )}
    </Sheet>
  );
}

/** Reminder of something that was cut half way. */
export function PendingTransfer() {
  const plan = useSocialSelector((s) => s.transfers?.[0] ?? null), done = useSocialSelector(transferDone), running = useTransfer((view) => view.phase !== "idle");
  const { run, drop } = useTransferRunner();
  if (!plan || running) return null;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <T variant="subheading">{plan.title}</T>
        <T variant="callout" tone="muted">{`Se quedó a medias: ${done} de ${plan.steps.length} pasos.`}</T>
      </View>
      <Progress ratio={done / plan.steps.length} label="Pasos hechos" />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button style={{ flex: 1 }} icon="play" onPress={() => void run()}>Seguir</Button>
        <Button variant="ghost" onPress={() => void leave(drop)}>Dejarlo</Button>
      </View>
    </Card>
  );
}
