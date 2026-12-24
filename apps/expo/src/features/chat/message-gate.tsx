import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { messageUnlocked, revealMessage, unlockMessage, type SocialMessage } from "@nhur/domain";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { remainingTime, useNow } from "@/hooks/use-now";
import { Button, confirm, Icon, T, toast } from "@/ui";
import { useChat } from "./chat-context";

/** Decides whether the content is shown, sold, opened a limited number of times or already gone. */
export function MessageGate({ message, soft, children }: { message: SocialMessage; soft: string; children: ReactNode }) {
  const { ownerId } = useChat(), { update } = useSocialActions();
  const until = message.expiresAt ? Date.parse(message.expiresAt) : undefined;
  const now = useNow(!!until, until);
  const unlocked = useSocialSelector((s) => messageUnlocked(s, message));
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const mine = message.authorId === ownerId;
  const used = message.revealedBy?.find((view) => view.userId === ownerId)?.count ?? 0;
  const run = async (change: typeof revealMessage, done?: () => void) => {
    setBusy(true);
    const result = await update((s) => {
      const next = change(s, message.id, new Date().toISOString());
      if (!next.ok) throw next.error;
      return next.value;
    });
    setBusy(false);
    if (result.ok) done?.();
    else toast.error(result.error.message);
  };
  const note = (icon: "clock" | "eye" | "eyeOff" | "gem", text: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
      <Icon name={icon} size={14} color={soft} />
      <T variant="caption" color={soft} style={{ flexShrink: 1 }}>{text}</T>
    </View>
  );
  if (until && until <= now) return note("clock", "Este mensaje se ha borrado solo");
  if (!unlocked)
    return (
      <View style={{ gap: 10, minWidth: 200 }}>
        {note("gem", "Contenido de pago")}
        <Button
          size="sm"
          icon="unlock"
          loading={busy}
          onPress={async () => {
            if (await confirm({ title: "Desbloquear mensaje", body: `Vas a usar ${message.unlockPrice} LX de tu saldo de demostración.`, action: `Desbloquear por ${message.unlockPrice} LX` }))
              void run((s, id, at) => unlockMessage(s, id, randomUUID(), at));
          }}
        >
          {`Abrir por ${message.unlockPrice} LX`}
        </Button>
      </View>
    );
  if (!mine && message.maxViews && !open)
    return used >= message.maxViews ? note("eyeOff", "Ya lo has visto") : (
      <View style={{ gap: 10, minWidth: 200 }}>
        {note("eye", message.maxViews === 1 ? "Se abre una sola vez" : `Te quedan ${message.maxViews - used} de ${message.maxViews} aperturas`)}
        <Button size="sm" variant="glass" icon="eye" loading={busy} onPress={() => void run(revealMessage, () => setOpen(true))}>Ver ahora</Button>
      </View>
    );
  return (
    <>
      {children}
      {!!until && note("clock", `Se borra en ${remainingTime(message.expiresAt!, now)}`)}
      {mine && !!message.maxViews && note("eye", message.maxViews === 1 ? "Una sola apertura" : `${message.maxViews} aperturas por persona`)}
      {mine && !!message.unlockPrice && note("gem", `Se abre por ${message.unlockPrice} LX`)}
      {!mine && !!message.maxViews && open && (
        <Button size="sm" variant="ghost" icon="eyeOff" onPress={() => setOpen(false)}>Cerrar</Button>
      )}
    </>
  );
}
