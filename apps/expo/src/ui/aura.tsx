import { useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { Cosmetics } from "@nhur/domain";
import { mixHex, withAlpha, type GlowTheme } from "@nhur/ui";
import { gradient } from "./gradient";
import { Drift, list, orb, rule, scatter, spark, Swarm, type SceneProps } from "./particles";
import { useTheme } from "./theme";

type AuraKind = Exclude<NonNullable<Cosmetics["aura"]>, "none">;
const breathe = () => rule("aura-breath", () => ({ from: { opacity: 0.65, transform: [{ scale: 0.92 }] }, to: { opacity: 1, transform: [{ scale: 1.1 }] } }));
/** Light behind the particles, with the colour of each aura. */
const tones: Record<AuraKind, (theme: GlowTheme) => [string, string]> = {
  halo: (theme) => [theme.accent, theme.accentAlt],
  sparks: () => ["#F59E0B", "#EF4444"],
  bubbles: () => ["#22D3EE", "#6366F1"],
  snow: () => ["#7DD3FC", "#A5B4FC"],
  petals: () => ["#F472B6", "#FDA4AF"],
  storm: () => ["#6366F1", "#38BDF8"],
};
const round = (size: number, color: string, light: string): ViewStyle => ({ width: size, height: size, borderRadius: size, backgroundColor: color, boxShadow: `0 0 ${Math.round(size * 2.4)}px ${withAlpha(light, 0.8)}` });

function Particles({ kind, width, height, theme }: SceneProps & { kind: AuraKind }) {
  const night = theme.scheme === "dark", count = Math.round(Math.min(26, 12 + width / 60)), area = { width, height };
  const pale = night ? "#FFFFFF" : tones[kind](theme)[0];
  switch (kind) {
    case "halo":
      return <Swarm {...area} up count={Math.round(count * 0.6)} pace={[16, 8]} size={[2, 5]} draw={(size, index) => round(size, spark(theme, scatter(index, 3)), theme.accent)} />;
    case "sparks":
      return <Swarm {...area} up count={count} pace={[7, 3]} sway={22} size={[2, 6]} opacity={[0.6, 1]} draw={(size, index) => round(size, index % 3 ? "#FBBF24" : "#FFF3C4", "#F97316")} />;
    case "bubbles":
      return (
        <Swarm {...area} up count={count} pace={[13, 6]} sway={20} size={[7, 26]} opacity={[0.45, 0.9]} draw={(size) => [
          { width: size, height: size, borderRadius: size, borderWidth: 1, borderColor: withAlpha(mixHex("#67E8F9", pale, 0.4), 0.75) },
          gradient(`radial-gradient(circle at 32% 28%, ${withAlpha(pale, 0.7)} 0%, ${withAlpha("#67E8F9", 0.14)} 30%, ${withAlpha("#67E8F9", 0.04)} 70%)`),
        ]} />
      );
    case "snow":
      return <Swarm {...area} count={count + 6} pace={[13, 6]} sway={14} size={[2.5, 7]} opacity={[0.6, 1]} draw={(size) => round(size, pale, "#BAE6FD")} />;
    case "petals":
      return (
        <Swarm {...area} count={count} pace={[14, 7]} sway={34} spin={420} size={[9, 17]} opacity={[0.7, 1]} draw={(size, index) => [
          { width: size, height: size * 0.72, borderTopLeftRadius: size, borderBottomRightRadius: size, borderTopRightRadius: size * 0.2, borderBottomLeftRadius: size * 0.2 },
          gradient(`linear-gradient(135deg, ${index % 2 ? "#FBCFE8" : "#F9A8D4"}, #EC4899)`),
        ]} />
      );
    case "storm":
      return (
        <>
          <Swarm {...area} count={count + 8} pace={[1.6, 0.8]} sway={3} size={[26, 60]} opacity={[0.25, 0.65]} draw={(size) => [{ width: 1.5, height: size, borderRadius: 2 }, gradient(`linear-gradient(180deg, ${withAlpha("#A5B4FC", 0)}, ${mixHex("#A5B4FC", pale, 0.4)})`)]} />
          {theme.motion && (
            <Drift
              seconds={7}
              easing="linear"
              name={rule("aura-bolt", () => ({ "0%": { opacity: 0 }, "71%": { opacity: 0 }, "72%": { opacity: 0.5 }, "78%": { opacity: 0 }, "100%": { opacity: 0 } }))}
              style={[StyleSheet.absoluteFill, gradient(`radial-gradient(ellipse at 70% 0%, ${withAlpha("#E0E7FF", 0.8)} 0%, ${withAlpha("#818CF8", 0.25)} 38%, ${withAlpha("#818CF8", 0)} 70%)`)]}
            />
          )}
        </>
      );
  }
}
/** Light and particles that a person carries behind their profile. Fills its parent, under the content. */
export function Aura({ kind = "none", style }: { kind?: Cosmetics["aura"]; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  if (kind === "none") return null;
  const colors = tones[kind](theme);
  return (
    <View
      aria-hidden
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: Math.round(layout.width), height: Math.round(layout.height) })}
      style={[StyleSheet.absoluteFill, { overflow: "hidden", pointerEvents: "none" }, style]}
    >
      {list(2).map((index) => (
        <Drift key={index} alternate seconds={5 + index * 2} phase={index * 0.4} name={breathe()} style={[{ width: "110%", aspectRatio: 1, top: "-45%" }, index ? { right: "-45%" } : { left: "-35%" }, orb(theme, colors[index], kind === "halo" ? 0.9 : 0.6)]} />
      ))}
      {/* Calma keeps the colour and leaves out what moves. */}
      {theme.light !== "reduced" && size.width > 0 && <Particles {...size} kind={kind} theme={theme} />}
    </View>
  );
}
