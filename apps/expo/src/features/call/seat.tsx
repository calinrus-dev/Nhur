import { useEffect } from "react";
import { View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import { withAlpha } from "@nhur/ui";
import { useMember } from "@/data/social/selectors";
import { DressedAvatar } from "@/features/profile/look";
import { gradient, Icon, MemberName, Press, T, useTheme } from "@/ui";

/** One person in a circle of light that beats while they talk. */
export function Seat({ userId, spaceId, size, speaking = false, muted = false, away = false, note, present = true, onPress }: {
  userId: string;
  spaceId: string | null;
  size: number;
  speaking?: boolean;
  muted?: boolean;
  away?: boolean;
  note?: string;
  /** Turns true when they come in, which is when their light arrives. */
  present?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const member = useMember(userId, spaceId);
  const beat = useSharedValue(0);
  const moves = speaking && theme.motion;
  useEffect(() => {
    if (!moves) return;
    beat.set(withRepeat(withTiming(1, { duration: 520 }), -1, true));
    return () => {
      cancelAnimation(beat);
      beat.set(0);
    };
  }, [beat, moves]);
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + beat.get() * 0.12 }], opacity: 1 - beat.get() * 0.35 }));
  const halo = useAnimatedStyle(() => ({ transform: [{ scale: 0.9 + beat.get() * 0.25 }] }));
  const status = note ?? (speaking ? "Hablando" : muted ? "En silencio" : away ? "Ausente" : "Dentro");
  const light = speaking ? 0.6 : 0.22;
  const ringSize = size + 14;
  const radius = ringSize * (theme.corners === "sharp" ? 0.16 : 0.34);
  return (
    <Press label={`${member.name}. ${status}`} onPress={onPress} style={{ width: size + 44, alignItems: "center", gap: 8 }}>
      <View style={{ width: ringSize, height: ringSize, alignItems: "center", justifyContent: "center" }}>
        <Animated.View
          style={[
            { position: "absolute", width: size * 2, height: size * 2 },
            gradient(`radial-gradient(circle at 50% 50%, ${withAlpha(theme.accent, light * theme.glow)} 0%, ${withAlpha(theme.accentAlt, light * 0.4 * theme.glow)} 40%, ${withAlpha(theme.accent, 0)} 68%)`),
            halo,
          ]}
        />
        {present && member.plan !== "free" && <Arrival size={size * 2.6} strong={member.plan === "glow_up"} />}
        {speaking && <Animated.View style={[{ position: "absolute", width: ringSize, height: ringSize, borderRadius: radius, borderWidth: 3, borderColor: theme.accent }, ring]} />}
        <DressedAvatar member={member} size={size} />
        {muted && (
          <View style={{ position: "absolute", right: 0, bottom: 0, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.line }}>
            <Icon name="micOff" size={15} color={theme.danger} />
          </View>
        )}
      </View>
      <View style={{ alignItems: "center" }}>
        <MemberName name={member.own ? "Tú" : member.name} look={member.cosmetics?.name} />
        <T variant="caption" tone={speaking ? "accent" : "muted"} numberOfLines={1}>{status}</T>
      </View>
    </Press>
  );
}

/** Flash that opens once when a subscriber comes in. */
function Arrival({ size, strong }: { size: number; strong: boolean }) {
  const theme = useTheme(), life = useSharedValue(0);
  useEffect(() => {
    if (theme.motion) life.set(withDelay(260, withTiming(1, { duration: strong ? 1300 : 850, easing: Easing.out(Easing.cubic) })));
    // They arrive once, whatever changes in the theme afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const burst = useAnimatedStyle(() => ({ opacity: life.get() === 0 ? 0 : 1 - life.get(), transform: [{ scale: 0.25 + life.get() * 0.9 }] }));
  const wave = useAnimatedStyle(() => ({ opacity: life.get() === 0 ? 0 : (1 - life.get()) * 0.9, transform: [{ scale: 0.35 + life.get() * 0.65 }] }));
  return (
    <>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", width: size, height: size }, gradient(`radial-gradient(circle at 50% 50%, ${withAlpha(theme.accentAlt, 0.95)} 0%, ${withAlpha(theme.accent, 0.45)} 35%, ${withAlpha(theme.accent, 0)} 68%)`), burst]} />
      {strong && <Animated.View pointerEvents="none" style={[{ position: "absolute", width: size, height: size, borderRadius: size / 2, borderWidth: 2.5, borderColor: theme.accentAlt }, wave]} />}
    </>
  );
}
