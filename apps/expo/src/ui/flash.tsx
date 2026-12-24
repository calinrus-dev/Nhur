import { useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import { useTheme } from "./theme";

/** Light that comes and goes over what a link points to. Fills its parent. A new `key` lights it again. */
export function FlashLight() {
  const theme = useTheme(), light = useSharedValue(0);
  useEffect(() => {
    light.set(withDelay(120, withSequence(withTiming(1, { duration: 220 }), withDelay(1400, withTiming(0, { duration: 700 })))));
  }, [light]);
  const style = useAnimatedStyle(() => ({ opacity: light.get() }));
  return <Animated.View aria-hidden style={[StyleSheet.absoluteFill, { pointerEvents: "none", borderRadius: theme.radius.md, backgroundColor: theme.washStrong }, style]} />;
}
