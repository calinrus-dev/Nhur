import { create } from 'zustand';

import { defaultNhurTheme, type NhurTheme, type VisualMode } from './tokens';

interface NhurThemeState {
  theme: NhurTheme;
  setVisualMode: (visualMode: VisualMode) => void;
}

/** Local presentation preference; never used to authorize paid features. */
export const useNhurThemeStore = create<NhurThemeState>((set) => ({
  theme: defaultNhurTheme,
  setVisualMode: (visualMode) =>
    set((state) => ({ theme: { ...state.theme, visualMode } })),
}));

export function useNhurTheme(): NhurTheme {
  return useNhurThemeStore((state) => state.theme);
}

export function useVisualMode(): VisualMode {
  return useNhurThemeStore((state) => state.theme.visualMode);
}
