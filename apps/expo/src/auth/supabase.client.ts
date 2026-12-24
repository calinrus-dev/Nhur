/**
 * Supabase client — single shared instance for the whole app.
 * Native tokens use the OS keychain/keystore. Web uses origin-scoped storage.
 * Credentials come from EXPO_PUBLIC_* env vars (safe to expose client-side).
 */
import 'react-native-url-polyfill/auto';

import { tokenStorage } from './token-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { logger } from '@nhur/core/logging/logger';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

function hasValidConfiguration() {
  if (!supabaseAnonKey.trim()) return false;
  try {
    const url = new URL(supabaseUrl);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return (
      !url.username &&
      !url.password &&
      (url.protocol === 'https:' || (local && url.protocol === 'http:'))
    );
  } catch {
    return false;
  }
}
export const isSupabaseConfigured = hasValidConfiguration();

if (!isSupabaseConfigured && __DEV__) {
  logger.warn(
    'Supabase credentials missing. Copy .env.example to .env and set ' +
      'EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY.',
  );
}

function createNhurClient(): SupabaseClient {
  // Fall back to a placeholder so the app still boots in offline/mock mode;
  // any remote call will fail fast and surface through the Result pattern.
  const url = isSupabaseConfigured
    ? supabaseUrl
    : 'https://placeholder.supabase.co';
  const key = isSupabaseConfigured ? supabaseAnonKey : 'placeholder-anon-key';
  const canPersist = Platform.OS !== 'web' || typeof window !== 'undefined';

  return createClient(url, key, {
    auth: {
      storage: tokenStorage,
      flowType: 'pkce',
      autoRefreshToken: isSupabaseConfigured && canPersist,
      persistSession: isSupabaseConfigured && canPersist,
      detectSessionInUrl: false,
    },
  });
}

export const supabase = createNhurClient();
