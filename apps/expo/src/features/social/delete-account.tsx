import { useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { useSession } from "@/auth/session-provider";
import { getSession } from "@/auth/session.service";
import { deleteOwnAccount } from "@/data/social/account-erasure";
import { forgetDevicePrefs } from "@/hooks/use-device-prefs";
import { EstatePlanner, useHomelessSpaces, useOwnSpaces } from "@/features/governance/ownership";
import { useText } from "@/i18n";
import { Button, Field, Notice, Sheet, T } from "@/ui";
import { useAreaReady } from "./areas";
import { useSocialActions, useSocialSelector, useSocialStore } from "./social-context";

export function DeleteAccount() {
  const { user, logOut } = useSession(), { reopenStore, sync } = useSocialActions(), store = useSocialStore(), router = useRouter();
  const ownerId = useSocialSelector((s) => s.ownerId);
  const governed = useAreaReady("governance"), own = useOwnSpaces(), homeless = useHomelessSpaces();
  const waiting = governed && homeless.length > 0;
  const [open, setOpen] = useState(false), [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(""), { kit, account: { erase: t } } = useText();
  if (!user || user.id !== ownerId) return null;
  function close() {
    if (busy) return;
    setOpen(false);
    setConfirmation("");
    setNotice("");
  }
  async function remove(owner: string) {
    if (busy || confirmation !== t.word || waiting) return;
    setBusy(true);
    setNotice("");
    if (governed && own.length) {
      // The server must know who keeps each Space before the account goes.
      await sync();
      if (store.getState().outbox.some((item) => item.payload.type === "succession_save" || item.payload.type === "space_close")) {
        setNotice(t.unsent);
        setBusy(false);
        return;
      }
    }
    const result = await deleteOwnAccount(owner);
    if (!result.ok) {
      if (result.error.code === "CACHE_FAILURE") reopenStore();
      setNotice(result.error.message);
      setBusy(false);
      return;
    }
    await forgetDevicePrefs(owner).catch(() => {});
    reopenStore();
    // The request is bound to the original account. Leave a later session alone.
    const session = await getSession();
    if (session.ok && session.value?.user.id === owner) {
      const closed = await logOut();
      if (!closed.ok) {
        setNotice(t.restart);
        setBusy(false);
        return;
      }
    }
    if (session.ok && (!session.value || session.value.user.id === owner)) router.replace("/");
    setBusy(false);
  }
  return (
    <>
      <Button full variant="danger" icon="trash" onPress={() => setOpen(true)}>{t.action}</Button>
      <Sheet open={open} onClose={close} title={t.action} subtitle={t.subtitle}>
        <T variant="callout">{governed || !own.length ? t.what : `${t.what} ${t.orphans}`}</T>
        {governed && own.length > 0 && (
          <>
            <T variant="subheading">{t.spaces}</T>
            <EstatePlanner />
          </>
        )}
        <T variant="callout" tone="muted">{t.device}</T>
        <Field label={t.confirm(t.word)} value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} />
        {!!notice && <Notice tone="danger">{notice}</Notice>}
        <Button full variant="danger" disabled={confirmation !== t.word || waiting} loading={busy} onPress={() => void remove(user.id)}>{waiting ? t.decide : t.final}</Button>
        <Button full variant="glass" disabled={busy} onPress={close}>{kit.cancel}</Button>
      </Sheet>
    </>
  );
}
