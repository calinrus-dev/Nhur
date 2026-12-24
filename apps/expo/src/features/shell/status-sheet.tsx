import { useState } from "react";
import { View } from "react-native";
import { create } from "zustand";
import { identityLimits } from "@nhur/domain";
import { defaultPrivacy } from "@/features/social/privacy-controls";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { useText } from "@/i18n";
import { Button, Field, Press, Segmented, Sheet, T, toast, useTheme } from "@/ui";

const useStatus = create<{ open: boolean }>(() => ({ open: false }));
export const openStatus = () => useStatus.setState({ open: true });
const close = () => useStatus.setState({ open: false });

export function StatusSheetHost() {
  const { open } = useStatus(), { status } = useText().shell;
  return <Sheet open={open} onClose={close} title={status.title} subtitle={status.subtitle}><StatusForm /></Sheet>;
}
function StatusForm() {
  const theme = useTheme(), { mutate, update } = useSocialActions(), { status: t, presence: names } = useText().shell;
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
        label={t.presence}
        value={presence}
        onChange={(status) => void update((s) => ({ ...s, privacy: { ...(s.privacy ?? defaultPrivacy), status } }))}
        options={(["online", "away", "invisible"] as const).map((value) => ({ value, label: names[value] }))}
      />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Field accessibilityLabel={t.emoji} placeholder="🙂" value={emoji} onChangeText={setEmoji} maxLength={identityLimits.statusEmoji} style={{ width: 74 }} />
        <Field accessibilityLabel={t.doing} placeholder={t.placeholder} value={text} onChangeText={setText} maxLength={identityLimits.status} style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {t.ideas.map(([symbol, words]) => (
          <Press key={words} haptic="select" onPress={() => { setEmoji(symbol); setText(words); }} style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 13, borderRadius: theme.radius.pill, backgroundColor: theme.fill }}>
            <T variant="caption" weight="medium">{`${symbol} ${words}`}</T>
          </Press>
        ))}
      </View>
      <Button full loading={busy} disabled={!emoji.trim() && !text.trim()} onPress={() => void save({ emoji: emoji.trim(), text: text.trim() })}>{t.save}</Button>
      {!!card?.status && <Button full variant="ghost" disabled={busy} onPress={() => void save(null)}>{t.clear}</Button>}
    </>
  );
}
