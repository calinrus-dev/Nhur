import { createContext, useContext, useEffect, useId, useState, type PropsWithChildren } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { mixHex, withAlpha } from "@nhur/ui";
import { useSocialSelector } from "@/features/social/social-context";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { gradient, mark } from "./gradient";
import { useTheme } from "./theme";

interface GlowClock {
  /** 0 → 1 → 0 every four seconds. */
  breath: SharedValue<number>;
  /** 0 → 1 every nine seconds, without going back. */
  flow: SharedValue<number>;
}
const ClockContext = createContext<GlowClock | null>(null);
/** One clock for every ambient light, so the whole screen breathes together. */
export function GlowClockProvider({ children }: PropsWithChildren) {
  const breath = useSharedValue(0.5), flow = useSharedValue(0);
  const running = useSocialSelector((s) => s.mode !== "reduced");
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!running || reduced) return;
    breath.set(0);
    breath.set(withRepeat(withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.sin) }), -1, true));
    flow.set(withRepeat(withTiming(1, { duration: 9000, easing: Easing.linear }), -1, false));
    return () => {
      cancelAnimation(breath);
      cancelAnimation(flow);
      breath.set(0.5);
      flow.set(0);
    };
  }, [breath, flow, reduced, running]);
  return <ClockContext.Provider value={{ breath, flow }}>{children}</ClockContext.Provider>;
}
export function useGlowClock() {
  const clock = useContext(ClockContext);
  if (!clock) throw new Error("GlowClockProvider required");
  return clock;
}

/** Soft light behind its parent. Place it first and let it overflow. */
export function Halo({ color, size: given = 180, strength = 1 }: { color?: string; size?: number; strength?: number }) {
  const theme = useTheme(), { breath } = useGlowClock();
  const size = theme.light === "immersive" ? given * 1.4 : given;
  const pulse = useAnimatedStyle(() => ({ opacity: 0.68 + breath.get() * 0.32, transform: [{ scale: 0.94 + breath.get() * 0.12 }] }));
  if (!theme.glow) return null;
  const ink = color ?? theme.accent, power = strength * theme.glow;
  const outer = color ?? mixHex(theme.accent, theme.accentAlt, 0.6);
  return (
    <Animated.View
      style={[
        { position: "absolute", width: size, height: size, left: "50%", top: "50%", marginLeft: -size / 2, marginTop: -size / 2, pointerEvents: "none" },
        gradient(`radial-gradient(circle at 50% 50%, ${withAlpha(ink, Math.min(1, 0.56 * power))} 0%, ${withAlpha(ink, 0.3 * power)} 24%, ${withAlpha(outer, 0.12 * power)} 46%, ${withAlpha(outer, 0)} 68%)`),
        pulse,
      ]}
    />
  );
}

/** Band of light that crosses its parent in the first half of the turn and rests in the other. The parent has to clip it. */
export function Sweep({ strength = 0.2 }: { strength?: number }) {
  const { flow } = useGlowClock();
  const cross = useAnimatedStyle(() => ({ transform: [{ translateX: `${interpolate(flow.get(), [0, 0.5], [-130, 260], "clamp")}%` }] }));
  return (
    <Animated.View
      style={[
        { position: "absolute", top: 0, bottom: 0, left: 0, width: "55%", pointerEvents: "none" },
        gradient(`linear-gradient(105deg, rgba(255, 255, 255, 0) 20%, rgba(255, 255, 255, ${strength}) 50%, rgba(255, 255, 255, 0) 80%)`),
        cross,
      ]}
    />
  );
}

const AnimatedRect = Animated.createAnimatedComponent(Rect);
/** Below this size a travelling light is not noticed, and lists are full of small avatars. */
const FLOW_FROM = 72;
export interface GlowEdgeProps {
  radius: number;
  width?: number;
  opacity?: number;
  colors?: [string, string];
  /** Light that runs along the edge. By default only in immersive mode and on pieces large enough to show it. */
  flow?: boolean;
}
/** Edge drawn with the signature gradient. Fills its parent and keeps the inside transparent. */
export function GlowEdge({ radius, width = 1.5, opacity = 1, colors, flow }: GlowEdgeProps) {
  const theme = useTheme();
  const id = `edge-${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [from, to] = colors ?? [theme.accent, theme.accentAlt];
  const rounded = Math.max(0, Math.min(radius, size.height / 2, size.width / 2) - width / 2);
  const runs = theme.motion && (flow ?? (theme.light === "immersive" && Math.max(size.width, size.height) >= FLOW_FROM));
  const frame = { x: width / 2, y: width / 2, width: Math.max(0, size.width - width), height: Math.max(0, size.height - width), rx: rounded };
  return (
    <View
      style={[StyleSheet.absoluteFill, { opacity, pointerEvents: "none" }]}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
    >
      {size.width > 0 && (
        <Svg width={size.width} height={size.height} style={{ overflow: "visible" }}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={from} />
              <Stop offset="0.5" stopColor={mixHex(from, to, 0.5)} stopOpacity={0.35} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect {...frame} fill="none" stroke={`url(#${id})`} strokeWidth={width} />
          {runs && (
            <>
              <Comet frame={frame} color={to} strokeWidth={width * 2.6} opacity={0.32} length={0.3} />
              <Comet frame={frame} color={to} strokeWidth={width * 1.3} opacity={0.75} length={0.2} lead={0.05} />
              <Comet frame={frame} color={mixHex(to, "#FFFFFF", 0.75)} strokeWidth={width} opacity={0.95} length={0.07} lead={0.115} />
            </>
          )}
        </Svg>
      )}
    </View>
  );
}
interface Frame { x: number; y: number; width: number; height: number; rx: number }
/** Stretch of light that goes round the frame once per turn of the clock. */
function Comet({ frame, color, strokeWidth, opacity, length, lead = 0 }: { frame: Frame; color: string; strokeWidth: number; opacity: number; length: number; lead?: number }) {
  const { flow } = useGlowClock();
  const around = 2 * (frame.width + frame.height) - (8 - 2 * Math.PI) * frame.rx;
  const travel = useAnimatedProps(() => ({ strokeDashoffset: -(flow.get() + lead) * around }));
  return (
    <AnimatedRect
      {...frame}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeOpacity={opacity}
      strokeLinecap="round"
      strokeDasharray={[around * length, around * (1 - length)]}
      animatedProps={travel}
    />
  );
}

