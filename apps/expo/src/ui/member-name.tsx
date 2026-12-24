import type { Cosmetics } from "@nhur/domain";
import { legible, withAlpha, type GlowTheme } from "@nhur/ui";
import { readingRatio } from "./contrast";
import { T, type TProps } from "./text";
import { useTheme } from "./theme";

type NameStyle = NonNullable<Cosmetics["name"]>;
const metals: Partial<Record<NameStyle, readonly string[]>> = {
  holo: ["#F0ABFC", "#93C5FD", "#86EFAC", "#FDE68A", "#F0ABFC"],
  gold: ["#F5B93B", "#FFF1BF", "#EBA92B", "#FFE08A", "#F5B93B"],
  frost: ["#E0F7FF", "#7DD3FC", "#C7D2FE", "#A5F3FC", "#E0F7FF"],
  ember: ["#FDE047", "#FB923C", "#F87171", "#FB923C", "#FDE047"],
};
const lights: Partial<Record<NameStyle, string>> = { holo: "#C4B5FD", gold: "#F5B93B", frost: "#7DD3FC", ember: "#F97316" };
/** Colours of a name, moved only as far as needed to read over the canvas and the cards. */
function nameLook(theme: GlowTheme, look: NameStyle) {
  if (look === "plain") return null;
  const wanted = look === "neon" ? [theme.accentAltInk] : look === "gradient" ? [theme.accentInk, theme.accentAltInk, theme.accentInk] : metals[look]!;
  const stops = wanted.map((color) => legible(color, [theme.canvas, theme.raised], readingRatio(theme)));
  return { stops, light: look === "gradient" ? theme.accent : lights[look] ?? stops[0] };
}
/**
 * Name of a person with the style they chose. Use it wherever a person is named.
 * It stays still, which is what long lists need. `live` sets its light in motion, for a profile or a card.
 */
export function MemberName({ name, look = "plain", live = false, style, ...text }: { name: string; look?: Cosmetics["name"]; live?: boolean } & Omit<TProps, "children" | "stops">) {
  const theme = useTheme();
  const worn = nameLook(theme, look);
  const base = { variant: "label", weight: "semibold", numberOfLines: 1, ...text } as const;
  if (!worn) return <T {...base} style={style}>{name}</T>;
  const { stops, light } = worn;
  if (stops.length === 1) {
    const halo = theme.light === "reduced" ? null : { textShadowColor: withAlpha(light, theme.scheme === "dark" ? 0.85 : 0.35), textShadowRadius: 9, textShadowOffset: { width: 0, height: 0 } };
    return <T {...base} color={stops[0]} style={[halo, style]}>{name}</T>;
  }
  return <T {...base} stops={stops} live={live} glow={live ? light : undefined} style={style}>{name}</T>;
}
