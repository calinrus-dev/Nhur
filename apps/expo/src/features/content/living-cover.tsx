import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import type { MemberView, PictureRef } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { GlowEdge, gradient, Picture, Sweep, useGlowClock, useTheme } from "@/ui";

/** Picture that breathes slowly while a band of light crosses it. Still in Calma and with reduced motion. */
export function LivingCover({ source, focus, alive, style }: { source: PictureRef | null | undefined; focus?: number; alive: boolean; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[{ overflow: "hidden" }, style]}>
      {alive && theme.motion ? <Moving source={source} focus={focus} /> : <Picture source={source} focus={focus} style={StyleSheet.absoluteFill} />}
    </View>
  );
}
function Moving({ source, focus }: { source: PictureRef | null | undefined; focus?: number }) {
  const { breath } = useGlowClock();
  const zoom = useAnimatedStyle(() => ({ transform: [{ scale: 1.02 + breath.get() * 0.035 }] }));
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, zoom]}><Picture source={source} focus={focus} style={StyleSheet.absoluteFill} /></Animated.View>
      <Sweep />
    </>
  );
}

/** Edge that a plan adds to what its author writes: still with Glow, running with Glow Up. */
export function AuthorEdge({ plan, radius }: { plan: MemberView["plan"]; radius: number }) {
  if (plan === "free") return null;
  return <GlowEdge radius={radius} width={plan === "glow_up" ? 1.8 : 1.2} opacity={plan === "glow_up" ? 0.95 : 0.55} flow={plan === "glow_up"} />;
}
/** Light that falls from the top of a piece by a Glow Up author, behind its byline. */
export function AuthorWash({ plan, children, style }: { plan: MemberView["plan"]; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme(), power = plan === "glow_up" ? theme.glow * (theme.light === "immersive" ? 0.26 : 0.15) : 0;
  return (
    <View style={[power > 0 && gradient(`radial-gradient(ellipse at 18% 0%, ${withAlpha(theme.accent, power)} 0%, ${withAlpha(theme.accentAlt, power * 0.4)} 45%, ${withAlpha(theme.accent, 0)} 78%)`), style]}>
      {children}
    </View>
  );
}
