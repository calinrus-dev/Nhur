import { Platform } from 'react-native';
import * as Linking from 'expo-linking';

/** Where an email or a provider comes back to. `intent` says what comes next: a new password, or the welcome of a new account. */
export function authReturnUrl(intent?: 'recovery' | 'welcome') {
  if (Platform.OS === 'web' && typeof window !== 'undefined')
    return window.location.origin + '/auth-callback' + (intent ? `?intent=${intent}` : '');
  return Linking.createURL('auth-callback', {
    scheme: 'nhur',
    queryParams: intent ? { intent } : {},
  });
}
