import { useEffect, useState, type PropsWithChildren, type ReactNode } from "react";
import { Platform, StyleSheet, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import type { PictureRef } from "@nhur/domain";
import { lightLimit, mixHex, withAlpha } from "@nhur/ui";
import { useFormat } from "@/i18n";
import { useGlowClock } from "./glow";
import { gradient } from "./gradient";
import { haptics } from "./haptics";
import { useKeyboard } from "./keyboard";
import { moves, springs } from "./motion";
import { Picture } from "./picture";
import { useScreen } from "./screen";
import { ScrollRow } from "./scroll-row";
import { T, type TProps } from "./text";
import { useTheme } from "./theme";

/** Entrance of a block. Give consecutive blocks their `index`, up to six, so they arrive in order. */
export function Reveal({ index = 0, style, children }: PropsWithChildren<{ index?: number; style?: StyleProp<ViewStyle> }>) {
  const { motion } = useTheme();
  return (
    <Animated.View entering={motion ? moves.enter(index) : undefined} style={style}>
      {children}
    </Animated.View>
  );
}

/**
 * Large picture at the top of a `Screen` with `scroll`. Pulling the page down enlarges it.
 * Going up it moves slower than the page, loses focus and melts into the canvas.
 */
export function CoverHeader({ picture, height: least = 280, focus, children }: PropsWithChildren<{ picture: PictureRef | null; height?: number; focus?: number }>) {
  const theme = useTheme(), { scrollY, top, width } = useScreen();
  // On wide screens the page is a column, and the picture goes on to both sides of it.
  const [column, setColumn] = useState(0);
  const side = column ? Math.min(0, (column - width) / 2) : 0;
  // With large letters what goes in front needs more room, or the bar would cover its first line.
  const [words, setWords] = useState(0);
  const height = Math.max(least, top + 12 + words);
  const image = useAnimatedStyle(() => {
    const y = scrollY.get();
    // Scaling grows from the middle, so half of the pull puts the lower edge back in its place.
    return y < 0 ? { transform: [{ translateY: y / 2 }, { scale: 1 - y / height }] } : { transform: [{ translateY: y * 0.42 }, { scale: 1 + (y / height) * 0.06 }] };
  });
  const haze = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [height * 0.08, height * 0.6], [0, 1], "clamp") }));
  const veil = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [height * 0.25, height * 0.85], [0, 0.85], "clamp") }));
  const front = useAnimatedStyle(() => {
    const y = scrollY.get();
    return { opacity: interpolate(y, [height * 0.5, height * 0.85], [1, 0], "clamp"), transform: [{ translateY: y > 0 ? y * 0.08 : 0 }] };
  });
  const shade = (alpha: number) => withAlpha(theme.canvas, alpha);
  return (
    <View onLayout={(event) => setColumn(event.nativeEvent.layout.width)} style={{ marginTop: -(top + 12), marginHorizontal: -16, height, justifyContent: "flex-end" }}>
      {/* The window is twice as tall as the cover, to leave room above for the stretched picture. */}
      <View style={{ position: "absolute", left: side, right: side, top: -height, height: height * 2, overflow: "hidden", pointerEvents: "none" }}>
        <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: height, height }, image]}>
          <Picture source={picture} focus={focus} style={StyleSheet.absoluteFill} />
          {theme.light !== "reduced" && (
            <Animated.View style={[StyleSheet.absoluteFill, haze]}>
              <Picture source={picture} focus={focus} blur={22} style={StyleSheet.absoluteFill} />
            </Animated.View>
          )}
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.canvas }, veil]} />
        </Animated.View>
        {/* Dark enough at the top for the bar and the tabs to be read over any picture. */}
        <View style={[{ position: "absolute", left: 0, right: 0, top: height, height }, gradient(`linear-gradient(180deg, ${shade(0.62)} 0%, ${shade(0.42)} 38%, ${shade(0.16)} 50%, ${shade(0.78)} 76%, ${shade(1)} 100%)`)]} />
      </View>
      {/* Carries the end of the cover on into the living backdrop, without a seam. */}
      <View style={[{ position: "absolute", left: side, right: side, top: height - 1, height: 150, pointerEvents: "none" }, gradient(`linear-gradient(180deg, ${shade(1)} 0%, ${shade(0.55)} 40%, ${shade(0)} 100%)`)]} />
      <Animated.View onLayout={(event) => setWords(event.nativeEvent.layout.height)} style={[{ paddingHorizontal: 16, paddingBottom: 6 }, front]}>{children}</Animated.View>
    </View>
  );
}

