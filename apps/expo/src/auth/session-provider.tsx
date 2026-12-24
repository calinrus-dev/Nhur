import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { AppState, Platform } from 'react-native';
import type { Result, Failure } from '@nhur/core';
import { getSession, onAuthStateChange, setSessionRefreshEnabled, signInWithEmail, signOut, signUpWithEmail } from './session.service';

type User = { id: string; email?: string };
type AuthAction = (email: string, password: string) => Promise<Result<unknown, Failure>>;
type SessionContextValue = { user: User | null; ready: boolean; signIn: AuthAction; signUp: AuthAction; logOut: typeof signOut };
const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    let observedChange = false;
    const unsubscribe = onAuthStateChange((session) => {
      observedChange = true;
      if (active) { setUser(session?.user ?? null); setReady(true); }
    });
    void getSession().then((result) => {
      if (!active) return;
      if (!observedChange) setUser(result.ok ? result.value?.user ?? null : null);
      setReady(true);
    });
    const lifecycle = Platform.OS !== 'web' ? AppState.addEventListener('change', (state) => setSessionRefreshEnabled(state === 'active')) : null;
    if (Platform.OS !== 'web') setSessionRefreshEnabled(AppState.currentState === 'active');
    return () => { active = false; unsubscribe(); lifecycle?.remove(); if (Platform.OS !== 'web') setSessionRefreshEnabled(false); };
  }, []);
  return <SessionContext.Provider value={{ user, ready, signIn: signInWithEmail, signUp: signUpWithEmail, logOut: signOut }}>{children}</SessionContext.Provider>;
}
export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession requires SessionProvider');
  return context;
}
