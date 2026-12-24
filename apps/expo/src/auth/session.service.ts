/**
 * Session service — wraps Supabase Auth behind the Result pattern.
 * UI should depend on this service, never on supabase.auth directly.
 */
import type { Session } from '@supabase/supabase-js';

import {
  AuthFailure,
  NetworkFailure,
  type Failure,
} from '@nhur/core/errors/failure';
import { err, ok, type Result } from '@nhur/core/result/result';

import { isSupabaseConfigured, supabase } from './supabase.client';
import { authReturnUrl } from './auth-links';

const unavailable = () =>
  err(
    new AuthFailure(
      'El acceso a Nhur estará disponible pronto. Mientras tanto, puedes explorar la vista previa.',
    ),
  );
const networkError = () =>
  err(
    new NetworkFailure(
      'No hemos podido conectar. Comprueba tu conexión e inténtalo de nuevo.',
    ),
  );

function friendlyAuthError(code?: string) {
  if (code === 'email_not_confirmed')
    return 'Confirma tu correo antes de entrar. Revisa también la carpeta de spam.';
  if (
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit'
  )
    return 'Demasiados intentos. Espera un momento y vuelve a probar.';
  if (code === 'weak_password')
    return 'Elige una contraseña más larga y difícil de adivinar.';
  if (code === 'signup_disabled')
    return 'El registro todavía no está abierto. Puedes explorar Nhur sin una cuenta.';
  return 'No hemos podido completar el acceso. Revisa tus datos e inténtalo de nuevo.';
}

/** Current persisted session, or null when signed out. */
export async function getSession(): Promise<Result<Session | null, Failure>> {
  if (!isSupabaseConfigured) return ok(null);
  try {
    const { data, error } = await supabase.auth.getSession();
    return error
      ? err(new AuthFailure(friendlyAuthError(error.code)))
      : ok(data.session);
  } catch {
    return networkError();
  }
}

/** Email + password sign in. */
export async function signInWithEmail(
  email: string,
  password: string,
): Promise<Result<Session, Failure>> {
  if (!isSupabaseConfigured) return unavailable();
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.session)
      return err(new AuthFailure(friendlyAuthError(error?.code)));
    return ok(data.session);
  } catch {
    return networkError();
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
): Promise<Result<Session | null, Failure>> {
  if (!isSupabaseConfigured) return unavailable();
  try {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: authReturnUrl('welcome') },
    });
    return error
      ? err(new AuthFailure(friendlyAuthError(error.code)))
      : ok(data.session);
  } catch {
    return networkError();
  }
}

/** Sign out and clear the persisted session. */
export async function signOut(): Promise<Result<null, Failure>> {
  if (!isSupabaseConfigured) return ok(null);
  try {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    return error
      ? err(
          new AuthFailure(
            'No hemos podido cerrar la sesión. Vuelve a intentarlo.',
          ),
        )
      : ok(null);
  } catch {
    return networkError();
  }
}

/** Subscribe to auth state changes. Returns an unsubscribe function. */
export function onAuthStateChange(
  callback: (session: Session | null) => void,
): () => void {
  if (!isSupabaseConfigured) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return () => data.subscription.unsubscribe();
}

export function setSessionRefreshEnabled(enabled: boolean) {
  if (!isSupabaseConfigured) return;
  if (enabled) supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
}