/** Name in the bar that appears once the one over the cover has gone. */
export function CoverTitle({ from = 170, children }: { from?: number; children: string }) {
  const { scrollY } = useScreen();
  const style = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [from, from + 60], [0, 1], "clamp") }));
  return (
    <Animated.View style={style}>
      <T variant="subheading" accessibilityRole="none" numberOfLines={1}>{children}</T>
    </Animated.View>
  );
}

/** Horizontal row that snaps to each item and bleeds to the edges of the screen. */
export function Carousel({ children, itemWidth, gap = 12, label }: { children: ReactNode; itemWidth: number; gap?: number; label: string }) {
  return <ScrollRow label={label} gap={gap} snap={itemWidth + gap}>{children}</ScrollRow>;
}

/**
 * Light that rises from the bottom edge with the keyboard and breathes while it is open. Place it behind a composer.
 * `progress` replaces the keyboard when something else can keep it lit, such as a panel.
 */
export function KeyboardGlow({ height = 260, progress: given }: { height?: number; progress?: SharedValue<number> }) {
  const theme = useTheme(), { breath, flow } = useGlowClock();
  const keyboard = useKeyboard(), progress = given ?? keyboard.progress;
  const rise = useAnimatedStyle(() => {
    const open = progress.get();
    return { opacity: open, transform: [{ translateY: (1 - open) * height * 0.6 }, { scaleY: 0.55 + open * 0.4 + open * breath.get() * 0.09 }] };
  });
  const left = useAnimatedStyle(() => {
    const turn = flow.get() * Math.PI * 2;
    return { transform: [{ translateX: Math.sin(turn) * 34 }, { scale: 0.94 + breath.get() * 0.14 }] };
  });
  const right = useAnimatedStyle(() => {
    const turn = flow.get() * Math.PI * 2;
    return { transform: [{ translateX: Math.cos(turn) * -34 }, { scale: 1.08 - breath.get() * 0.14 }] };
  });
  const line = useAnimatedStyle(() => ({ opacity: progress.get() * (0.65 + breath.get() * 0.35), transform: [{ scaleX: progress.get() }] }));
  if (!theme.glow) return null;
  const light = (color: string, wanted: number) => {
    const alpha = lightLimit(theme, color, wanted * (0.4 + theme.glow * 0.6));
    return `${withAlpha(color, alpha)} 0%, ${withAlpha(color, alpha * 0.45)} 30%, ${withAlpha(color, 0)} 68%`;
  };
  const core = mixHex(theme.accent, theme.accentAlt, 0.4);
  return (
    <Animated.View style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height, transformOrigin: "50% 100%", pointerEvents: "none" }, rise]}>
      <View style={[StyleSheet.absoluteFill, gradient(`radial-gradient(ellipse at 50% 100%, ${light(core, 0.62)})`)]} />
      <Animated.View style={[{ position: "absolute", left: "-18%", width: "78%", bottom: -height * 0.32, height: height * 0.95 }, gradient(`radial-gradient(ellipse at 50% 50%, ${light(theme.accent, 0.6)})`), left]} />
      <Animated.View style={[{ position: "absolute", right: "-18%", width: "78%", bottom: -height * 0.36, height: height * 0.95 }, gradient(`radial-gradient(ellipse at 50% 50%, ${light(theme.accentAlt, 0.5)})`), right]} />
      <Animated.View
        style={[
          { position: "absolute", left: "6%", right: "6%", bottom: 0, height: 2, borderRadius: 2, boxShadow: `0 0 ${Math.round(26 * theme.glow)}px ${withAlpha(theme.accentAlt, 0.9 * theme.glow)}` },
          gradient(`linear-gradient(90deg, ${withAlpha(theme.accent, 0)}, ${theme.accent}, ${mixHex(theme.accentAlt, "#FFFFFF", 0.5)}, ${theme.accentAlt}, ${withAlpha(theme.accentAlt, 0)})`),
          line,
        ]}
      />
    </Animated.View>
  );
}

