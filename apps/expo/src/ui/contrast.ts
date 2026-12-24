import { legible, mixHex, withAlpha, type GlowTheme } from "@nhur/ui";

/** `strong` marks a theme that already went through `strongTheme`. */
export type ReadingTheme = GlowTheme & { strong?: true };
/** Contrast that text has to reach over its background in this theme. */
export const readingRatio = (theme: ReadingTheme) => (theme.strong ? 7 : 4.5);

/**
 * High contrast: every ink of the theme reaches 7:1 over its surfaces and over the gradient.
 * Surfaces become opaque and the background plain, because nothing can be promised over glass or moving light.
 */
export function strongTheme(theme: ReadingTheme): ReadingTheme {
  if (theme.strong) return theme;
  const accent = legible(theme.accent, [theme.onAccent], 7), accentAlt = legible(theme.accentAlt, [theme.onAccent], 7);
  const backgrounds = [theme.canvas, theme.surface, theme.raised, mixHex(theme.canvas, accent, 0.18), mixHex(theme.raised, accent, 0.18)];
  const reads = (color: string) => legible(color, backgrounds, 7);
  return {
    ...theme,
    strong: true,
    light: "reduced",
    effects: { ...theme.effects, glass: false, glow: false },
    accent,
    accentAlt,
    accentInk: reads(theme.accentInk),
    accentAltInk: reads(theme.accentAltInk),
    wash: withAlpha(accent, 0.1),
    washStrong: withAlpha(accent, 0.18),
    ink: reads(theme.ink),
    inkMuted: reads(theme.inkMuted),
    inkFaint: reads(theme.inkFaint),
    success: reads(theme.success),
    warning: reads(theme.warning),
    danger: reads(theme.danger),
    glass: "none",
    glassBlur: 0,
    glassFill: theme.surface,
    glassBody: theme.surface,
    glassOverlay: theme.raised,
    glassHighlight: withAlpha("#FFFFFF", 0),
    fill: withAlpha(theme.ink, 0.12),
    line: withAlpha(theme.ink, 0.34),
    lineStrong: withAlpha(theme.ink, 0.6),
    glow: 0,
    backdrop: { ...theme.backdrop, kind: "plain", image: null },
  };
}
