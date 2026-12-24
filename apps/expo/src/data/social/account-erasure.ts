import AsyncStorage from "@react-native-async-storage/async-storage";
import { emptySocialState } from "@nhur/domain";
import { CacheFailure, NetworkFailure, ServerFailure, err, ok, type Failure, type Result } from "@nhur/core";
import { randomUUID } from "expo-crypto";
import { supabase } from "@/auth/supabase.client";
import { clearLocalMedia } from "@/data/media/local-media";
import { eraseRemoteMedia } from "@/data/media/remote-media";
import { openSocialStore } from "./local-store";

const prefix = "nhur.erase-account.";
const accountId = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

async function clearDevice(owner: string) {
  if (!accountId.test(owner)) throw new Error("Cuenta no válida.");
  const store = openSocialStore(owner, emptySocialState(owner));
  try {
    await store.erase(randomUUID());
    await clearLocalMedia(owner);
    await AsyncStorage.removeItem(prefix + owner);
  } finally {
    store.close();
  }
}

/** Finish an authorized device erasure after an interrupted response or shutdown. */
export async function resumeAccountErasure(owner: string) {
  if (accountId.test(owner) && await AsyncStorage.getItem(prefix + owner))
    await clearDevice(owner);
}
export async function finishOtherAccountErasures(activeOwner: string) {
  const keys = await AsyncStorage.getAllKeys();
  for (const key of keys) {
    if (!key.startsWith(prefix)) continue;
    const owner = key.slice(prefix.length);
    if (owner !== activeOwner) await resumeAccountErasure(owner);
  }
}

export async function deleteOwnAccount(owner: string): Promise<Result<null, Failure>> {
  if (!accountId.test(owner)) return err(new ServerFailure("Selecciona una cuenta conectada."));
  let journaled = false;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error || data.session?.user.id !== owner)
      return err(new ServerFailure("La cuenta ha cambiado. Vuelve a entrar."));
    const token = data.session.access_token;
    const request = (confirmed: boolean) => supabase.rpc("nhur_delete_account", {
      expected_account: owner, confirmed,
    }).setHeader("Authorization", "Bearer " + token);
    const preflight = await request(false);
    const known: Record<string, string> = {
      NH401: "Cierra sesión, vuelve a entrar y confirma el borrado en los cinco minutos siguientes.",
      NH412: "Antes de irte, decide quién hereda cada Entorno tuyo o ciérralo.",
    };
    if (preflight.error) return err(new ServerFailure(known[preflight.error.code] ??
      "No se ha podido autorizar el borrado. Comprueba la conexión y vuelve a intentarlo."));
    // Without the account nobody could reach these files to delete them.
    await eraseRemoteMedia(owner);
    await AsyncStorage.setItem(prefix + owner, "requested");
    journaled = true;
    const result = await request(true);
    if (result.error && result.status >= 400 && result.status < 500) {
      await AsyncStorage.removeItem(prefix + owner);
      return err(new ServerFailure(known[result.error.code] ?? "El servidor ha rechazado la baja. Tus datos siguen en este dispositivo."));
    }
    if (result.error) throw new Error("Unknown remote result");
    try {
      await clearDevice(owner);
    } catch {
      return err(new CacheFailure("El servidor confirmó la baja. Reinicia Nhur para completar la limpieza del dispositivo."));
    }
    return ok(null);
  } catch {
    return err(new NetworkFailure(journaled
      ? "Se interrumpió la respuesta. Al reabrir Nhur se limpiará esta copia. Si tu cuenta sigue activa, vuelve a entrar y repite la baja."
      : "No se ha podido iniciar la baja. Comprueba la conexión y el almacenamiento."));
  }
}
