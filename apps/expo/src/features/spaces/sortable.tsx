import { useLayoutEffect, type ReactNode } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { haptics, Icon, springs, useTheme } from "@/ui";

interface Drag { active: SharedValue<number>; offset: SharedValue<number> }
/** Rows of one height that change places by dragging their handle. Screen readers move them with actions. */
export function SortableList<T extends { id: string }>({
  items,
  rowHeight,
  onMove,
  nameOf,
  children,
}: {
  items: T[];
  rowHeight: number;
  onMove: (from: number, to: number) => void;
  nameOf: (item: T) => string;
  children: (item: T, handle: ReactNode) => ReactNode;
}) {
  const active = useSharedValue(-1), offset = useSharedValue(0);
  const order = items.map((item) => item.id).join(" ");
  // The rows are already in their new places: drop the shift in the same frame.
  useLayoutEffect(() => {
    active.set(-1);
    offset.set(0);
  }, [active, offset, order]);
  return (
    <View>
      {items.map((item, index) => (
        <SortableRow key={item.id} index={index} count={items.length} height={rowHeight} drag={{ active, offset }} onMove={onMove} name={nameOf(item)}>
          {(handle) => children(item, handle)}
        </SortableRow>
      ))}
    </View>
  );
}
function SortableRow({ index, count, height, drag, onMove, name, children }: { index: number; count: number; height: number; drag: Drag; onMove: (from: number, to: number) => void; name: string; children: (handle: ReactNode) => ReactNode }) {
  const theme = useTheme(), { active, offset } = drag;
  const target = (from: number, distance: number) => {
    "worklet";
    return Math.min(count - 1, Math.max(0, Math.round(from + distance / height)));
  };
  const style = useAnimatedStyle(() => {
    const from = active.get();
    if (from < 0) return { zIndex: 0, transform: [{ translateY: 0 }, { scale: 1 }] };
    if (from === index) return { zIndex: 2, transform: [{ translateY: offset.get() }, { scale: 1.03 }] };
    const to = target(from, offset.get());
    const shift = from < index && index <= to ? -height : to <= index && index < from ? height : 0;
    return { zIndex: 0, transform: [{ translateY: withSpring(shift, springs.smooth) }, { scale: 1 }] };
  });
  const lifted = () => haptics.press();
  const pan = Gesture.Pan()
    .activeOffsetY([-2, 2])
    .onStart(() => {
      active.set(index);
      scheduleOnRN(lifted);
    })
    .onUpdate((event) => {
      offset.set(Math.min((count - 1 - index) * height, Math.max(-index * height, event.translationY)));
    })
    .onEnd(() => {
      const to = target(index, offset.get());
      offset.set(
        withSpring((to - index) * height, springs.snappy, (finished) => {
          if (!finished) return;
          if (to === index) active.set(-1);
          else scheduleOnRN(onMove, index, to);
        }),
      );
    });
  const handle = (
    <GestureDetector gesture={pan} touchAction="none">
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`Orden de ${name}`}
        accessibilityValue={{ text: `${index + 1} de ${count}` }}
        accessibilityActions={[{ name: "decrement", label: "Subir" }, { name: "increment", label: "Bajar" }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const to = index + (nativeEvent.actionName === "increment" ? 1 : -1);
          if (to >= 0 && to < count) onMove(index, to);
        }}
        style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}
      >
        <Icon name="drag" size={20} color={theme.inkFaint} />
      </View>
    </GestureDetector>
  );
  return <Animated.View style={[{ height }, style]}>{children(handle)}</Animated.View>;
}
export const moved = <T,>(items: T[], from: number, to: number) => {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};
