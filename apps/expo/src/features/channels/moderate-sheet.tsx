import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import type { ModerationAction } from "@nhur/domain";
import { MeasureSheet, type ModerationContext } from "@/features/governance/measure-sheet";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { Button, Chip, Field, Notice, Sheet, T, toast } from "@/ui";

export const measureLabels: Record<ModerationAction["kind"], { verb: string; done: string; effect: string }> = {
  mute: { verb: "Silenciar", done: "Silenciado", effect: "Podrá leer, pero no escribir ni publicar." },
  kick: { verb: "Expulsar", done: "Expulsado", effect: "Sale del Entorno y pierde sus roles. Puede volver a entrar." },
  ban: { verb: "Vetar", done: "Vetado", effect: "Sale del Entorno y no puede volver mientras dure." },
  hide_profile: { verb: "Ocultar perfil de", done: "Perfil oculto", effect: "Su perfil deja de mostrarse en este Entorno." },
};
const durations = [
  { label: "1 hora", hours: 1 },
  { label: "1 día", hours: 24 },
  { label: "7 días", hours: 168 },
  { label: "30 días", hours: 720 },
  { label: "Sin fin", hours: 0 },
];

export interface Measure {
  kind: ModerationAction["kind"];
  userId: string;
  name: string;
}

interface ModerateSheetProps { spaceId: string; measure: Measure | null; onClose: () => void; onDone?: () => void }
/** Reason and length of a measure against one person. */
export function ModerateSheet(props: ModerateSheetProps) {
  const { spaceId, measure, onClose, onDone } = props;
  const ready = useAreaReady("governance");
  const [context, setContext] = useState<ModerationContext | null>(null);
  // Callers clear the measure when they close it, so the last one stays while the sheet leaves.
  const kind = measure?.kind === "hide_profile" ? undefined : measure?.kind;
  if (measure && (context?.userId !== measure.userId || context.kind !== kind)) setContext({ spaceId, userId: measure.userId, kind });
  if (ready) return context && <MeasureSheet context={context} open={!!measure} onClose={onClose} onDone={onDone} />;
  return <PlainModerateSheet {...props} />;
}
function PlainModerateSheet({ spaceId, measure, onClose, onDone }: ModerateSheetProps) {
  return (
    <Sheet open={!!measure} onClose={onClose} title={measure ? `${measureLabels[measure.kind].verb} ${measure.name}` : undefined}>
      {measure && <MeasureForm key={`${measure.kind}:${measure.userId}`} spaceId={spaceId} measure={measure} onClose={onClose} onDone={onDone} />}
    </Sheet>
  );
}

function MeasureForm({ spaceId, measure, onClose, onDone }: { spaceId: string; measure: Measure; onClose: () => void; onDone?: () => void }) {
  const { mutate } = useSocialActions();
  const ownerId = useSocialSelector((s) => s.ownerId);
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState(24);
  const [error, setError] = useState("");
  const label = measureLabels[measure.kind];

  async function apply() {
    const now = Date.now();
    const result = await mutate({
      type: "member_moderate",
      action: {
        id: randomUUID(),
        spaceId,
        targetId: measure.userId,
        actorId: ownerId,
        kind: measure.kind,
        reason: reason.trim(),
        createdAt: new Date(now).toISOString(),
        expiresAt: measure.kind === "kick" || !hours ? null : new Date(now + hours * 3_600_000).toISOString(),
      },
    });
    if (!result.ok) return setError(result.error.message);
    toast.success(`${label.done}: ${measure.name}`);
    onClose();
    onDone?.();
  }

  return (
    <>
      <T variant="callout" tone="muted">{label.effect}</T>
      <Field label="Motivo" hint="La persona podrá leerlo." value={reason} onChangeText={(text) => { setReason(text); setError(""); }} maxLength={500} multiline counter />
      {measure.kind !== "kick" && (
        <View style={{ gap: 8 }}>
          <T variant="label" tone="muted">Duración</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {durations.map((duration) => (
              <Chip key={duration.hours} selected={hours === duration.hours} onPress={() => setHours(duration.hours)}>{duration.label}</Chip>
            ))}
          </View>
        </View>
      )}
      {!!error && <Notice tone="danger">{error}</Notice>}
      <Button full variant="danger" disabled={!reason.trim()} onPress={() => void apply()}>{`${label.verb} ${measure.name}`}</Button>
    </>
  );
}
