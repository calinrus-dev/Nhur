import { useState } from "react";
import { View } from "react-native";
import { identityLimits as max, type PictureRef } from "@nhur/domain";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { pickPicture, pictureProblem } from "@/data/media/pick-picture";
import { useSocialSelector } from "@/features/social/social-context";
import { Button, Chip, Field, Picture, Press, Sheet, T, toast, useTheme } from "@/ui";
import { DressedAvatar } from "./look";
import { useIdentity } from "./use-identity";

export type QuickField = "cover" | "photo" | "name" | "bio" | "status";
export const moods = ["✨", "🌙", "🎨", "📚", "🎧", "⚔️", "☕", "🌱"];
const art = ["world", "valley", "dragon", "planet", "role", "pixel"] as const;
const titles: Record<QuickField, string> = { cover: "Tu portada", photo: "Tu retrato", name: "Tu nombre", bio: "Tu biografía", status: "Tu estado" };

/** Changes one thing of the own profile where it is seen. */
export function QuickEdit({ field, onClose, spaceId }: { field: QuickField | null; onClose: () => void; spaceId: string | null }) {
  const title = field ? titles[field] : undefined;
  return (
    <Sheet open={!!field} onClose={onClose} title={title} subtitle={spaceId && field !== "status" ? "Solo cambia en este Entorno." : undefined}>
      {field === "cover" || field === "photo" ? (
        <PictureForm key={field} field={field} spaceId={spaceId} onDone={onClose} />
      ) : field === "status" ? (
        <StatusForm onDone={onClose} />
      ) : field && (
        <TextForm key={field} field={field} spaceId={spaceId} onDone={onClose} />
      )}
    </Sheet>
  );
}

function PictureForm({ field, spaceId, onDone }: { field: "cover" | "photo"; spaceId: string | null; onDone: () => void }) {
  const theme = useTheme(), ownerId = useOwnerId(), { save } = useIdentity();
  const member = useMember(ownerId, spaceId);
  const [busy, setBusy] = useState(false);
  const current = field === "cover" ? member.cover : member.avatar;
  const apply = async (picture: PictureRef | null) => {
    setBusy(true);
    const saved = await save(spaceId, { [field]: picture });
    setBusy(false);
    if (saved) onDone();
  };
  const choose = async () => {
    try {
      const picture = await pickPicture(ownerId, field === "cover" ? [16, 9] : [1, 1], spaceId ? { spaceId } : undefined);
      if (picture) await apply(picture);
    } catch (reason) {
      toast.error(pictureProblem(reason));
    }
  };
  return (
    <>
      {field === "cover"
        ? <Picture source={current} style={{ height: 130, borderRadius: theme.radius.md }} />
        : <View style={{ alignItems: "center", paddingVertical: 16 }}><DressedAvatar member={member} size={104} halo /></View>}
      <Button full icon="image" loading={busy} onPress={() => void choose()}>Elegir una imagen</Button>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {art.map((name, index) => (
          <Press key={name} label={`Usar la ilustración ${index + 1}`} selected={current === `asset:${name}`} haptic="select" disabled={busy} onPress={() => void apply(`asset:${name}`)} style={{ flexGrow: 1, flexBasis: "30%", height: 68, padding: 2, borderRadius: theme.radius.md, borderWidth: 2, borderColor: current === `asset:${name}` ? theme.accent : "transparent" }}>
            <Picture source={`asset:${name}`} style={{ flex: 1, borderRadius: theme.radius.sm }} />
          </Press>
        ))}
      </View>
      {!!current && <Button full variant="ghost" disabled={busy} onPress={() => void apply(null)}>{spaceId ? "Usar la de Global" : "Quitar"}</Button>}
    </>
  );
}

function TextForm({ field, spaceId, onDone }: { field: "name" | "bio"; spaceId: string | null; onDone: () => void }) {
  const { save } = useIdentity();
  const global = useSocialSelector((s) => s.profile[field]);
  const stored = useSocialSelector((s) => (spaceId ? (s.spaceProfiles?.find((row) => row.userId === s.ownerId && row.spaceId === spaceId)?.[field] ?? "") : s.profile[field]));
  const [text, setText] = useState(stored), [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const saved = await save(spaceId, { [field]: text.trim() });
    setBusy(false);
    if (saved) onDone();
  };
  const naming = field === "name", missing = naming && !spaceId && !text.trim();
  return (
    <>
      <Field
        autoFocus
        accessibilityLabel={titles[field]}
        value={text}
        onChangeText={setText}
        multiline={!naming}
        counter
        maxLength={naming ? max.name : spaceId ? max.bio : 240}
        placeholder={naming ? (spaceId ? `${global} (el de Global)` : "Cómo te llamamos") : "Qué te gusta, qué haces, qué buscas"}
        onSubmitEditing={naming && !missing ? () => void submit() : undefined}
      />
      <Button full icon="check" loading={busy} disabled={missing} onPress={() => void submit()}>Guardar</Button>
    </>
  );
}

function StatusForm({ onDone }: { onDone: () => void }) {
  const { saveCard } = useIdentity();
  const status = useSocialSelector((s) => s.profile.card?.status);
  const [emoji, setEmoji] = useState(status?.emoji ?? ""), [text, setText] = useState(status?.text ?? ""), [busy, setBusy] = useState(false);
  const submit = async (next: { emoji: string; text: string } | null) => {
    setBusy(true);
    const saved = await saveCard({ status: next });
    setBusy(false);
    if (saved) onDone();
  };
  return (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {moods.map((mood) => <Chip key={mood} selected={emoji === mood} onPress={() => setEmoji(emoji === mood ? "" : mood)}>{mood}</Chip>)}
      </View>
      <Field autoFocus accessibilityLabel="Texto del estado" value={text} onChangeText={setText} maxLength={max.status} counter placeholder="¿En qué andas?" />
      <Button full icon="check" loading={busy} disabled={!text.trim() && !emoji} onPress={() => void submit({ emoji, text: text.trim() })}>Guardar</Button>
      {!!status && <Button full variant="ghost" disabled={busy} onPress={() => void submit(null)}>Quitar estado</Button>}
      <T variant="caption" tone="faint">Se ve en tu perfil y en tu tarjeta, en todos los Entornos.</T>
    </>
  );
}