/** Number whose digits roll to their new value. */
export function AnimatedNumber({ value, style, ...text }: { value: number } & Omit<TProps, "children">) {
  const { motion } = useTheme();
  const [shown, setShown] = useState({ value, up: true });
  if (shown.value !== value) setShown({ value, up: value > shown.value });
  const written = useFormat().number(value);
  if (!motion) return <T {...text} style={style}>{written}</T>;
  const letters = [...written];
  const { box, type } = splitStyle(style);
  return (
    <View accessible role={Platform.OS === "web" ? "img" : undefined} aria-label={written} style={[{ flexDirection: "row", justifyContent: text.align === "center" ? "center" : text.align === "right" ? "flex-end" : "flex-start" }, box]}>
      {letters.map((letter, index) => (
        // Counted from the end, so the units stay the units when the number grows.
        <Digit key={letters.length - index} {...text} letter={letter} up={shown.up} style={type} />
      ))}
    </View>
  );
}
/** Letter styles belong to each digit and the rest to the row that holds them. */
function splitStyle(style: TProps["style"]) {
  const box: Record<string, unknown> = {}, type: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(StyleSheet.flatten(style) ?? {}))
    (/^(font|line|letter|text|color|includeFont)/.test(key) ? type : box)[key] = item;
  return { box: box as ViewStyle, type: type as TextStyle };
}
type DigitProps = Omit<TProps, "children"> & { letter: string; up: boolean };
function Digit({ letter, up, ...text }: DigitProps) {
  const [roll, setRoll] = useState({ letter, before: "", turn: 0 });
  if (roll.letter !== letter) setRoll({ letter, before: roll.letter, turn: roll.turn + 1 });
  return (
    <View aria-hidden style={{ overflow: "hidden" }}>
      {roll.turn > 0 && <Rolling key={`out-${roll.turn}`} {...text} letter={roll.before} up={up} leaving />}
      {roll.turn > 0 ? <Rolling key={`in-${roll.turn}`} {...text} letter={letter} up={up} /> : <T {...text}>{letter}</T>}
    </View>
  );
}
function Rolling({ letter, up, leaving = false, ...text }: DigitProps & { leaving?: boolean }) {
  const progress = useSharedValue(0);
  useEffect(() => progress.set(withSpring(1, springs.smooth)), [progress]);
  const move = useAnimatedStyle(() => {
    const at = progress.get(), from = up ? 1 : -1;
    return {
      opacity: leaving ? Math.max(0, 1 - at * 1.4) : Math.min(1, at * 1.4),
      transform: [{ translateY: `${(leaving ? -from * at : from * (1 - at)) * 100}%` }],
    };
  });
  return (
    <Animated.View style={[leaving && { position: "absolute", left: 0, right: 0, alignItems: "center" }, move]}>
      <T {...text}>{letter}</T>
    </Animated.View>
  );
}

const useCelebration = create<{ burst: number; seen: number }>(() => ({ burst: 0, seen: 0 }));
/** Confetti and light across the screen for a milestone: a new Space, a level, a week of visits. */
export const celebrate = () => {
  haptics.success();
  useCelebration.setState((state) => ({ burst: state.burst + 1 }));
};
export function CelebrationHost() {
  const { burst, seen } = useCelebration();
  if (burst === seen) return null;
  return <Burst key={burst} onEnd={() => useCelebration.setState({ seen: burst })} />;
}

