import { useState } from "react";
import { useRouter } from "expo-router";
import { useSession } from "@/auth/session-provider";
import { getSession } from "@/auth/session.service";
import { deleteOwnAccount } from "@/data/social/account-erasure";
import { forgetDevicePrefs } from "@/hooks/use-device-prefs";
import { EstatePlanner, useHomelessSpaces, useOwnSpaces } from "@/features/governance/ownership";
import { Button, Field, Notice, Sheet, T } from "@/ui";
import { useAreaReady } from "./areas";
import { useSocialActions, useSocialSelector, useSocialStore } from "./social-context";

export function DeleteAccount() {
  const { user, logOut } = useSession(), { reopenStore, sync } = useSocialActions(), store = useSocialStore(), router = useRouter();
  const ownerId = useSocialSelector((s) => s.ownerId);
  const governed = useAreaReady("governance"), own = useOwnSpaces(), homeless = useHomelessSpaces();
  const waiting = governed && homeless.length > 0;
  const [open, setOpen] = useState(false), [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState("");
  if (!user || user.id !== ownerId) return null;
  function close() {
    if (busy) return;
    setOpen(false);
    setConfirmation("");
    setNotice("");
  }
  async function remove(owner: string) {
    if (busy || confirmation !== "ELIMINAR" || waiting) return;
    setBusy(true);
    setNotice("");
    if (governed && own.length) {
      // The server must know who keeps each Space before the account goes.
      await sync();
      if (store.getState().outbox.some((item) => item.payload.type === "succession_save" || item.payload.type === "space_close")) {
        setNotice("Lo que has decidido sobre tus Entornos aún no ha llegado al servidor. Comprueba la conexión y vuelve a intentarlo.");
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
        setNotice("Cuenta eliminada. Reinicia Nhur para cerrar la sesión en este dispositivo.");
        setBusy(false);
        return;
      }
    }
    if (session.ok && (!session.value || session.value.user.id === owner)) router.replace("/");
    setBusy(false);
  }
  return (
    <>
      <Button full variant="danger" icon="trash" onPress={() => setOpen(true)}>Eliminar mi cuenta</Button>
      <Sheet open={open} onClose={close} title="Eliminar mi cuenta" subtitle="Es permanente y no se puede deshacer">
        <T variant="callout">
          Se eliminarán tu perfil, tus Entradas, tus mensajes de Canal y tus conversaciones directas completas para ambas
          partes.{governed || !own.length ? "" : " Tus Entornos y Canales se conservarán sin propietario, junto con las aportaciones de otras personas en esos espacios."}
        </T>
        {governed && own.length > 0 && (
          <>
            <T variant="subheading">Qué pasa con tus Entornos</T>
            <EstatePlanner />
          </>
        )}
        <T variant="callout" tone="muted">
          También autorizas borrar borradores, archivos y envíos pendientes de esta cuenta en este dispositivo, incluso si se
          interrumpe la conexión durante la baja. Necesitas haber iniciado sesión en los últimos cinco minutos.
        </T>
        <Field label="Escribe ELIMINAR para confirmar" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} />
        {!!notice && <Notice tone="danger">{notice}</Notice>}
        <Button full variant="danger" disabled={confirmation !== "ELIMINAR" || waiting} loading={busy} onPress={() => void remove(user.id)}>{waiting ? "Decide antes sobre tus Entornos" : "Eliminar definitivamente"}</Button>
        <Button full variant="glass" disabled={busy} onPress={close}>Cancelar</Button>
      </Sheet>
    </>
  );
}
