import { createContext, useContext, type PropsWithChildren, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { css, type CSSAnimationKeyframes, type CSSStyle } from "react-native-reanimated";
import { lightLimit, mixHex, withAlpha, type GlowTheme } from "@nhur/ui";
import { gradient } from "./gradient";
import { useTheme } from "./theme";

const PlayContext = createContext(true);
/** Freezes every backdrop inside while the screen is covered by another one. */
export function BackdropPlayback({ playing, children }: PropsWithChildren<{ playing: boolean }>) {
  return <PlayContext.Provider value={playing}>{children}</PlayContext.Provider>;
}

export interface SceneProps { width: number; height: number; theme: GlowTheme }
/** Evenly scattered value from 0 to 1. The same index always lands on the same place. */
const steps = [0.6180339887, 0.7548776662, 0.5698402909, 0.8191725134, 0.6710436067];
export const scatter = (index: number, salt = 0) => ((index + 1) * steps[salt % steps.length] + salt * 0.137) % 1;
export const between = (from: number, to: number, ratio: number) => from + (to - from) * ratio;
export const list = (length: number) => Array.from({ length }, (_, index) => index);

/** Particles of a scene share their keyframes, so a full rain is a handful of rules. */
const rules = new Map<string, ReturnType<typeof css.keyframes>>();
export const rule = (key: string, build: () => CSSAnimationKeyframes) => {
  let found = rules.get(key);
  if (!found) rules.set(key, (found = css.keyframes(build())));
  return found;
};

const free = { position: "absolute" } as const;
interface MotionProps {
  name: ReturnType<typeof css.keyframes>;
  seconds: number;
  /** Point of the cycle, from 0 to 1, where it starts. */
  phase?: number;
  easing?: "linear" | "ease-in-out" | "ease-in";
  alternate?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Look without motion. */
  still?: ViewStyle;
  children?: ReactNode;
}
export function Drift({ name, seconds, phase = 0, easing = "ease-in-out", alternate = false, style, still, children }: MotionProps) {
  const theme = useTheme(), playing = useContext(PlayContext);
  if (!theme.motion) return <View style={[free, style, still]}>{children}</View>;
  const motion = {
    animationName: name,
    animationDuration: `${seconds}s`,
    animationDelay: `${-phase * seconds * (alternate ? 2 : 1)}s`,
    animationTimingFunction: easing,
    animationIterationCount: "infinite",
    animationDirection: alternate ? "alternate" : "normal",
    animationPlayState: playing ? "running" : "paused",
  } as CSSStyle<ViewStyle>;
  return <Animated.View style={[free, style, motion]}>{children}</Animated.View>;
}

export const power = (theme: GlowTheme) => (theme.light === "immersive" ? 0.55 + theme.glow : 0.28 + theme.glow * 0.5) * (theme.backdrop.image ? 0.6 : 1);
export const orb = (theme: GlowTheme, color: string, wanted: number) => {
  const alpha = lightLimit(theme, color, wanted * power(theme));
  return gradient(`radial-gradient(circle at 50% 50%, ${withAlpha(color, alpha)} 0%, ${withAlpha(color, alpha * 0.62)} 22%, ${withAlpha(color, alpha * 0.22)} 44%, ${withAlpha(color, 0)} 68%)`);
};
/** Colour of sparks: near white at night, a deep tone of the accent by day. */
export const spark = (theme: GlowTheme, tone = 0.5) =>
  theme.scheme === "dark" ? mixHex(mixHex(theme.accent, theme.accentAlt, tone), "#FFFFFF", 0.62) : mixHex(theme.accentInk, theme.accentAltInk, tone);


interface SwarmProps {
  width: number;
  height: number;
  count: number;
  /** Rises instead of falling. */
  up?: boolean;
  /** Seconds of a crossing, for the slowest and the fastest. */
  pace: readonly [number, number];
  sway?: number;
  /** Degrees turned on the way. */
  spin?: number;
  size: readonly [number, number];
  opacity?: readonly [number, number];
  draw: (size: number, index: number) => StyleProp<ViewStyle>;
}
/** Loose particles that cross their area. Three paths are enough for them to look independent. */
export function Swarm({ width, height, count, up = false, pace, sway = 16, spin = 0, size, opacity = [0.4, 0.9], draw }: SwarmProps) {
  const room = Math.round(height);
  const paths = list(3).map((variant) =>
    rule(`swarm-${room}-${up}-${sway}-${spin}-${variant}`, () => {
      const side = variant === 1 ? -1 : 1, reach = sway * (1 + variant * 0.4);
      const at = (ratio: number, x: number) => ({
        opacity: ratio === 0 || ratio === 1 ? 0 : 1,
        transform: [{ translateX: x * reach * side }, { translateY: up ? room - (room + 24) * ratio : -24 + (room + 24) * ratio }, { rotate: `${Math.round(spin * ratio)}deg` }],
      });
      return { "0%": at(0, 0), "12%": at(0.12, 0.7), "38%": at(0.38, -0.8), "66%": at(0.66, 1), "88%": at(0.88, -0.3), "100%": at(1, 0) };
    }),
  );
  return list(count).map((index) => {
    const nearness = scatter(index, 2) ** 2;
    return (
      <Drift
        key={index}
        easing="linear"
        seconds={between(pace[0], pace[1], nearness)}
        phase={scatter(index, 1)}
        name={paths[index % 3]}
        still={{ transform: [{ translateY: scatter(index, 1) * room }, { rotate: `${Math.round(scatter(index, 3) * spin)}deg` }] }}
        style={{ left: scatter(index) * width, top: 0 }}
      >
        <View style={[{ opacity: between(opacity[0], opacity[1], scatter(index, 4)) }, draw(between(size[0], size[1], nearness), index)]} />
      </Drift>
    );
  });
}
