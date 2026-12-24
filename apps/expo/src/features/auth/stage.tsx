import type { PropsWithChildren } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Head from "expo-router/head";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, { type CSSStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ViewStyle } from "react-native";
import { withAlpha } from "@nhur/ui";
import { Brand } from "@/components/brand";
import { useViewportWidth } from "@/hooks/use-viewport-width";
import { Backdrop, Glass, gradient, Picture, Reveal, T, ThemeScope, useTheme } from "@/ui";

const sway = (seconds: number, y: number, tilt: string): CSSStyle<ViewStyle> => ({
  animationName: {
    from: { transform: [{ translateY: 0 }, { rotate: tilt }] },
    to: { transform: [{ translateY: y }, { rotate: tilt }] },
  } as never,
  animationDuration: `${seconds}s`,
  animationTimingFunction: "ease-in-out",
  animationIterationCount: "infinite",
  animationDirection: "alternate",
});
const worlds = [
  { art: "asset:dragon", name: "Rol y aventuras", hint: "Personajes, campañas, historias", at: { left: "4%", top: "12%" }, tilt: "-6deg", y: -16, seconds: 5.5 },
  { art: "asset:valley", name: "Pixel art", hint: "Procesos y paletas", at: { right: "2%", top: "34%" }, tilt: "5deg", y: 18, seconds: 6.5 },
  { art: "asset:planet", name: "Otros mundos", hint: "Los que faltan por crear", at: { left: "13%", bottom: "9%" }, tilt: "-2deg", y: -12, seconds: 7.5 },
] as const;

/** Stage of the access screens: worlds floating behind, one glass panel in front. */
export function AuthStage({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <ThemeScope override={{ accent: "#8B5CF6", accentAlt: "#22D3EE", backdrop: "aurora", glow: 0.9, glass: "heavy" }}>
      <Head>
        <title>{`${title} · Nhur`}</title>
      </Head>
      <Stage>{children}</Stage>
    </ThemeScope>
  );
}
function Stage({ children }: PropsWithChildren) {
  const theme = useTheme(), insets = useSafeAreaInsets(), wide = useViewportWidth() >= 980, { height } = useWindowDimensions();
  const panel = (
    <Reveal index={1}>
      <Glass overlay radius={theme.radius.xl} glow={0.25} style={{ padding: wide ? 30 : 22, gap: 16 }}>
        {children}
      </Glass>
    </Reveal>
  );
  return (
    <View role="main" style={{ flex: 1 }}>
      <Backdrop />
      {wide ? (
        <View style={{ flex: 1, flexDirection: "row", width: "100%", maxWidth: 1280, alignSelf: "center" }}>
          <View style={{ flex: 1.25 }}>
            <Worlds />
          </View>
          <View style={{ flex: 1, justifyContent: "center", padding: 40, gap: 26, maxWidth: 520 }}>
            <Reveal style={{ gap: 14 }}>
              <Brand size={38} />
              <T variant="display">Tus pasiones tienen un lugar.</T>
            </Reveal>
            {panel}
          </View>
        </View>
      ) : (
        <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 16 }}>
          <View style={{ flex: 1, minHeight: Math.min(320, height * 0.38), justifyContent: "flex-end" }}>
            <Picture source="asset:planet" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha(theme.canvas, 0.15)} 0%, ${withAlpha(theme.canvas, 0.35)} 45%, ${theme.canvas} 100%)`)]} />
            <Reveal style={{ paddingHorizontal: 22, paddingBottom: 20, gap: 10 }}>
              <Brand size={34} />
              <T variant="display">Tus pasiones tienen un lugar.</T>
            </Reveal>
          </View>
          <View style={{ paddingHorizontal: 14, width: "100%", maxWidth: 520, alignSelf: "center" }}>{panel}</View>
        </KeyboardAwareScrollView>
      )}
    </View>
  );
}
function Worlds() {
  const theme = useTheme();
  return worlds.map((world, index) => (
    <Reveal key={world.name} index={index + 1} style={{ position: "absolute", width: "58%", maxWidth: 380, ...world.at }}>
      <Animated.View style={theme.motion ? sway(world.seconds, world.y, world.tilt) : { transform: [{ rotate: world.tilt }] }}>
        <Glass radius={theme.radius.xl} glow={0.35} style={{ padding: 8 }}>
          <Picture source={world.art} style={{ height: 170, borderRadius: theme.radius.lg }} />
          <View style={{ padding: 12, gap: 2 }}>
            <T variant="subheading">{world.name}</T>
            <T variant="caption" tone="muted">{world.hint}</T>
          </View>
        </Glass>
      </Animated.View>
    </Reveal>
  ));
}
