import { useEffect, type PropsWithChildren } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { rollExtreme, type DiceRoll } from "@nhur/domain";
import { readableInk, withAlpha } from "@nhur/ui";
import { easeOut, Glass, Halo, Icon, springs, T, useGlowClock, useTheme } from "@/ui";

const outline = (sides: number) =>
  sides === 4 ? "M20 4 L37 34 H3 Z"
    : sides === 6 ? "M9 4 H31 Q36 4 36 9 V31 Q36 36 31 36 H9 Q4 36 4 31 V9 Q4 4 9 4 Z"
      : sides === 8 ? "M20 2 L37 20 L20 38 L3 20 Z"
        : sides === 10 || sides === 12 ? "M20 2 L37 15 L31 36 H9 L3 15 Z"
          : "M20 2 L36 11 V29 L20 38 L4 29 V11 Z";
const shown = 12;

/** Result of a roll. When it has just arrived, the dice tumble before showing their value. */
export function RollCard({ roll, tint, fresh, speaker }: { roll: DiceRoll; tint?: string; fresh: boolean; speaker: string }) {
  const theme = useTheme();
  const animate = fresh && theme.motion, waiting = !roll.dice.length;
  const extreme = rollExtreme(roll);
  const ink = tint ? readableInk(tint) : theme.accentInk;
  const light = extreme === "best" ? theme.success : extreme === "worst" ? theme.danger : ink;
  const settled = 520 + Math.min(shown, roll.dice.length) * 55;
  return (
    <Glass glow={extreme === "best" ? 0.5 : 0} tint={tint} radius={theme.radius.lg} style={{ padding: 14, gap: 12, minWidth: 224, maxWidth: 330 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name="dice" size={17} color={ink} />
        <T variant="caption" tone="muted" style={{ flex: 1 }} numberOfLines={2}>
          <T variant="caption" weight="semibold" color={ink}>{speaker}</T> tira {roll.formula}
        </T>
      </View>
      {!!roll.label && <T variant="subheading">{roll.label}</T>}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {waiting
            ? <Waiting sides={roll.sides} ink={ink} />
            : roll.dice.slice(0, shown).map((value, index) => (
              <Die key={index} value={value} sides={roll.sides} ink={value === roll.sides ? theme.success : value === 1 ? theme.danger : ink} delay={animate ? index * 55 : null} />
            ))}
          {roll.dice.length > shown && <T variant="caption" tone="muted" style={{ alignSelf: "center" }}>+{roll.dice.length - shown}</T>}
          {!waiting && !!roll.modifier && (
            <T variant="subheading" tone="muted" style={{ alignSelf: "center" }}>{roll.modifier > 0 ? `+${roll.modifier}` : `−${-roll.modifier}`}</T>
          )}
        </View>
        {!waiting && (
          <Total key={roll.total} delay={animate ? settled : null}>
            {extreme && <Halo color={light} size={110} strength={0.8} />}
            <T variant="display" color={light} accessibilityLabel={`Total ${roll.total}`} style={{ fontVariant: ["tabular-nums"] }}>{roll.total}</T>
          </Total>
        )}
      </View>
      {waiting && <T variant="caption" tone="faint">Los dados están en el aire…</T>}
      {extreme && <T variant="caption" weight="semibold" color={light}>{extreme === "best" ? "Tirada perfecta" : "Pifia"}</T>}
    </Glass>
  );
}
function Total({ delay, children }: PropsWithChildren<{ delay: number | null }>) {
  const shownAt = useSharedValue(delay === null ? 1 : 0);
  useEffect(() => {
    if (delay !== null) shownAt.set(withDelay(delay, withSpring(1, springs.bouncy)));
  }, [delay, shownAt]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, shownAt.get()), transform: [{ scale: 0.4 + shownAt.get() * 0.6 }] }));
  return <Animated.View style={[{ alignItems: "center", justifyContent: "center" }, style]}>{children}</Animated.View>;
}
function Die({ value, sides, ink, delay }: { value: number; sides: number; ink: string; delay: number | null }) {
  const fall = useSharedValue(delay === null ? 1 : 0);
  useEffect(() => {
    if (delay !== null) fall.set(withDelay(delay, withTiming(1, { duration: 620, easing: easeOut })));
  }, [delay, fall]);
  const spin = (value * 137) % 2 ? 1 : -1;
  const body = useAnimatedStyle(() => {
    const left = 1 - fall.get();
    return {
      opacity: Math.min(1, fall.get() * 6),
      transform: [{ translateX: left * 34 * spin }, { translateY: -Math.abs(Math.sin(left * Math.PI * 2)) * left * 46 }, { rotate: `${left * 540 * spin}deg` }],
    };
  });
  const number = useAnimatedStyle(() => ({ opacity: fall.get() > 0.86 ? 1 : 0 }));
  return (
    <Animated.View style={[{ width: 38, height: 38, alignItems: "center", justifyContent: "center" }, body]}>
      <DieShape sides={sides} ink={ink} />
      <Animated.View style={number}>
        <T variant="label" weight="display" allowFontScaling={false} style={{ fontSize: value > 99 ? 11 : 15, lineHeight: 20, marginTop: sides === 4 ? 8 : 0 }}>{value}</T>
      </Animated.View>
    </Animated.View>
  );
}
function DieShape({ sides, ink }: { sides: number; ink: string }) {
  return (
    <View style={{ position: "absolute", inset: 0 }}>
      <Svg width={38} height={38} viewBox="0 0 40 40">
        <Path d={outline(sides)} fill={withAlpha(ink, 0.18)} stroke={ink} strokeWidth={1.6} strokeLinejoin="round" />
      </Svg>
    </View>
  );
}
function Waiting({ sides, ink }: { sides: number; ink: string }) {
  const { breath } = useGlowClock();
  const turn = useDerivedValue(() => breath.get() * 160 - 80);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Animated.View style={[{ width: 38, height: 38 }, style]}>
      <DieShape sides={sides} ink={ink} />
    </Animated.View>
  );
}
