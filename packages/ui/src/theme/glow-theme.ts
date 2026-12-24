import type { BackdropKind, BubbleFill, BubbleShape, CornerStyle, GlassLevel, ThemeFont, ThemeSpec } from "@nhur/domain";
import { colorHsl, contrastRatio, hexToRgb, hueColor, legible, luminance, rgbHex, type Rgb } from "./color";

/** What each person turns on by themselves. All off is a solid interface, which has to stand on its own. */
export interface Effects {
  /** Transparency and blur of bars, sheets and cards. */
  glass: boolean;
  /** Halos, neon and the light of each place. */
  glow: boolean;
  /** Living backgrounds, particles and showy transitions. */
  motion: boolean;
}
/** How much life the effects add up to: `reduced` is plain and still, and `immersive`, with light that moves, brings running edges and flowing colour. */
export type LightLevel = "reduced" | "balanced" | "immersive";
const lightLevel = ({ glow, motion }: Effects): LightLevel => (glow && motion ? "immersive" : glow || motion ? "balanced" : "reduced");

export const mixHex = (from: string, to: string, amount: number) => {
  const a = hexToRgb(from), b = hexToRgb(to);
  return rgbHex(a.map((channel, i) => channel + (b[i] - channel) * amount) as Rgb);
};
export const withAlpha = (hex: string, alpha: number) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 1000) / 1000})`;
};

export interface GlowTheme {
  /** Whether the canvas is dark or light. Ink, lines and fills already follow it. */
  scheme: "dark" | "light";
  light: LightLevel;
  /** As the person has them. What a place asks for never turns one on. */
  effects: Effects;
  /** Decorative motion is welcome. Feedback to a touch may always animate. */
  motion: boolean;
  /** Ends of the signature gradient. */
  accent: string;
  accentAlt: string;
  /** Text and icons placed over the gradient. */
  onAccent: string;
  /** Accent moved as far as needed to read over the canvas and tinted surfaces. */
  accentInk: string;
  accentAltInk: string;
  /** Accent at low opacity for selected and tinted surfaces. */
  wash: string;
  washStrong: string;
  canvas: string;
  /** Opaque surfaces for text that needs a steady background. */
  surface: string;
  raised: string;
  /** Translucent fills. `glassOverlay` sits over scrolling content. */
  glassFill: string;
  /** Neutral body under the fill of a card, so the backdrop colours the gaps and not the text. */
  glassBody: string;
  glassOverlay: string;
  glassHighlight: string;
  /** Light that falls on the upper edge of a surface. */
  edge: string;
  /** Neutral fill of tracks, placeholders and quiet controls. */
  fill: string;
  line: string;
  lineStrong: string;
  scrim: string;
  ink: string;
  inkMuted: string;
  inkFaint: string;
  success: string;
  warning: string;
  danger: string;
  glass: GlassLevel;
  /** Blur intensity from 0 to 100 for overlays. */
  glassBlur: number;
  glow: number;
  corners: CornerStyle;
  radius: { xs: number; sm: number; md: number; lg: number; xl: number; pill: number };
  /** `base` where nobody chose one: the letter of Nhur. */
  font: ThemeFont | "base";
  backdrop: { kind: BackdropKind; image: string | null; dim: number; blur: number };
  bubble: BubbleShape;
  bubbleFill: BubbleFill;
}

export const globalThemeSpec = {
  accent: "#8B5CF6",
  accentAlt: "#22D3EE",
  canvas: "#07070D",
  backdrop: "aurora",
  backdropImage: null,
  backdropDim: 0.55,
  backdropBlur: 0,
  glass: "medium",
  glow: 0.6,
  corners: "round",
  font: "outfit",
  bubble: "soft",
  bubbleFill: "gradient",
} satisfies Required<ThemeSpec>;

const corners: Record<CornerStyle, GlowTheme["radius"]> = {
  sharp: { xs: 2, sm: 3, md: 5, lg: 7, xl: 10, pill: 8 },
  soft: { xs: 6, sm: 9, md: 13, lg: 17, xl: 22, pill: 999 },
  round: { xs: 9, sm: 13, md: 18, lg: 24, xl: 32, pill: 999 },
};
const blur: Record<GlassLevel, number> = { none: 0, subtle: 28, medium: 52, heavy: 84 };
/** Opacity of a card, of its body and of an overlay, and strength of the light on it, for each glass. */
const material: Record<Exclude<GlassLevel, "none">, { fill: number; body: number; overlay: number; sheen: number }> = {
  subtle: { fill: 0.035, body: 0.76, overlay: 0.94, sheen: 0.04 },
  medium: { fill: 0.055, body: 0.64, overlay: 0.9, sheen: 0.075 },
  heavy: { fill: 0.085, body: 0.5, overlay: 0.86, sheen: 0.13 },
};

const white = "#FFFFFF", black = "#000000", nightInk = "#F6F5FF", dayInk = "#14121F";
const READS = 4.5;

/** Same brightness with part of the colour taken out. */
function neutral(hex: string, amount: number) {
  const light = luminance(hex);
  const channel = 255 * (light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055);
  return mixHex(hex, rgbHex([channel, channel, channel]), amount);
}
/** Keeps a trace of the hue a community chose and leaves middle tones, where nothing reads well, for one of the two ends. */
function readableCanvas(hex: string) {
  const dark = luminance(hex) < 0.18;
  return { dark, canvas: legible(neutral(hex, dark ? 0.42 : 0.2), [dark ? nightInk : dayInk], dark ? 12.5 : 11.5) };
}
/** Near black with the hue of the colour it is written on. */
function deepInk(color: string, backgrounds: string[]) {
  const { hue, saturation } = colorHsl(color);
  for (let lightness = 0.12; lightness > 0; lightness -= 0.02) {
    const ink = hueColor(hue, Math.min(0.7, saturation), lightness).toUpperCase();
    if (backgrounds.every((background) => contrastRatio(ink, background) >= READS)) return ink;
  }
  return black;
}
/** White on a gold or a pastel passes for faded even when it measures well. */
const asksForDeepInk = (color: string) => {
  const { hue, saturation } = colorHsl(color), light = luminance(color);
  return light > 0.3 || (light > 0.17 && saturation > 0.25 && hue >= 18 && hue <= 80);
};
/** The colours stay as chosen and the ink adapts to them. An end only moves when no ink reads over both. */
function readableGradient(accent: string, accentAlt: string) {
  const reach = (ink: string) => {
    const from = legible(accent, [ink], READS), to = legible(accentAlt, [ink], READS);
    return { from, to, moved: Math.abs(luminance(from) - luminance(accent)) + Math.abs(luminance(to) - luminance(accentAlt)) };
  };
  const day = reach(white), night = reach(black);
  const deep = night.moved <= day.moved || (asksForDeepInk(accent) && asksForDeepInk(accentAlt));
  const { from, to } = deep ? night : day;
  return { accent: from, accentAlt: to, onAccent: deep ? deepInk(accent, [from, to]) : white };
}
/** Highest opacity up to `wanted` at which `color` can be laid over the canvas without hiding secondary text. */
export function lightLimit(theme: Pick<GlowTheme, "canvas" | "inkMuted">, color: string, wanted: number) {
  let alpha = wanted;
  while (alpha > 0.04 && contrastRatio(theme.inkMuted, mixHex(theme.canvas, color, alpha)) < READS) alpha -= 0.02;
  return Math.max(0, alpha);
}

/**
 * Later layers win. Accessibility and the effects of the person are applied last and cannot be overridden.
 * Whatever the layers choose, text keeps at least 4.5:1 over the canvas, its surfaces and the gradient.
 */
export function resolveGlowTheme(
  layers: (ThemeSpec | null | undefined)[],
  { effects, reduceMotion }: { effects: Effects; reduceMotion: boolean },
): GlowTheme {
  const spec: Required<ThemeSpec> = { ...globalThemeSpec };
  for (const layer of layers) {
    if (!layer) continue;
    // A layer that only sets the first colour gets a second one from it instead of the parent's.
    if (layer.accent && !layer.accentAlt) spec.accentAlt = mixHex(layer.accent, white, 0.35);
    for (const [key, value] of Object.entries(layer)) {
      if (value !== undefined) Object.assign(spec, { [key]: value });
    }
  }
  const light = lightLevel(effects);
  const glass: GlassLevel = effects.glass ? spec.glass : "none";
  const { dark, canvas } = readableCanvas(mixHex(spec.canvas, spec.accent, 0.025));
  const surface = mixHex(canvas, white, dark ? 0.06 : 0.55);
  const raised = dark ? mixHex(mixHex(canvas, white, 0.1), spec.accent, 0.015) : mixHex(canvas, white, 0.82);
  // The gradient has to be seen against the canvas before anything can be read on it.
  const { accent, accentAlt, onAccent } = readableGradient(legible(spec.accent, [canvas], 2), legible(spec.accentAlt, [canvas], 1.6));
  const picture = !!spec.backdropImage;
  const base = dark ? white : nightInk;
  const level = glass === "none" ? null : material[glass];
  const floating = mixHex(mixHex(canvas, white, dark ? 0.07 : 0.5), accent, 0.02);
  // A bar with the brightest thing possible passing behind it, in browsers and phones that cannot blur it.
  const crossed = level ? mixHex(floating, dark ? white : black, 1 - level.overlay) : raised;
  const tinted = (color: string, amount: number) => [canvas, raised, crossed, mixHex(canvas, color, amount), mixHex(raised, color, amount)];
  const readable = (color: string, ratio = READS) => legible(color, tinted(color, 0.16), ratio);
  return {
    scheme: dark ? "dark" : "light",
    light,
    effects,
    motion: effects.motion && !reduceMotion,
    accent,
    accentAlt,
    onAccent,
    accentInk: readable(accent, 5),
    accentAltInk: readable(accentAlt, 5),
    wash: withAlpha(accent, 0.16),
    washStrong: withAlpha(accent, 0.3),
    canvas,
    surface,
    raised,
    // Over a picture the card carries the canvas with it, since what is behind can be of any colour.
    glassFill: !level ? surface : picture ? withAlpha(surface, 0.86 - level.fill * 2) : withAlpha(base, dark ? level.fill : 0.34 + level.fill * 3),
    glassBody: level ? withAlpha(surface, picture ? 0 : level.body) : surface,
    glassOverlay: level ? withAlpha(floating, level.overlay) : raised,
    glassHighlight: withAlpha(white, level ? level.sheen * (dark ? 1 : 4) : 0),
    edge: dark ? withAlpha(white, 0.13 + (level?.sheen ?? 0)) : withAlpha(white, 0.95),
    fill: withAlpha(dark ? white : dayInk, dark ? 0.11 : 0.1),
    line: withAlpha(dark ? white : dayInk, dark ? 0.1 : 0.12),
    lineStrong: withAlpha(dark ? white : dayInk, dark ? 0.2 : 0.22),
    scrim: dark ? withAlpha(mixHex(canvas, black, 0.5), 0.62) : withAlpha(mixHex(dayInk, accent, 0.1), 0.42),
    ink: dark ? nightInk : dayInk,
    inkMuted: legible(dark ? (picture ? "#D6D5E0" : "#C6C5D3") : picture ? "#33313F" : "#454352", tinted(accent, 0.16), 5.5),
    inkFaint: legible(dark ? (picture ? "#B4B3C4" : "#A3A2B4") : picture ? "#4F4D5E" : "#5C5A6B", tinted(accent, 0.1), READS),
    success: readable(dark ? "#34D399" : "#0B8A5F"),
    warning: readable(dark ? "#FBBF24" : "#A15C07"),
    danger: readable(dark ? "#FB7185" : "#D11D4A"),
    glass,
    glassBlur: blur[glass],
    // The person asked for light, so even a sober place gives some.
    glow: !effects.glow ? 0 : light === "immersive" ? Math.min(1, 0.4 + spec.glow * 0.75) : spec.glow,
    corners: spec.corners,
    radius: corners[spec.corners],
    font: layers.some((layer) => layer?.font) ? spec.font : "base",
    backdrop: {
      kind: light === "reduced" ? "plain" : spec.backdrop,
      image: spec.backdropImage,
      // Titles sit straight on the picture, so half of the canvas always stays over it.
      dim: 0.5 + 0.5 * spec.backdropDim ** 2,
      blur: spec.backdropBlur,
    },
    bubble: spec.bubble,
    bubbleFill: spec.bubbleFill,
  };
}
