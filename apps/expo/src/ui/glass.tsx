import { createContext, useContext, type PropsWithChildren, type RefObject } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { BlurTargetView, BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable } from "expo-glass-effect";
import { create } from "zustand";
import { withAlpha, type GlowTheme } from "@nhur/ui";
import { RunningEdge, Specular } from "./glow";
import { gradient } from "./gradient";
import { useTheme } from "./theme";

type Target = RefObject<View | null>;
/** View that Android blurs: the content of the screen for its bars, the visible screen for floating layers and nothing inside that content. */
export const GlassTargetContext = createContext<Target | "stage" | null>("stage");
export const useGlassStage = create<{ target: Target | null }>(() => ({ target: null }));

/**
 * What the glass drawn over it blurs. Glass inside it stays dense on Android: a view that blurs one of its own parents
 * draws itself without end and takes the app down.
 */
export function GlassTarget({ target, style, children }: PropsWithChildren<{ target: Target; style?: StyleProp<ViewStyle> }>) {
  return (
    <GlassTargetContext.Provider value={null}>
      <BlurTargetView ref={target} style={style}>{children}</BlurTargetView>
    </GlassTargetContext.Provider>
  );
}

export const glowShadow = (theme: GlowTheme, amount: number, color = theme.accent) => {
  if (amount * theme.glow <= 0) return "";
  const reach = theme.light === "immersive" ? 1.7 : 1;
  return `0 0 ${Math.round((14 + amount * 22) * reach)}px ${withAlpha(color, 0.42 * amount * theme.glow)}, 0 8px ${Math.round((24 + amount * 26) * reach)}px ${withAlpha(color, 0.24 * amount * theme.glow)}`;
};
const lift = (theme: GlowTheme) => `0 14px 38px rgba(0, 0, 0, ${theme.scheme === "dark" ? 0.42 : 0.16}), 0 2px 8px rgba(0, 0, 0, ${theme.scheme === "dark" ? 0.24 : 0.07})`;

const liquid = Platform.OS === "ios" && isGlassEffectAPIAvailable();
/** Blur needs Android 12. Before it, overlays use a denser fill instead. */
const supportsBlur = Platform.OS !== "android" || Number(Platform.Version) >= 31;
/** Only Android needs to be told what is behind. The others find it on their own, also inside the content. */
function useCanBlur() {
  const target = useContext(GlassTargetContext);
  return supportsBlur && (Platform.OS !== "android" || target !== null);
}
/** Static noise that keeps large blurred areas from looking like plastic. Browsers cache the tile once. */
const grain =
  Platform.OS === "web"
    ? ({
        backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .5 0"/></filter><rect width="140" height="140" filter="url(#n)"/></svg>',
        )}")`,
        opacity: 0.045,
      } as ViewStyle)
    : null;

