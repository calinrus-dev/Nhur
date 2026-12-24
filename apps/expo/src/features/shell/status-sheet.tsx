import { useState } from "react";
import { View } from "react-native";
import { create } from "zustand";
import { identityLimits, type PrivacyPreferences } from "@nhur/domain";
import { defaultPrivacy } from "@/features/social/privacy-controls";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { Button, Field, Press, Segmented, Sheet, T, toast, useTheme } from "@/ui";

const useStatus = create<{ open: boolean }>(() => ({ open: false }));
export const openStatus = () => useStatus.setState({ open: true });
const close = () => useStatus.setState({ open: false });

export const presenceNames: Record<PrivacyPreferences["status"], string> = { online: "Conectado", away: "Ausente", invisible: "Invisible" };
const ideas: [string, string][] = [["🌙", "Dibujando"], ["✍️", "Escribiendo"], ["🎲", "En partida"], ["🎧", "Con música"], ["📚", "Estudiando"], ["☕", "Ahora vuelvo"], ["💬", "Con ganas de hablar"], ["😴", "Descansando"]];

export function StatusSheetHost() {
  const { open } = useStatus();
  return <Sheet open={open} onClose={close} title="Tu estado" subtitle="Lo ve quien entra en tu perfil"><StatusForm /></Sheet>;
}
function StatusForm() {
  const theme = useTheme(), { mutate, update } = useSocialActions();
  const card = useSocialSelector((s) => s.profile.card), presence = useSocialSelector((s) => s.privacy?.status ?? "online");
  const [emoji, setEmoji] = useState(card?.status?.emoji ?? ""), [text, setText] = useState(card?.status?.text ?? "");
  const [busy, setBusy] = useState(false);
  async function save(status: { emoji: string; text: string } | null) {
    setBusy(true);
    const result = await mutate({ type: "profile_card", card: { ...card, status } });
    setBusy(false);
    if (result.ok) close();
    else toast.error(result.error.message);
  }
  return (
    <>
      <Segmented
        label="Presencia"
        value={presence}
        onChange={(status) => void update((s) => ({ ...s, privacy: { ...(s.privacy ?? defaultPrivacy), status } }))}
        options={(["online", "away", "invisible"] as const).map((value) => ({ value, label: presenceNames[value] }))}
      />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Field accessibilityLabel="Emoji" placeholder="🙂" value={emoji} onChangeText={setEmoji} maxLength={identityLimits.statusEmoji} style={{ width: 74 }} />
        <Field accessibilityLabel="Qué estás haciendo" placeholder="¿En qué andas?" value={text} onChangeText={setText} maxLength={identityLimits.status} style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {ideas.map(([symbol, words]) => (
          <Press key={words} haptic="select" onPress={() => { setEmoji(symbol); setText(words); }} style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 13, borderRadius: theme.radius.pill, backgroundColor: theme.fill }}>
            <T variant="caption" weight="medium">{`${symbol} ${words}`}</T>
          </Press>
        ))}
      </View>
      <Button full loading={busy} disabled={!emoji.trim() && !text.trim()} onPress={() => void save({ emoji: emoji.trim(), text: text.trim() })}>Guardar</Button>
      {!!card?.status && <Button full variant="ghost" disabled={busy} onPress={() => void save(null)}>Quitar mi estado</Button>}
    </>
  );
}
