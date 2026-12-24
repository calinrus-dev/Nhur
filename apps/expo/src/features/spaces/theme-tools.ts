import type { SocialSpace, ThemeSpec } from "@nhur/domain";
import { accentPalette, colorHsl, contrastRatio, globalThemeSpec, hueColor, mixHex, resolveGlowTheme } from "@nhur/ui";

export type FullTheme = Required<ThemeSpec>;
/** Look of a Space with every field filled, ready to edit. */
export const fullTheme = (space: SocialSpace): FullTheme => {
  const theme = space.presentation?.theme;
  return {
    ...globalThemeSpec,
    ...(theme ?? { accent: space.presentation?.customColor ?? accentPalette[space.accent].border, accentAlt: accentPalette[space.accent].ink }),
  };
};

const environment = { effects: { glass: true, glow: true, motion: false }, reduceMotion: true } as const;
/** Best contrast that one ink, light or dark, reaches over every given colour. */
const inkOver = (...colors: string[]) =>
  Math.max(...["#FFFFFF", "#0A0812"].map((ink) => Math.min(...colors.map((color) => contrastRatio(ink, color)))));

export interface ContrastCheck { id: "text" | "button" | "accent" | "accentAlt"; name: string; ratio: number; state: "good" | "fair" | "poor" }
/** Contrast of the colours exactly as they were chosen, before the app corrects them. */
export function contrastChecks({ accent, accentAlt, canvas }: Pick<FullTheme, "accent" | "accentAlt" | "canvas">): ContrastCheck[] {
  const check = (id: ContrastCheck["id"], name: string, ratio: number, good: number, fair: number): ContrastCheck =>
    ({ id, name, ratio, state: ratio >= good ? "good" : ratio >= fair ? "fair" : "poor" });
  return [
    check("text", "Texto en el fondo", inkOver(canvas), 10, 7),
    check("button", "Texto en los botones", inkOver(accent, accentAlt), 4.5, 3),
    check("accent", "Principal en el fondo", contrastRatio(accent, canvas), 3, 2),
    check("accentAlt", "Segundo en el fondo", contrastRatio(accentAlt, canvas), 2.5, 1.6),
  ];
}
const warnings: Record<ContrastCheck["id"], string> = {
  text: "Este fondo es un tono medio y el texto se lee mal encima.",
  button: "Un color es muy claro y el otro muy oscuro: el texto de los botones no se lee en los dos.",
  accent: "El color principal casi no se distingue del fondo.",
  accentAlt: "El segundo color casi no se distingue del fondo.",
};
/** The app corrects looks that cannot be read. Says which colour fails, so the change is not a surprise. */
export function readingProblem(spec: FullTheme): string | null {
  const painted = resolveGlowTheme([spec], environment);
  const failing = contrastChecks(spec).find((check) => check.state === "poor");
  if (failing) return `${warnings[failing.id]} Quien entre verá un tono corregido.`;
  if (contrastRatio(spec.canvas, painted.canvas) > 1.45)
    return `Con este fondo el texto se leería mal. Lo mostramos más ${painted.scheme === "dark" ? "oscuro" : "claro"}.`;
  if (contrastRatio(spec.accent, painted.accent) > 1.35 || contrastRatio(spec.accentAlt, painted.accentAlt) > 1.35)
    return "Tus colores se confunden con el fondo o con el texto de los botones. Los mostramos con otro tono.";
  return null;
}
/** Keeps the look as it is painted, so what is saved is what is seen. */
export function repairedTheme(spec: FullTheme): FullTheme {
  const { canvas, accent, accentAlt } = resolveGlowTheme([spec], environment);
  return { ...spec, canvas, accent, accentAlt };
}

export const harmonies = (accent: string): { name: string; accent: string; accentAlt: string }[] => {
  const { hue, saturation, lightness } = colorHsl(accent);
  const turn = (degrees: number) => hueColor((hue + degrees + 360) % 360, Math.max(0.45, saturation), Math.min(0.72, Math.max(0.5, lightness))).toUpperCase();
  return [
    { name: "Vecinos", accent, accentAlt: turn(38) },
    { name: "Opuestos", accent, accentAlt: turn(180) },
    { name: "Tríada", accent, accentAlt: turn(120) },
    { name: "Un solo tono", accent, accentAlt: mixHex(accent, "#FFFFFF", 0.45) },
  ];
};
export function surpriseColors(): Pick<FullTheme, "accent" | "accentAlt" | "canvas"> {
  const hue = Math.floor(Math.random() * 360);
  const jump = [35, 60, 120, 180, 210][Math.floor(Math.random() * 5)];
  return {
    accent: hueColor(hue, 0.6 + Math.random() * 0.35, 0.56 + Math.random() * 0.1).toUpperCase(),
    accentAlt: hueColor((hue + jump) % 360, 0.65, 0.66).toUpperCase(),
    canvas: hueColor((hue + 20) % 360, 0.35, 0.03 + Math.random() * 0.05).toUpperCase(),
  };
}
