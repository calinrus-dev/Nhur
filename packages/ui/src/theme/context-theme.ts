import { readableInk, validHex } from "./color";
import { colors, VisualMode } from "./tokens";

export type AccentName =
  | "cyan"
  | "violet"
  | "rose"
  | "amber"
  | "mint"
  | "blue"
  | "coral"
  | "lime"
  | "stone";
export type ThemeOverride = { accent?: AccentName; color?: string; visualMode?: VisualMode };
export const accentPalette: Record<
  AccentName,
  { ink: string; tint: string; border: string }
> = {
  stone: { ink: "#D5D6CF", tint: "#282B2B", border: "#696D6B" },
  cyan: { ink: "#79DAE8", tint: "#15343A", border: "#3B8490" },
  violet: { ink: "#B6A2FF", tint: "#2D2445", border: "#7961BB" },
  rose: { ink: "#F0A2C2", tint: "#3D2533", border: "#AA5B7D" },
  amber: { ink: "#ECCD82", tint: "#393120", border: "#A08343" },
  mint: { ink: "#8EDDB9", tint: "#1D352C", border: "#4B9272" },
  blue: { ink: "#94BEFF", tint: "#213149", border: "#537EBB" },
  coral: { ink: "#FFAE98", tint: "#402B25", border: "#B56F5C" },
  lime: { ink: "#CEDD8E", tint: "#303720", border: "#84964C" },
};
/** Partial inheritance. Accessibility always wins over contextual cosmetics. */
export function resolveContextTheme(
  layers: (ThemeOverride | undefined)[],
  reduceMotion = false,
) {
  const merged = layers.reduce<{accent:AccentName;color?:string;visualMode:VisualMode}>(
    (theme, layer) => ({
      accent: layer?.accent ?? theme.accent,
      color: layer?.color ?? (layer?.accent ? undefined : theme.color),
      visualMode: layer?.visualMode ?? theme.visualMode,
    }),
    { accent: "cyan", visualMode: VisualMode.Balanced },
  );
  const visualMode = reduceMotion ? VisualMode.Reduced : merged.visualMode;
  return {
    ...accentPalette[merged.accent],
    ...(merged.color && validHex(merged.color) ? { ink: readableInk(merged.color), tint: merged.color+"22", border: merged.color+"88" } : {}),
    accent: merged.accent,
    visualMode,
    surface: colors.background.raised,
    glow: 0,
  };
}
