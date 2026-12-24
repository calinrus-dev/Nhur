/** Look stored by an account, a Space or a Channel. Every field is optional so layers inherit. */
export const backdropKinds = ["aurora", "nebula", "stars", "rain", "embers", "petals", "snow", "grid", "waves", "plain"] as const;
export const glassLevels = ["none", "subtle", "medium", "heavy"] as const;
export const cornerStyles = ["sharp", "soft", "round"] as const;
export const themeFonts = ["outfit", "grotesk", "serif", "fantasy", "pixel", "hand", "mono", "system"] as const;
export const bubbleShapes = ["soft", "tail", "pill", "square", "cut"] as const;
export const bubbleFills = ["gradient", "glass", "solid", "outline", "neon"] as const;
export type BackdropKind = (typeof backdropKinds)[number];
export type GlassLevel = (typeof glassLevels)[number];
export type CornerStyle = (typeof cornerStyles)[number];
export type ThemeFont = (typeof themeFonts)[number];
export type BubbleShape = (typeof bubbleShapes)[number];
export type BubbleFill = (typeof bubbleFills)[number];

export interface ThemeSpec {
  /** Gradient ends, `#RRGGBB`. */
  accent?: string;
  accentAlt?: string;
  canvas?: string;
  backdrop?: BackdropKind;
  /** Picture reference shown behind the content. See `PictureRef`. */
  backdropImage?: string | null;
  /** 0 keeps the picture as is, 1 hides it under the canvas. */
  backdropDim?: number;
  /** 0–40 points of blur over the picture. */
  backdropBlur?: number;
  glass?: GlassLevel;
  /** 0 turns light off, 1 is the strongest halo. */
  glow?: number;
  corners?: CornerStyle;
  font?: ThemeFont;
  bubble?: BubbleShape;
  bubbleFill?: BubbleFill;
}

/**
 * `asset:<name>` bundled art, `local:<uuid>` file kept on this device,
 * `media:<uuid>` private server file, or an `https://` address.
 */
export type PictureRef = string;

const hex = (value: unknown) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const range = (value: unknown, max: number) => typeof value === "number" && value >= 0 && value <= max;
const oneOf = (value: unknown, options: readonly string[]) => typeof value === "string" && options.includes(value);
export const isPictureRef = (value: unknown): value is PictureRef =>
  typeof value === "string" && value.length <= 500 && /^(asset:[a-z0-9-]+|(local|media):[a-f0-9-]{36}|https:\/\/\S+)$/i.test(value);

const checks: Record<keyof ThemeSpec, (value: unknown) => boolean> = {
  accent: hex,
  accentAlt: hex,
  canvas: hex,
  backdrop: (value) => oneOf(value, backdropKinds),
  backdropImage: (value) => value === null || isPictureRef(value),
  backdropDim: (value) => range(value, 1),
  backdropBlur: (value) => range(value, 40),
  glass: (value) => oneOf(value, glassLevels),
  glow: (value) => range(value, 1),
  corners: (value) => oneOf(value, cornerStyles),
  font: (value) => oneOf(value, themeFonts),
  bubble: (value) => oneOf(value, bubbleShapes),
  bubbleFill: (value) => oneOf(value, bubbleFills),
};
export function isThemeSpec(value: unknown): value is ThemeSpec {
  return typeof value === "object" && value !== null && !Array.isArray(value) &&
    Object.entries(value).every(([key, item]) => item === undefined || (Object.hasOwn(checks, key) && checks[key as keyof ThemeSpec](item)));
}
