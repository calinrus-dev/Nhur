import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { randomUUID } from "expo-crypto";
import { relativeTime, type OutboxItem } from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, Empty, Notice, Row, toast } from "@/ui";

const operations: Partial<Record<OutboxItem["payload"]["type"], string>> = {
  create_space: "Crear un Entorno",
  create_channel: "Crear un Canal",
  join: "Entrar en un Entorno",
  entry: "Publicar una Entrada",
  entry_edit: "Editar una Entrada",
  message: "Enviar un mensaje",
  direct_message: "Enviar un directo",
  profile: "Actualizar tu perfil",
  profile_card: "Actualizar tu perfil",
  report: "Enviar una denuncia",
  comment_save: "Comentar",
  check_in: "Fichar en un Entorno",
  mask_save: "Guardar una Máscara",
  space_update: "Cambiar un Entorno",
  channel_update: "Cambiar un Canal",
  wiki_page_save: "Guardar una página de la wiki",
};
/** Changes waiting to reach the server. */
export function Outbox({ onLeave }: { onLeave?: () => void }) {
  const router = useRouter(), { demo, online } = useSocialStatus(), { update, sync } = useSocialActions();
  const queue = useSocialSelector((s) => s.outbox), synced = useSocialSelector((s) => s.lastSyncedAt);
  const [busy, setBusy] = useState(false);
  async function retry() {
    setBusy(true);
    const result = await update((s) => ({ ...s, outbox: s.outbox.map((item) => ({ ...item, attempts: 0, nextAttemptAt: 0, status: "pending" as const, error: null })) }));
    if (result.ok) await sync();
    else toast.error(result.error.message);
    setBusy(false);
  }
  async function recover(item: OutboxItem) {
    if (item.payload.type !== "entry") return;
    const { spaceId, channelId, title, body, art } = item.payload.entry, id = randomUUID();
    const result = await update((s) => ({ ...s, drafts: [...s.drafts, { id, spaceId, channelId, title, body, art, updatedAt: new Date().toISOString() }] }));
    if (!result.ok) return toast.error(result.error.message);
    onLeave?.();
    router.push({ pathname: "/compose", params: { draft: id } });
  }
  if (!queue.length)
    return <Empty icon="checkAll" title="Nada pendiente" body={demo ? "En la demostración no se envía nada fuera de este dispositivo." : synced ? `Todo enviado. Última actualización ${relativeTime(synced).toLowerCase()}.` : "Todo lo que hagas saldrá en cuanto haya conexión."} />;
  return (
    <View style={{ gap: 12 }}>
      {queue.map((item) => (
        <View key={item.id} style={{ gap: 8 }}>
          <Row icon={item.status === "failed" ? "alert" : "clock"} danger={item.status === "failed"} title={operations[item.payload.type] ?? "Guardar un cambio"} subtitle={item.status === "failed" ? "Necesita que lo revises" : item.attempts ? `${item.attempts} intentos` : online ? "En cola" : "Saldrá cuando vuelva la conexión"} />
          {!!item.error && <Notice tone="danger">{item.error}</Notice>}
          {item.status === "failed" && item.payload.type === "entry" && <Button size="sm" variant="glass" icon="feather" onPress={() => void recover(item)}>Pasarla a borradores</Button>}
        </View>
      ))}
      <Button full variant="glass" icon="refresh" loading={busy} onPress={() => void retry()}>Reintentar ahora</Button>
    </View>
  );
}
