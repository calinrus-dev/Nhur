import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { withAlpha } from "@nhur/ui";
import { useSocialSelector } from "@/features/social/social-context";
import { gradient, Icon, Press, springs, T, useTheme } from "@/ui";

const rays = Array.from({ length: 9 }, (_, index) => (index / 9) * Math.PI * 2);

/** Heart with its counter. Giving a like bursts into light, wider with a plan; taking it back is quiet. */
export function LikeButton({ liked, count, onToggle, what, size = "md" }: {
  liked: boolean;
  count: number;
  onToggle: (on: boolean) => void;
  /** Completes the name for screen readers: "esta Entrada". */
  what: string;
  size?: "sm" | "md";
}) {
  const theme = useTheme();
  const [burst, setBurst] = useState(0);
  const power = useSocialSelector((s) => ({ free: 1, glow: 1.4, glow_up: 2 })[s.economy?.plan ?? "free"]);
  const beat = useSharedValue(1);
  const heart = useAnimatedStyle(() => ({ transform: [{ scale: beat.get() }] }));
  const icon = size === "sm" ? 16 : 21;
  return (
    <Press
      label={`${liked ? "Quitar me gusta de" : "Me gusta"} ${what}${count ? `. ${count}` : ""}`}
      selected={liked}
      haptic={liked ? "tap" : "press"}
      hitSlop={size === "sm" ? 10 : 4}
      pressScale={0.9}
      onPress={() => {
        if (!liked) {
          beat.set(withSequence(withTiming(0.7, { duration: 80 }), withSpring(1, springs.bouncy)));
          if (theme.motion) setBurst((current) => current + 1);
        }
        onToggle(!liked);
      }}
      style={{ minHeight: size === "sm" ? 28 : 44, minWidth: size === "sm" ? 28 : 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: size === "sm" ? 5 : 7, paddingHorizontal: size === "sm" ? 2 : 8 }}
    >
      <View style={{ width: icon, height: icon }}>
        {burst > 0 && <Burst key={burst} onEnd={() => setBurst(0)} size={(size === "sm" ? 26 : 40) * power} />}
        <Animated.View style={heart}>
          <Icon name="heart" size={icon} color={liked ? theme.danger : theme.inkMuted} filled={liked} />
        </Animated.View>
      </View>
      {count > 0 && <T variant={size === "sm" ? "caption" : "label"} tone={liked ? "danger" : "muted"}>{count.toLocaleString("es-ES")}</T>}
    </Press>
  );
}
function Burst({ size, onEnd }: { size: number; onEnd: () => void }) {
  const theme = useTheme();
  const life = useSharedValue(0);
  useEffect(() => {
    life.set(withTiming(1, { duration: 620, easing: Easing.out(Easing.cubic) }, (finished) => finished && scheduleOnRN(onEnd)));
    // A burst lives once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const flash = useAnimatedStyle(() => ({ opacity: 1 - life.get(), transform: [{ scale: 0.3 + life.get() * 1.5 }] }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", overflow: "visible" }]}>
      <Animated.View style={[{ position: "absolute", width: size, height: size }, gradient(`radial-gradient(circle at 50% 50%, ${withAlpha(theme.danger, 0.75)} 0%, ${withAlpha(theme.danger, 0)} 68%)`), flash]} />
      {rays.map((angle, index) => (
        <Spark key={angle} angle={angle} life={life} reach={size * (index % 2 ? 0.62 : 0.8)} color={index % 3 === 0 ? theme.danger : index % 3 === 1 ? theme.accent : theme.accentAlt} />
      ))}
    </View>
  );
}
function Spark({ angle, life, reach, color }: { angle: number; life: SharedValue<number>; reach: number; color: string }) {
  const flight = useAnimatedStyle(() => {
    const t = life.get();
    return {
      opacity: t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4,
      transform: [{ translateX: Math.cos(angle) * reach * t }, { translateY: Math.sin(angle) * reach * t + t * t * 5 }, { scale: 1 - t * 0.6 }],
    };
  });
  return <Animated.View style={[{ position: "absolute", width: 5, height: 5, borderRadius: 3, backgroundColor: color }, flight]} />;
}
