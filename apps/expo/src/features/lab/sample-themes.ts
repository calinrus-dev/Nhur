import { themePresets, type ThemeSpec } from "@nhur/domain";
import { globalThemeSpec } from "@nhur/ui";

export interface SampleTheme { id: string; name: string; mood: string; cover: string; theme: Required<ThemeSpec> }

const covers = ["asset:dragon", "asset:planet", "asset:valley", "asset:pixel", "asset:world", "asset:role"];
const fill = (theme: ThemeSpec): Required<ThemeSpec> => ({ ...globalThemeSpec, ...theme });

/** Looks at the edges of what a community can choose: light canvases, one colour, clashing ends. */
const edges: SampleTheme[] = [
  { id: "paper", name: "Papel y tinta", mood: "Lienzo claro, letra de libro", cover: "asset:valley", theme: fill({ accent: "#B4472E", accentAlt: "#E0A84E", canvas: "#F6ECDC", backdrop: "petals", glass: "medium", glow: 0.35, corners: "soft", font: "serif", bubble: "tail", bubbleFill: "solid" }) },
  { id: "candy", name: "Algodón", mood: "Rosa claro, redondo y a mano", cover: "asset:pixel", theme: fill({ accent: "#EC4899", accentAlt: "#8B5CF6", canvas: "#FDE9F4", backdrop: "nebula", glass: "heavy", glow: 0.7, corners: "round", font: "hand", bubble: "pill", bubbleFill: "gradient" }) },
  { id: "glacier", name: "Glaciar", mood: "Blanco azulado bajo la nieve", cover: "asset:planet", theme: fill({ accent: "#0EA5E9", accentAlt: "#6366F1", canvas: "#E8F3FB", backdrop: "snow", glass: "subtle", glow: 0.5, corners: "soft", font: "grotesk", bubble: "soft", bubbleFill: "outline" }) },
  { id: "terminal", name: "Terminal", mood: "Un solo verde sobre negro", cover: "asset:world", theme: fill({ accent: "#22FF88", accentAlt: "#22FF88", canvas: "#000000", backdrop: "grid", glass: "none", glow: 0.9, corners: "sharp", font: "mono", bubble: "square", bubbleFill: "neon" }) },
  { id: "clash", name: "Choque", mood: "Amarillo y morado en un gris medio", cover: "asset:role", theme: fill({ accent: "#FACC15", accentAlt: "#5B21B6", canvas: "#7A7A80", backdrop: "waves", glass: "medium", glow: 0.8, corners: "round", font: "outfit", bubble: "cut", bubbleFill: "gradient" }) },
];

export const sampleThemes: SampleTheme[] = [
  { id: "global", name: "Global", mood: "La casa de Nhur", cover: "asset:planet", theme: fill({}) },
  ...themePresets.map(({ id, name, mood, theme }, index) => ({ id, name, mood, cover: theme.backdropImage ?? covers[index % covers.length], theme: fill(theme) })),
  ...edges,
];
