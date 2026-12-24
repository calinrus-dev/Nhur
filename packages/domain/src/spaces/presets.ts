import type { ThemeSpec } from "../social/theme-spec";

export interface ThemePreset {
  id: string;
  name: string;
  mood: string;
  /** Complete on purpose: applying a preset never keeps leftovers of the previous look. */
  theme: Required<ThemeSpec>;
}
const base = { backdropImage: null, backdropDim: 0.6, backdropBlur: 0 } as const;

export const themePresets: ThemePreset[] = [
  {
    id: "tavern", name: "Taberna del Dragón", mood: "Hogar, cerveza y leyendas",
    theme: { ...base, accent: "#E08A2E", accentAlt: "#F7C66B", canvas: "#170D07", backdrop: "embers", backdropImage: "asset:dragon", backdropDim: 0.74, backdropBlur: 6, glass: "medium", glow: 0.65, corners: "soft", font: "fantasy", bubble: "tail", bubbleFill: "solid" },
  },
  {
    id: "neon-rain", name: "Neón lluvioso", mood: "Callejones que no duermen",
    theme: { ...base, accent: "#FF2E88", accentAlt: "#18E0FF", canvas: "#070612", backdrop: "rain", glass: "heavy", glow: 0.95, corners: "sharp", font: "grotesk", bubble: "cut", bubbleFill: "neon" },
  },
  {
    id: "witchwood", name: "Bosque de brujas", mood: "Musgo, luna y susurros",
    theme: { ...base, accent: "#5FB36A", accentAlt: "#B08CF0", canvas: "#08120C", backdrop: "nebula", backdropImage: "asset:valley", backdropDim: 0.78, backdropBlur: 10, glass: "medium", glow: 0.55, corners: "round", font: "fantasy", bubble: "soft", bubbleFill: "glass" },
  },
  {
    id: "sakura", name: "Sakura", mood: "Pétalos sobre el río",
    theme: { ...base, accent: "#F48FB1", accentAlt: "#FFC9D9", canvas: "#1C0F18", backdrop: "petals", glass: "subtle", glow: 0.5, corners: "round", font: "serif", bubble: "pill", bubbleFill: "gradient" },
  },
  {
    id: "eight-bit", name: "Píxel de 8 bits", mood: "Inserta una moneda",
    theme: { ...base, accent: "#3DDC84", accentAlt: "#FFD23F", canvas: "#0B1026", backdrop: "grid", glass: "none", glow: 0.35, corners: "sharp", font: "pixel", bubble: "square", bubbleFill: "solid" },
  },
  {
    id: "parchment", name: "Pergamino", mood: "Tinta sepia y papel antiguo",
    theme: { ...base, accent: "#AB6E35", accentAlt: "#B5813F", canvas: "#EFE3C8", backdrop: "plain", glass: "subtle", glow: 0.1, corners: "soft", font: "serif", bubble: "tail", bubbleFill: "outline" },
  },
  {
    id: "abyss", name: "Abismo", mood: "Donde no llega la luz",
    theme: { ...base, accent: "#0F86B1", accentAlt: "#19E3C2", canvas: "#020B14", backdrop: "waves", glass: "heavy", glow: 0.7, corners: "round", font: "outfit", bubble: "pill", bubbleFill: "glass" },
  },
  {
    id: "aurora", name: "Aurora boreal", mood: "El cielo respira en verde",
    theme: { ...base, accent: "#2EE6A6", accentAlt: "#8F7BFF", canvas: "#050E16", backdrop: "aurora", glass: "medium", glow: 0.8, corners: "round", font: "outfit", bubble: "soft", bubbleFill: "gradient" },
  },
  {
    id: "iron-blood", name: "Hierro y sangre", mood: "Juramentos de batalla",
    theme: { ...base, accent: "#EB2534", accentAlt: "#8D99AE", canvas: "#0D0B0C", backdrop: "embers", glass: "none", glow: 0.45, corners: "sharp", font: "fantasy", bubble: "square", bubbleFill: "solid" },
  },
  {
    id: "pastel-sky", name: "Cielo pastel", mood: "Claro, suave y tranquilo",
    theme: { ...base, accent: "#7C6CF2", accentAlt: "#F29BC4", canvas: "#EEF1FF", backdrop: "aurora", glass: "medium", glow: 0.4, corners: "round", font: "outfit", bubble: "soft", bubbleFill: "gradient" },
  },
  {
    id: "terminal", name: "Terminal", mood: "Acceso concedido",
    theme: { ...base, accent: "#39FF14", accentAlt: "#A6FF8F", canvas: "#020602", backdrop: "grid", glass: "none", glow: 0.5, corners: "sharp", font: "mono", bubble: "square", bubbleFill: "outline" },
  },
  {
    id: "desert", name: "Desierto errante", mood: "Dunas y caravanas",
    theme: { ...base, accent: "#D9773F", accentAlt: "#F2C14E", canvas: "#1E120B", backdrop: "waves", glass: "subtle", glow: 0.4, corners: "soft", font: "serif", bubble: "soft", bubbleFill: "solid" },
  },
  {
    id: "polar-glass", name: "Cristal polar", mood: "Hielo que canta",
    theme: { ...base, accent: "#7FD8FF", accentAlt: "#E3F6FF", canvas: "#0A1622", backdrop: "snow", glass: "heavy", glow: 0.6, corners: "soft", font: "grotesk", bubble: "cut", bubbleFill: "glass" },
  },
  {
    id: "vaporwave", name: "Vaporwave", mood: "Atardecer en bucle",
    theme: { ...base, accent: "#FF71CE", accentAlt: "#01CDFE", canvas: "#1A0B2E", backdrop: "grid", glass: "medium", glow: 0.85, corners: "soft", font: "grotesk", bubble: "pill", bubbleFill: "gradient" },
  },
  {
    id: "gothic", name: "Catedral gótica", mood: "Vidrieras y silencio",
    theme: { ...base, accent: "#B95793", accentAlt: "#C9A24B", canvas: "#0E0A12", backdrop: "nebula", backdropImage: "asset:role", backdropDim: 0.82, backdropBlur: 12, glass: "subtle", glow: 0.35, corners: "sharp", font: "fantasy", bubble: "cut", bubbleFill: "outline" },
  },
  {
    id: "notebook", name: "Cuaderno", mood: "Garabatos al margen",
    theme: { ...base, accent: "#2F6FDE", accentAlt: "#E4574C", canvas: "#FBF8EF", backdrop: "grid", glass: "none", glow: 0, corners: "soft", font: "hand", bubble: "tail", bubbleFill: "outline" },
  },
  {
    id: "deep-space", name: "Espacio profundo", mood: "Señales desde muy lejos",
    theme: { ...base, accent: "#6D7CFF", accentAlt: "#C58BFF", canvas: "#03040C", backdrop: "stars", backdropImage: "asset:planet", backdropDim: 0.62, glass: "medium", glow: 0.7, corners: "round", font: "grotesk", bubble: "soft", bubbleFill: "glass" },
  },
  {
    id: "carnival", name: "Carnaval", mood: "Máscaras, confeti y tambores",
    theme: { ...base, accent: "#FF4D6D", accentAlt: "#FFC300", canvas: "#1F0A2B", backdrop: "petals", glass: "medium", glow: 0.9, corners: "round", font: "hand", bubble: "pill", bubbleFill: "gradient" },
  },
  {
    id: "dark-academia", name: "Academia oscura", mood: "Lluvia tras los ventanales",
    theme: { ...base, accent: "#A67C52", accentAlt: "#61806D", canvas: "#100E0B", backdrop: "rain", backdropImage: "asset:world", backdropDim: 0.8, backdropBlur: 8, glass: "subtle", glow: 0.3, corners: "sharp", font: "serif", bubble: "tail", bubbleFill: "glass" },
  },
  {
    id: "paper-garden", name: "Jardín de papel", mood: "Tinta, bambú y calma",
    theme: { ...base, accent: "#C8453B", accentAlt: "#4F7F6B", canvas: "#F4EFE6", backdrop: "petals", glass: "subtle", glow: 0.15, corners: "soft", font: "serif", bubble: "soft", bubbleFill: "solid" },
  },
  {
    id: "honey", name: "Miel y café", mood: "Tarde de sofá y manta",
    theme: { ...base, accent: "#F2A541", accentAlt: "#D98880", canvas: "#1A1210", backdrop: "aurora", glass: "medium", glow: 0.45, corners: "round", font: "outfit", bubble: "pill", bubbleFill: "solid" },
  },
  {
    id: "storm", name: "Corazón de tormenta", mood: "Trueno contenido",
    theme: { ...base, accent: "#5B8DEF", accentAlt: "#F5F749", canvas: "#0B0F1A", backdrop: "rain", glass: "heavy", glow: 0.75, corners: "soft", font: "grotesk", bubble: "cut", bubbleFill: "gradient" },
  },
  {
    id: "candy", name: "Tienda de caramelos", mood: "Azúcar en todas partes",
    theme: { ...base, accent: "#FF7AC6", accentAlt: "#7AE7FF", canvas: "#2A1238", backdrop: "stars", glass: "heavy", glow: 0.8, corners: "round", font: "hand", bubble: "pill", bubbleFill: "gradient" },
  },
  {
    id: "monochrome", name: "Blanco y negro", mood: "Nada sobra",
    theme: { ...base, accent: "#E6E6E6", accentAlt: "#9A9A9A", canvas: "#0A0A0A", backdrop: "plain", glass: "subtle", glow: 0, corners: "sharp", font: "system", bubble: "square", bubbleFill: "outline" },
  },
];
export const themePreset = (id: string) => themePresets.find((preset) => preset.id === id) ?? themePresets[0];
