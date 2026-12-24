import { useEffect, useId } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { withAlpha } from "@nhur/ui";
import { gradient, springs, useGlowClock, useTheme } from "@/ui";
import { daysText, flameStage } from "./streaks";

const OUTER = "M24 2C27 12 40 18 40 34C40 46 33 54 24 54C15 54 8 46 8 34C8 26 13 21 15 13C18 16 20 19 21 23C24 17 25 9 24 2Z";
const INNER = "M24 27C26 33 33 36 33 43C33 49 29 53 24 53C19 53 15 49 15 43C15 38 19 36 20 32C22 33 23 35 23.5 36.5C24.5 33 24.6 30 24 27Z";
/** Small flames repeat in lists, where a moving one would only distract. */
const MOVES_FROM = 30;

/** Flame that grows and changes colour with the days in a row. `lit` is false while today's visit is missing. */
export function StreakFlame({ days, size = 44, lit = true }: { days: number; size?: number; lit?: boolean }) {
  const theme = useTheme(), { breath, flow } = useGlowClock();
  const id = `flame-${useId().replace(/[^a-z0-9]/gi, "")}`;
  const stage = flameStage(days), moves = theme.motion && size >= MOVES_FROM && days > 0;
  const jump = useSharedValue(1), last = useSharedValue(days);
  useEffect(() => {
    if (days > last.get()) jump.set(withSequence(withSpring(1.35, springs.bouncy), withSpring(1, springs.bouncy)));
    last.set(days);
  }, [days, jump, last]);
  const sway = useAnimatedStyle(() => {
    const beat = moves ? breath.get() : 0, turn = moves ? Math.sin(flow.get() * Math.PI * 6) : 0;
    return { transform: [{ scale: jump.get() }, { scaleY: 1 + beat * 0.06 }, { skewX: `${turn * 2.5}deg` }] };
  });
  const height = size * stage.scale;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={days ? `Racha de ${daysText(days)}, ${stage.name}` : "Racha por encender"} style={{ width: size, height: size, alignItems: "center", justifyContent: "flex-end" }}>
      {days > 0 && lit && theme.glow > 0 && size >= MOVES_FROM && (
        <View style={[{ position: "absolute", width: size * 1.7, height: size * 1.7, left: -size * 0.35, top: -size * 0.25, pointerEvents: "none" }, gradient(`radial-gradient(circle at 50% 50%, ${withAlpha(stage.colors[1], 0.42 * theme.glow)} 0%, ${withAlpha(stage.colors[1], 0)} 66%)`)]} />
      )}
      <Animated.View style={[{ transformOrigin: "50% 100%", opacity: lit || !days ? 1 : 0.62 }, sway]}>
        <Svg width={(height * 48) / 56} height={height} viewBox="0 0 48 56">
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={stage.colors[0]} />
              <Stop offset="1" stopColor={stage.colors[1]} />
            </LinearGradient>
          </Defs>
          <Path d={OUTER} fill={days ? `url(#${id})` : "none"} stroke={days ? "none" : stage.colors[0]} strokeWidth={3} strokeLinejoin="round" />
          {days > 0 && <Path d={INNER} fill={stage.core} fillOpacity={0.92} />}
        </Svg>
      </Animated.View>
    </View>
  );
}