const web = Platform.OS === "web";
/** Light that runs round a surface. The edge of every card and bar in immersive mode. Fills its parent. */
export function RunningEdge({ radius }: { radius: number }) {
  const theme = useTheme();
  // Browsers draw it as a cone of light seen through a mask, with no work for JavaScript.
  if (web) {
    const clear = withAlpha(theme.accentAlt, 0), glint = mixHex(theme.accentAlt, theme.scheme === "dark" ? "#FFFFFF" : theme.accent, 0.6);
    const cone = `conic-gradient(from var(--nhur-angle, 40deg), ${clear} 0%, ${withAlpha(theme.accent, 0.85)} 14%, ${glint} 21%, ${theme.accentAlt} 26%, ${clear} 40%, ${clear} 52%, ${withAlpha(theme.accentAlt, 0.7)} 66%, ${theme.accent} 74%, ${clear} 88%)`;
    return <View aria-hidden {...mark("nhurEdge", theme.motion ? "run" : "still")} style={[StyleSheet.absoluteFill, { borderRadius: radius, padding: 1.5, pointerEvents: "none" }, gradient(cone)]} />;
  }
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: withAlpha(theme.accent, 0.4), pointerEvents: "none" }]}>
      {theme.motion && <><Glint /><Glint below /></>}
    </View>
  );
}
/** One stretch of light over the upper edge, or back along the lower one. */
function Glint({ below = false }: { below?: boolean }) {
  const theme = useTheme(), { flow } = useGlowClock();
  const travel = useAnimatedStyle(() => {
    const along = (flow.get() * 2 + (below ? 0.5 : 0)) % 1;
    return { transform: [{ translateX: `${Math.round((below ? 1 - along : along) * 350 - 100)}%` }] };
  });
  const color = below ? theme.accent : theme.accentAlt;
  return (
    <Animated.View
      style={[
        { position: "absolute", left: 0, width: "40%", height: 2, ...(below ? { bottom: -0.5 } : { top: -0.5 }) },
        gradient(`linear-gradient(90deg, ${withAlpha(color, 0)}, ${color}, ${mixHex(color, "#FFFFFF", 0.7)}, ${color}, ${withAlpha(color, 0)})`),
        travel,
      ]}
    />
  );
}
/** Second state of the signature gradient, for phones, where a gradient cannot move by itself. Place it first inside. */
export function AccentFlow({ radius }: { radius: number }) {
  const theme = useTheme();
  return !web && theme.light === "immersive" && theme.motion ? <Turned radius={radius} /> : null;
}
function Turned({ radius }: { radius: number }) {
  const theme = useTheme(), { breath } = useGlowClock();
  const swap = useAnimatedStyle(() => ({ opacity: breath.get() }));
  return <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderCurve: "continuous", pointerEvents: "none" }, gradient(`linear-gradient(135deg, ${theme.accentAlt}, ${theme.accent})`), swap]} />;
}
/** Band of light that crosses a screen once when it opens. */
export function LightSweep() {
  const theme = useTheme();
  const time = useSharedValue(0);
  useEffect(() => {
    time.set(withTiming(1, { duration: 620, easing: Easing.out(Easing.quad) }));
  }, [time]);
  const cross = useAnimatedStyle(() => ({ opacity: Math.sin(time.get() * Math.PI), transform: [{ translateX: `${Math.round(time.get() * 260 - 130)}%` }, { skewX: "-14deg" }] }));
  return (
    <View aria-hidden style={[StyleSheet.absoluteFill, { overflow: "hidden", pointerEvents: "none" }]}>
      <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, left: 0, width: "75%" }, gradient(`linear-gradient(90deg, ${withAlpha(theme.accent, 0)}, ${withAlpha(theme.accent, 0.2)} 34%, ${withAlpha(mixHex(theme.accentAlt, "#FFFFFF", 0.5), 0.3)} 50%, ${withAlpha(theme.accentAlt, 0.2)} 66%, ${withAlpha(theme.accentAlt, 0)})`), cross]} />
    </View>
  );
}

/** Scroll of the current screen, for the light that slides over its glass. */
export const ScrollLightContext = createContext<SharedValue<number> | null>(null);
/** Reflection that slides with the page, as if the lamp stayed still. Goes inside a clipped surface. */
export function Specular() {
  const scroll = useContext(ScrollLightContext);
  return scroll ? <Reflection scroll={scroll} /> : null;
}
function Reflection({ scroll }: { scroll: SharedValue<number> }) {
  const theme = useTheme();
  const at = useDerivedValue(() => Math.sin(scroll.get() / 210));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: `${Math.round(75 + at.get() * 150)}%` }, { skewX: "-20deg" }] }));
  const strength = theme.scheme === "dark" ? 0.13 : 0.5;
  return <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, left: 0, width: "40%" }, gradient(`linear-gradient(90deg, rgba(255, 255, 255, 0), rgba(255, 255, 255, ${strength}), rgba(255, 255, 255, 0))`), slide]} />;
}
