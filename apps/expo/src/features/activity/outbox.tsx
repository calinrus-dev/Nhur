import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import type { OutboxItem } from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { useFormat, useText } from "@/i18n";
import { Button, Empty, Notice, Row, toast } from "@/ui";

/** Changes waiting to reach the server. */
export function Outbox({ onLeave }: { onLeave?: () => void }) {
  const router = useRouter(), { demo, online } = useSocialStatus(), { update, sync } = useSocialActions();
  const queue = useSocialSelector((s) => s.outbox), synced = useSocialSelector((s) => s.lastSyncedAt);
  const [busy, setBusy] = useState(false), { outbox: t } = useText().account, { ago } = useFormat();
  const names: Partial<Record<OutboxItem["payload"]["type"], string>> = t.operations;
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
    return <Empty icon="checkAll" title={t.empty} body={demo ? t.emptyDemo : synced ? t.emptySynced(ago(synced).toLowerCase()) : t.emptyOffline} />;
  return (
    <View style={{ gap: 12 }}>
      {queue.map((item) => (
        <View key={item.id} style={{ gap: 8 }}>
          <Row icon={item.status === "failed" ? "alert" : "clock"} danger={item.status === "failed"} title={names[item.payload.type] ?? t.other} subtitle={item.status === "failed" ? t.failed : item.attempts ? t.attempts(item.attempts) : online ? t.queued : t.offline} />
          {!!item.error && <Notice tone="danger">{item.error}</Notice>}
          {item.status === "failed" && item.payload.type === "entry" && <Button size="sm" variant="glass" icon="feather" onPress={() => void recover(item)}>{t.toDrafts}</Button>}
        </View>
      ))}
      <Button full variant="glass" icon="refresh" loading={busy} onPress={() => void retry()}>{t.retry}</Button>
    </View>
  );
}