/** Seconds that a burst lasts, and the forces on each piece in points per second. */
const LIFE = 3.2, GRAVITY = 1150, DRAG = 2.1, PIECES = 40;
const scatter = (index: number, salt: number) => ((index + 1) * [0.6180339887, 0.7548776662, 0.5698402909, 0.8191725134][salt % 4] + salt * 0.21) % 1;
function Burst({ onEnd }: { onEnd: () => void }) {
  const theme = useTheme(), { width, height } = useWindowDimensions();
  const time = useSharedValue(0);
  useEffect(() => {
    const life = theme.motion ? LIFE : 1;
    time.set(withTiming(life, { duration: life * 1000, easing: Easing.linear }, (finished) => finished && scheduleOnRN(onEnd)));
    // One burst runs once from start to end.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const flash = useAnimatedStyle(() => ({ opacity: interpolate(time.get(), [0, 0.12, 0.95], [0, 0.85, 0], "clamp"), transform: [{ scale: interpolate(time.get(), [0, 0.95], [0.5, 1.5], "clamp") }] }));
  const ring = useAnimatedStyle(() => ({ opacity: interpolate(time.get(), [0, 0.08, 0.75], [0, 0.9, 0], "clamp"), transform: [{ scale: interpolate(time.get(), [0, 0.75], [0.1, 1], "clamp") }] }));
  const size = Math.max(width, height) * 0.9, middle = height * 0.42;
  const disc: ViewStyle = { position: "absolute", left: (width - size) / 2, top: middle - size / 2, width: size, height: size };
  const colors = [theme.accent, theme.accentAlt, mixHex(theme.accentAlt, "#FFFFFF", 0.6), mixHex(theme.accent, "#FFFFFF", 0.35), theme.warning];
  return (
    <View aria-hidden style={[StyleSheet.absoluteFill, { overflow: "hidden", pointerEvents: "none" }]}>
      <Animated.View style={[disc, gradient(`radial-gradient(circle at 50% 50%, ${withAlpha(mixHex(theme.accentAlt, "#FFFFFF", 0.5), 0.55)} 0%, ${withAlpha(theme.accent, 0.28)} 30%, ${withAlpha(theme.accent, 0)} 66%)`), flash]} />
      {theme.motion && (
        <>
          <Animated.View style={[disc, { borderRadius: size / 2, borderWidth: 2, borderColor: mixHex(theme.accentAlt, "#FFFFFF", 0.4) }, ring]} />
          {Array.from({ length: PIECES }, (_, index) => (
            <Piece key={index} index={index} time={time} width={width} height={height} color={colors[index % colors.length]} />
          ))}
        </>
      )}
    </View>
  );
}
/** Two cannons at the lower corners. Air slows each piece until it falls at a steady speed, turning and swaying. */
function Piece({ index, time, width, height, color }: { index: number; time: SharedValue<number>; width: number; height: number; color: string }) {
  const side = index % 2 ? 1 : -1, spin = (scatter(index, 3) - 0.5) * 1500, start = scatter(index, 2) * 0.14;
  const speedX = -side * (0.25 + scatter(index, 0) * 1.05) * Math.min(width, 900) * 1.35;
  const speedY = -(1.55 + scatter(index, 1) * 1.15) * height;
  const spark = index % 5 === 0, long = 7 + scatter(index, 2) * 7;
  const fly = useAnimatedStyle(() => {
    const t = Math.max(0, time.get() - start), slowed = (1 - Math.exp(-DRAG * t)) / DRAG, fall = GRAVITY / DRAG;
    return {
      opacity: t === 0 ? 0 : interpolate(t, [LIFE * 0.62, LIFE * 0.94], [1, 0], "clamp"),
      transform: [
        { translateX: speedX * slowed + Math.sin(t * 5 + index) * 11 * Math.min(1, t) },
        { translateY: fall * t + (speedY - fall) * slowed },
        { rotate: `${spin * slowed + index * 40}deg` },
        { rotateX: `${spark ? 0 : t * 520 + index * 30}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        { position: "absolute", left: side > 0 ? width + 4 : -12, top: height * 0.86, width: spark ? 6 : long * 0.62, height: spark ? 6 : long, borderRadius: spark ? 3 : 2, backgroundColor: color },
        spark && { boxShadow: `0 0 14px ${color}` },
        fly,
      ]}
    />
  );
}
