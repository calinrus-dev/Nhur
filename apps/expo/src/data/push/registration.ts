import { Platform } from "react-native";
import { err, NetworkFailure, ok, ServerFailure, type Failure, type Result } from "@nhur/core";
import { supabase } from "@/auth/supabase.client";
import { deviceToken } from "./device";

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
async function call(ownerId: string, name: string, args: (token: string) => object): Promise<Result<null, Failure>> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user.id !== ownerId) return err(new ServerFailure("La sesión ha cambiado. Vuelve a entrar."));
    const { error } = await supabase.rpc(name, args(await deviceToken())).setHeader("Authorization", "Bearer " + session.access_token);
    return error ? err(new ServerFailure("No se han podido cambiar los avisos. Prueba otra vez en un momento.")) : ok(null);
  } catch {
    return err(new NetworkFailure("No se han podido cambiar los avisos. Comprueba la conexión y prueba otra vez."));
  }
}
/** From now on this device is told, until its session ends. `muted` are the conversations that are silenced on it. */
export const registerDevice = (ownerId: string, muted: string[]) =>
  call(ownerId, "nhur_push_register", (token) => ({ device: { token, platform: Platform.OS, timeZone: timeZone(), muted } }));
export const discardDevice = (ownerId: string) => call(ownerId, "nhur_push_discard", (token) => ({ device_token: token }));
