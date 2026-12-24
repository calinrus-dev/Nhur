/**
 * Fixed tokens of the Global look, for screens outside a contextual theme.
 * New screens read `useTheme()` from the app kit, resolved by `resolveGlowTheme`.
 */

/** Rendering preference, independent of paid subscription entitlements. */
export enum VisualMode {
  /** Static UI, no animations, battery-friendly. */
  Reduced = "reduced",
  /** Restrained transitions and flat surfaces. Default. */
  Balanced = "balanced",
  /** Higher rendering budget when accessibility and device capacity allow. */
  Immersive = "immersive",
}

export const colors = {
  // Night surfaces, deepest to highest elevation.
  background: {
    base: "#07070D",
    raised: "#11111B",
    overlay: "#1B1B2A",
  },
  accent: {
    primary: "#A78BFA",
    secondary: "#67E8F9",
    tertiary: "#F0ABFC",
    success: "#34D399",
    warning: "#FBBF24",
    danger: "#FB7185",
  },
  text: {
    primary: "#F5F4FF",
    secondary: "#C6C5D3",
    disabled: "#A3A2B4",
    inverse: "#0B0A14",
  },
  border: {
    subtle: "#29293B",
    glow: "#A78BFA80",
  },
  tint: { violet: "#241B45", cyan: "#0F2E3A", pink: "#3A1B3C" },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  xxxl: 64,
} as const;

export const radii = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  full: 9999,
} as const;

export const typography = {
  display: {
    fontFamily: "Outfit_600SemiBold",
    fontSize: 68,
    lineHeight: 70,
    letterSpacing: -3,
  },
  title: {
    fontFamily: "Outfit_600SemiBold",
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -1.4,
  },
  heading: { fontFamily: "Figtree_600SemiBold", fontSize: 21, lineHeight: 28 },
  body: { fontFamily: "Figtree_400Regular", fontSize: 16, lineHeight: 25 },
  caption: { fontFamily: "Figtree_400Regular", fontSize: 13, lineHeight: 19 },
  label: { fontFamily: "Figtree_500Medium", fontSize: 14, lineHeight: 20 },
} as const;

/** Per-mode effect budgets; these do not grant access to paid cosmetics. */
export const glowEffects: Record<
  VisualMode,
  { shadowRadius: number; shadowOpacity: number; animated: boolean }
> = {
  [VisualMode.Reduced]: { shadowRadius: 0, shadowOpacity: 0, animated: false },
  [VisualMode.Balanced]: { shadowRadius: 0, shadowOpacity: 0, animated: true },
  [VisualMode.Immersive]: { shadowRadius: 0, shadowOpacity: 0, animated: true },
};

export interface NhurTheme {
  visualMode: VisualMode;
  colors: typeof colors;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
}

export const defaultNhurTheme: NhurTheme = {
  visualMode: VisualMode.Balanced,
  colors,
  spacing,
  radii,
  typography,
};