export interface GlassProps extends ViewProps {
  /**
   * Floats over scrolling content, so it blurs what is behind.
   * Leave it off for cards: they sit on a smooth backdrop and a blur would cost without being seen.
   */
  overlay?: boolean;
  radius?: number;
  /** Halo strength from 0 to 1. */
  glow?: number;
  tint?: string;
  border?: boolean;
  /** Opaque material for long text. */
  solid?: boolean;
  /** Light that runs along the edge. By default on every edge in immersive mode. */
  lit?: boolean;
  /**
   * 0 hides the material and 1 shows it, for bars that appear with the scroll. Do not fade a parent instead:
   * browsers only blur what is inside the closest ancestor with opacity, filter or mask, so the blur would vanish.
   */
  presence?: SharedValue<number>;
  style?: StyleProp<ViewStyle>;
}
/** The material of the app: tinted fill, light from above, fine edge and an optional halo. */
export function Glass({ overlay = false, radius, glow = 0, tint, border = true, solid = false, lit, presence, style, children, ...props }: PropsWithChildren<GlassProps>) {
  const theme = useTheme(), canBlur = useCanBlur();
  const borderRadius = radius ?? theme.radius.lg;
  const shape: ViewStyle = { borderRadius, borderCurve: "continuous" };
  const blurred = overlay && !solid && theme.glassBlur > 0;
  const shadow = [glowShadow(theme, glow, tint), overlay ? lift(theme) : ""].filter(Boolean).join(", ");
  // The system glass draws its own light and edge. Bars without an edge fade in, and it cannot be faded.
  const system = liquid && blurred && border;
  const edged = lit ?? (border && theme.light === "immersive");
  const fill = solid ? theme.raised : !overlay ? theme.glassFill : blurred && !canBlur ? withAlpha(theme.raised, 0.95) : theme.glassOverlay;
  return (
    <View {...props} style={[shape, shadow ? { boxShadow: shadow } : null, style]}>
      {system ? (
        <GlassView glassEffectStyle="regular" colorScheme={theme.scheme} tintColor={tint ? withAlpha(tint, 0.3) : theme.glassOverlay} style={[StyleSheet.absoluteFill, shape, s.still]} />
      ) : (
        <>
          <View style={[StyleSheet.absoluteFill, shape, s.clip]}>
            {blurred && canBlur && <Blur theme={theme} presence={presence} />}
            <Layer presence={presence}>
              {!overlay && !solid && <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.glassBody }]} />}
              <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
              {!!tint && <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(tint, 0.14) }]} />}
              <Sheen theme={theme} />
              {theme.light === "immersive" && theme.effects.glass && <Specular />}
              {blurred && grain && <View style={[StyleSheet.absoluteFill, grain]} />}
            </Layer>
          </View>
          {border && <View style={[StyleSheet.absoluteFill, shape, s.still, { borderWidth: 1, borderColor: theme.line, borderTopColor: theme.edge }]} />}
          {edged && <RunningEdge radius={borderRadius} />}
        </>
      )}
      {children}
    </View>
  );
}
function Layer({ presence, style, children }: PropsWithChildren<{ presence?: SharedValue<number>; style?: StyleProp<ViewStyle> }>) {
  return presence ? <Fading presence={presence} style={style}>{children}</Fading> : <View style={[StyleSheet.absoluteFill, style]}>{children}</View>;
}
function Fading({ presence, style, children }: PropsWithChildren<{ presence: SharedValue<number>; style?: StyleProp<ViewStyle> }>) {
  const fade = useAnimatedStyle(() => ({ opacity: presence.get() }));
  return <Animated.View style={[StyleSheet.absoluteFill, style, fade]}>{children}</Animated.View>;
}
/** The whole screen going dark behind something that asks for attention, and out of focus where the device and the theme can. */
export function Dim() {
  const theme = useTheme(), canBlur = useCanBlur();
  return (
    <View style={StyleSheet.absoluteFill}>
      {theme.glassBlur > 0 && canBlur && <Blur theme={theme} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }]} />
    </View>
  );
}
/** The canvas rising from an edge of the screen, so what passes behind a floating bar goes out before reaching it. */
export function Veil({ height, edge = "bottom" }: { height: number; edge?: "top" | "bottom" }) {
  const theme = useTheme();
  const shade = (alpha: number) => withAlpha(theme.canvas, alpha);
  return (
    <View
      aria-hidden
      style={[{ position: "absolute", left: 0, right: 0, height, pointerEvents: "none" }, edge === "bottom" ? { bottom: 0 } : { top: 0 }, gradient(`linear-gradient(${edge === "bottom" ? 180 : 0}deg, ${shade(0)} 0%, ${shade(0.5)} 30%, ${shade(0.88)} 62%, ${shade(0.98)} 100%)`)]}
    />
  );
}
/** Light on the surface. The thicker the glass, the more it bends: `heavy` adds a diagonal reflection and light from below. */
function Sheen({ theme }: { theme: GlowTheme }) {
  if (theme.glass === "none") return null;
  const clear = "rgba(255, 255, 255, 0)";
  const strong = theme.scheme === "dark" ? 0.07 : 0.3;
  const top = `linear-gradient(180deg, ${theme.glassHighlight} 0%, ${clear} ${theme.glass === "subtle" ? 30 : 46}%)`;
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        gradient(
          theme.glass === "heavy"
            ? `${top}, linear-gradient(118deg, ${clear} 24%, rgba(255, 255, 255, ${strong}) 37%, ${clear} 50%), linear-gradient(0deg, ${withAlpha(theme.accentAlt, 0.1)} 0%, ${withAlpha(theme.accentAlt, 0)} 34%)`
            : top,
        ),
      ]}
    />
  );
}
function Blur({ theme, presence }: { theme: GlowTheme; presence?: SharedValue<number> }) {
  const screenTarget = useContext(GlassTargetContext);
  const stageTarget = useGlassStage((stage) => stage.target);
  if (Platform.OS === "web") {
    const filter = `blur(${Math.round(theme.glassBlur * 0.34)}px) saturate(${theme.glass === "heavy" ? 160 : 135}%)`;
    return <Layer presence={presence} style={{ backdropFilter: filter, WebkitBackdropFilter: filter } as ViewStyle} />;
  }
  return (
    <Layer presence={presence}>
      <BlurView
        blurTarget={(screenTarget === "stage" ? stageTarget : screenTarget) ?? undefined}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={theme.glassBlur}
        tint={theme.scheme}
        style={StyleSheet.absoluteFill}
      />
    </Layer>
  );
}
const s = StyleSheet.create({
  still: { pointerEvents: "none" },
  clip: { pointerEvents: "none", overflow: "hidden" },
});
