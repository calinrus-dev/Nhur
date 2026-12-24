import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { create } from "zustand";
import { channelPeople, moveRights, moveTargets, planChannelMove, type ChannelMove, type SocialState } from "@nhur/domain";
import { useChannel } from "@/data/social/selectors";
import { useAreaReady } from "@/features/social/areas";
import { useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { Button, Field, Icon, Notice, Row, Segmented, Sheet, SpaceIcon, T, ThemeScope, useTheme } from "@/ui";
import { openExport } from "./export-sheet";
import { Lines, many, Toggle } from "./parts";
import { useTransferRunner } from "./run-transfer";

type Kind = ChannelMove["kind"];
/** Identifiers for a plan that is only going to be read. */
const previewIds = () => {
  let next = 0;
  return () => `00000000-0000-4000-8000-${String(next++).padStart(12, "0")}`;
};
const useMove = create<{ channelId: string | null; open: boolean; /** Each time starts from the beginning. */ turn: number }>(() => ({ channelId: null, open: false, turn: 0 }));
/** Turns a Channel into a Space, or takes it or a copy to another one. */
export const openMoveChannel = (channelId: string) => useMove.setState(({ turn }) => ({ channelId, open: true, turn: turn + 1 }));
const close = () => useMove.setState({ open: false });

/** Whether there is something to offer for this Channel, to hide the way in when there is not. */
export function useCanMoveChannel(channelId: string) {
  const ready = useAreaReady("portability");
  return useSocialSelector((s) => {
    const rights = moveRights(s, channelId), channel = s.channels.find((item) => item.id === channelId);
    return (ready && rights.move) || (rights.copy && !!channel && moveTargets(s, channel).length > 0);
  });
}
export function MoveChannelHost() {
  const { channelId, open, turn } = useMove(), spaceId = useChannel(channelId)?.spaceId;
  return channelId && <ThemeScope spaceId={spaceId}><MoveForm key={turn} channelId={channelId} open={open} /></ThemeScope>;
}

const names: Record<Kind, { label: string; detail: string; action: string }> = {
  convert: { label: "Hacerlo Entorno", detail: "Deja de ser una habitación y pasa a ser su propia casa, contigo al frente.", action: "Crear el Entorno" },
  move: { label: "Mudarlo", detail: "Se va a otro Entorno que llevas y aquí queda archivado.", action: "Mudar el Canal" },
  copy: { label: "Copiarlo", detail: "Otro igual, vacío, en un Entorno que llevas. Este se queda como está.", action: "Copiar el Canal" },
};
function MoveForm({ channelId, open }: { channelId: string; open: boolean }) {
  const theme = useTheme(), store = useSocialStore(), ready = useAreaReady("portability"), { start, rehome } = useTransferRunner();
  const [state] = useState<SocialState>(() => store.getState());
  const channel = state.channels.find((item) => item.id === channelId), rights = moveRights(state, channelId);
  const targets = channel ? moveTargets(state, channel) : [], people = channel ? channelPeople(state, channel).length : 0;
  const kinds: Kind[] = [...(ready && rights.move ? ["convert" as const] : []), ...(ready && rights.move && targets.length ? ["move" as const] : []), ...(rights.copy && targets.length ? ["copy" as const] : [])];
  const [kind, setKind] = useState<Kind | undefined>(kinds[0]);
  const [name, setName] = useState(channel?.name ?? ""), [visibility, setVisibility] = useState<"public" | "private">("private");
  const [toSpaceId, setTarget] = useState(targets[0]?.id ?? ""), [invite, setInvite] = useState(true);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const sheet = { open, onClose: close, title: "Mudar o copiar el Canal" };
  if (!channel || !kind) return <Sheet {...sheet}><Notice tone="warning">No hay ningún sitio al que puedas llevar este Canal.</Notice></Sheet>;
  const move: ChannelMove = kind === "convert" ? { kind, name: name.trim(), visibility, invite } : { kind, toSpaceId, invite };
  const preview = planChannelMove(state, channelId, move, previewIds(), "2026-01-01T00:00:00.000Z");
  const go = async () => {
    setBusy(true);
    setError("");
    const plan = planChannelMove(store.getState(), channelId, move, randomUUID, new Date().toISOString());
    const started = plan.ok ? await start(await rehome(plan.value)) : plan;
    setBusy(false);
    if (started.ok) close();
    else setError(started.error.message);
  };
  return (
    <Sheet
      {...sheet}
      subtitle={channel.name}
      footer={<Button full loading={busy} disabled={!preview.ok} onPress={() => void go()}>{names[kind].action}</Button>}
    >
      {kinds.length > 1 && <Segmented label="Qué hacer con el Canal" options={kinds.map((value) => ({ value, label: names[value].label }))} value={kind} onChange={setKind} />}
      <T variant="callout" tone="muted">{names[kind].detail}</T>
      {kind === "convert" ? (
        <>
          <Field label="Nombre del Entorno" value={name} maxLength={60} onChangeText={setName} />
          <Segmented label="Quién puede entrar" options={[{ value: "private", label: "Con invitación", icon: "lock" }, { value: "public", label: "Cualquiera", icon: "global" }]} value={visibility} onChange={setVisibility} />
        </>
      ) : (
        <View accessibilityRole="radiogroup" accessibilityLabel="A qué Entorno" style={{ marginHorizontal: -8 }}>
          {targets.map((space) => (
            <Row key={space.id} left={<SpaceIcon space={space} size={38} />} title={space.name} selected={space.id === toSpaceId} right={space.id === toSpaceId ? <Icon name="check" size={18} color={theme.accentInk} /> : null} onPress={() => setTarget(space.id)} />
          ))}
        </View>
      )}
      {kind !== "copy" && people > 0 && <View style={{ marginHorizontal: -8 }}><Toggle icon="userPlus" title={`Invitar a ${many(people, "persona", "personas")}`} detail="Quien ya participa en el Canal" value={invite} onChange={setInvite} /></View>}
      {preview.ok && <Lines title="Viaja" icon="check" items={preview.value.travels} />}
      {preview.ok && <Lines title="Se queda aquí" icon="minus" items={preview.value.stays} />}
      {kind !== "copy" && <Button full variant="glass" icon="download" onPress={() => { close(); openExport({ kind: "channel", id: channelId }); }}>Guardar antes los mensajes</Button>}
      {(!!error || !preview.ok) && <Notice tone="danger">{error || (preview.ok ? "" : preview.error.message)}</Notice>}
    </Sheet>
  );
}
