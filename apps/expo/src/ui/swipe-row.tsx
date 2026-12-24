import { useRef, type PropsWithChildren } from "react";
import { View } from "react-native";
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import ReanimatedSwipeable, { SwipeDirection, type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { haptics } from "./haptics";
import { Icon, type IconName } from "./icon";
import { Press } from "./press";
import { T } from "./text";
import { useTheme } from "./theme";

export interface SwipeChoice { icon: IconName; label: string; onPress: () => void }
/**
 * Row that follows the finger. Towards the right there is only one thing to do, and letting go does it.
 * Towards the left it uncovers buttons. Whatever it offers has to be in a button or a menu of the row too.
 */
export function SwipeRow({ onRight, left = [], children }: PropsWithChildren<{ onRight?: SwipeChoice; left?: SwipeChoice[] }>) {
  const row = useRef<SwipeableMethods>(null);
  return (
    <ReanimatedSwipeable
      ref={row}
      friction={1.6}
      leftThreshold={64}
      rightThreshold={56}
      overshootLeft={false}
      overshootRight={false}
      renderLeftActions={onRight ? (progress) => <Hint progress={progress} {...onRight} /> : undefined}
      onSwipeableWillOpen={(side) => {
        // The name of the side is the one the row moves to.
        if (side !== SwipeDirection.RIGHT || !onRight) return;
        row.current?.close();
        haptics.success();
        onRight.onPress();
      }}
      renderRightActions={left.length ? (progress, _translation, methods) => (
        // Behind the row until it slides. The menu of the row says the same to the keyboard and to screen readers.
        <View aria-hidden style={{ flexDirection: "row", gap: 8, paddingLeft: 10, paddingRight: 6, alignItems: "center" }}>
          {left.map((choice) => <Action key={choice.label} progress={progress} {...choice} onPress={() => { methods.close(); choice.onPress(); }} />)}
        </View>
      ) : undefined}
    >
      {children}
    </ReanimatedSwipeable>
  );
}
function useGrow(progress: SharedValue<number>) {
  return useAnimatedStyle(() => {
    const amount = interpolate(progress.get(), [0.2, 1], [0, 1], "clamp");
    return { opacity: amount, transform: [{ scale: 0.6 + amount * 0.4 }] };
  });
}
function Hint({ progress, icon, label }: SwipeChoice & { progress: SharedValue<number> }) {
  const theme = useTheme(), grow = useGrow(progress);
  return (
    <View style={{ minWidth: 92, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[{ alignItems: "center", gap: 4 }, grow]}>
        <Icon name={icon} size={22} color={theme.success} strokeWidth={2.3} />
        <T variant="caption" weight="semibold" tone="success">{label}</T>
      </Animated.View>
    </View>
  );
}
function Action({ progress, icon, label, onPress }: SwipeChoice & { progress: SharedValue<number> }) {
  const theme = useTheme(), grow = useGrow(progress);
  return (
    <Animated.View style={grow}>
      <Press
        label={label}
        haptic="select"
        focusable={false}
        onPress={onPress}
        style={{ minWidth: 70, minHeight: 60, paddingHorizontal: 8, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: theme.radius.md, backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.line }}
      >
        <Icon name={icon} size={20} color={theme.ink} />
        <T variant="caption">{label}</T>
      </Press>
    </Animated.View>
  );
}
