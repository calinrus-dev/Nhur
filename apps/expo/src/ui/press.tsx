import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, type View, type AccessibilityRole, type GestureResponderEvent, type Insets, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import type { Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { gradient } from "./gradient";
import { haptics } from "./haptics";
import { easeOut, springs } from "./motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressProps {
  children?: ReactNode;
  /** Name read by screen readers. Required when there is no visible text. */
  label?: string;
  hint?: string;
  role?: AccessibilityRole;
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  href?: Href;
  disabled?: boolean;
  selected?: boolean;
  expanded?: boolean;
  busy?: boolean;
  /** Size while pressed. 1 keeps it still, for full-width rows. */
  pressScale?: number;
  /** Only for what changes something: sending, reacting, checking in, turning a switch. Moving around stays silent. */
  haptic?: keyof typeof haptics;
  hitSlop?: number | Insets;
  style?: StyleProp<ViewStyle>;
  hoverStyle?: StyleProp<ViewStyle>;
  /** Corner radius of a surface that lights up under the finger. For the main action of a screen. */
  shine?: number;
  /** Turn off to leave it out of the Tab order, inside a group that moves with the arrow keys. */
  focusable?: boolean;
  testID?: string;
}
const SHINE = 190;
const light = gradient("radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.85) 0%, rgba(255, 255, 255, 0.35) 34%, rgba(255, 255, 255, 0) 68%)");
/** Browsers give page coordinates, and none at all when the button is pressed from the keyboard. */
function pointerX({ nativeEvent, currentTarget }: GestureResponderEvent) {
  if (Platform.OS !== "web") return nativeEvent.locationX;
  const box = (currentTarget as unknown as HTMLElement).getBoundingClientRect();
  const { pageX } = nativeEvent.touches?.[0] ?? nativeEvent;
  return pageX ? pageX - window.scrollX - box.left : box.width / 2;
}
/** Light that opens from the point of contact. */
function Shine({ radius, pressed, touchX }: { radius: number; pressed: SharedValue<number>; touchX: SharedValue<number> }) {
  const spot = useAnimatedStyle(() => ({
    opacity: Math.max(0, pressed.get() * 0.9),
    transform: [{ translateX: touchX.get() - SHINE / 2 }, { scale: 0.35 + pressed.get() * 0.95 }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderCurve: "continuous", overflow: "hidden", pointerEvents: "none" }]}>
      <Animated.View style={[{ position: "absolute", left: 0, top: "50%", width: SHINE, height: SHINE, marginTop: -SHINE / 2 }, light, spot]} />
    </Animated.View>
  );
}
/** React Native Web ignores `accessibilityState`, and each role announces its state with its own attribute. */
function stateProps(role: AccessibilityRole, state: Pick<PressProps, "disabled" | "selected" | "expanded" | "busy">): object {
  const { disabled, selected, expanded, busy } = state;
  const checkable = role === "switch" || role === "checkbox" || role === "radio";
  if (Platform.OS !== "web") return { accessibilityState: checkable ? { disabled, checked: selected, expanded, busy } : { disabled, selected, expanded, busy } };
  return {
    "aria-disabled": disabled || undefined,
    "aria-busy": busy || undefined,
    "aria-expanded": expanded,
    ...(checkable ? { "aria-checked": selected ?? false } : role === "tab" ? { "aria-selected": selected ?? false } : role === "button" ? { "aria-pressed": selected } : {}),
  };
}
/** Base of everything that can be touched: spring, haptics, hover and accessibility. */
export function Press({
  children,
  label,
  hint,
  role,
  onPress,
  onLongPress,
  href,
  disabled = false,
  selected,
  expanded,
  busy,
  pressScale = 0.955,
  haptic,
  hitSlop,
  style,
  hoverStyle,
  shine,
  focusable = true,
  testID,
}: PressProps) {
  const router = useRouter();
  const pressed = useSharedValue(0), touchX = useSharedValue(0);
  const dims = shine === undefined ? 0.14 : 0;
  const [hovered, setHovered] = useState(false);
  const node = useRef<View>(null), holds = !!onLongPress && !disabled;
  const more = useEffectEvent((event: MouseEvent) => {
    // On a touch screen the browser announces the long press this way too.
    if ((event as PointerEvent).pointerType === "touch") return;
    event.preventDefault();
    event.stopPropagation();
    onLongPress?.(event as unknown as GestureResponderEvent);
  });
  // With a mouse, what a long press opens is looked for in the right button.
  useEffect(() => {
    if (Platform.OS !== "web" || !holds) return;
    const element = node.current as unknown as HTMLElement, open = (event: MouseEvent) => more(event);
    element.addEventListener("contextmenu", open);
    return () => element.removeEventListener("contextmenu", open);
  }, [holds]);
  const motion = useAnimatedStyle(() => ({
    opacity: Math.min(1, 1 - pressed.get() * dims),
    transform: [{ scale: 1 - pressed.get() * (1 - pressScale) }],
  }));
  const kind = role ?? (href ? "link" : "button");
  return (
    <AnimatedPressable
      ref={node}
      testID={testID}
      accessibilityRole={kind}
      accessibilityLabel={label}
      accessibilityHint={hint}
      {...stateProps(kind, { disabled, selected, expanded, busy })}
      tabIndex={focusable && !disabled ? 0 : -1}
      aria-current={href && selected ? "page" : undefined}
      disabled={disabled}
      hitSlop={hitSlop}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPressIn={(event) => {
        if (shine !== undefined) touchX.set(pointerX(event));
        pressed.set(withTiming(1, { duration: 70, easing: easeOut }));
      }}
      onPressOut={() => pressed.set(withSpring(0, springs.bouncy))}
      onPress={(event) => {
        if (haptic) haptics[haptic]();
        onPress?.(event);
        if (href) router.push(href);
      }}
      onLongPress={
        onLongPress &&
        ((event) => {
          haptics.press();
          onLongPress(event);
        })
      }
      delayLongPress={280}
      style={[style, hovered && !disabled && (hoverStyle ?? { filter: "brightness(1.12)" }), disabled && { opacity: 0.45 }, disabled ? null : motion]}
    >
      {shine !== undefined && <Shine radius={shine} pressed={pressed} touchX={touchX} />}
      {children}
    </AnimatedPressable>
  );
}
