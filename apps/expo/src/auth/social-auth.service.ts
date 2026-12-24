import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import {
  AuthFailure,
  NetworkFailure,
  err,
  ok,
  type Failure,
  type Result,
} from '@nhur/core';
import { isSupabaseConfigured, supabase } from './supabase.client';
import { authReturnUrl } from './auth-links';
export type SocialProviderName = 'google' | 'apple' | 'facebook';
const allowed = new Set(['google', 'apple', 'facebook']);
const providerSetting: string = process.env.EXPO_PUBLIC_AUTH_PROVIDERS ?? '';
export const enabledProviders = [...new Set(providerSetting
  .split(',')
  .map((p) => p.trim())
  .filter((p): p is SocialProviderName => allowed.has(p)))];
const exchanges = new Map<string, Promise<Result<null, Failure>>>();
export function exchangeAuthCode(code: string): Promise<Result<null, Failure>> {
  const existing = exchanges.get(code);
  if (existing) return existing;
  const pending = (async () => {
    if (!isSupabaseConfigured || !code)
      return err(new AuthFailure('El enlace no está disponible.'));
    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      return error
        ? err(
            new AuthFailure(
              'Este enlace ha caducado o pertenece a otro dispositivo. Solicita uno nuevo desde aquí.',
            ),
          )
        : ok(null);
    } catch {
      return err(
        new NetworkFailure(
          'No se pudo completar el acceso. Vuelve a intentarlo.',
        ),
      );
    }
  })();
  if (exchanges.size >= 8) exchanges.delete(exchanges.keys().next().value!);
  exchanges.set(code, pending);
  return pending;
}
/** `joining` takes whoever is creating an account through the welcome. */
export async function signInWithProvider(
  provider: SocialProviderName,
  joining = false,
): Promise<Result<null, Failure>> {
  if (!isSupabaseConfigured || !enabledProviders.includes(provider))
    return err(
      new AuthFailure('Este método de acceso todavía no está configurado.'),
    );
  try {
    const redirectTo = authReturnUrl(joining ? 'welcome' : undefined);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web' },
    });
    if (error || !data.url)
      return err(
        new AuthFailure('No se pudo iniciar el acceso con este proveedor.'),
      );
    if (Platform.OS === 'web') return ok(null);
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success')
      return err(
        new AuthFailure('Acceso cancelado. Puedes volver a intentarlo.'),
      );
    const url = new URL(result.url),
      code = url.searchParams.get('code');
    if (!code)
      return err(new AuthFailure('El proveedor no devolvió un enlace válido.'));
    return exchangeAuthCode(code);
  } catch {
    return err(new NetworkFailure('No se pudo conectar con el proveedor.'));
  }
}
export async function requestPasswordReset(
  email: string,
): Promise<Result<null, Failure>> {
  if (!isSupabaseConfigured)
    return err(
      new AuthFailure('La recuperación estará disponible al conectar Nhur.'),
    );
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    return err(new AuthFailure('Escribe un correo electrónico válido.'));
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: authReturnUrl('recovery'),
    });
    return error
      ? err(
          new AuthFailure(
            'No se pudo enviar el enlace. Espera un momento y vuelve a intentarlo.',
          ),
        )
      : ok(null);
  } catch {
    return err(new NetworkFailure('No se pudo conectar. Inténtalo de nuevo.'));
  }
}
export async function updatePassword(
  password: string,
): Promise<Result<null, Failure>> {
  if (!isSupabaseConfigured || password.length < 8)
    return err(new AuthFailure('Usa una contraseña de al menos 8 caracteres.'));
  try {
    const { error } = await supabase.auth.updateUser({ password });
    return error
      ? err(
          new AuthFailure(
            'No se pudo guardar la contraseña. Solicita un nuevo enlace.',
          ),
        )
      : ok(null);
  } catch {
    return err(
      new NetworkFailure(
        'No se pudo conectar. La contraseña no se ha confirmado.',
      ),
    );
  }
}
