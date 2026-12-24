import { useLayoutEffect, useState, type ReactNode } from "react";
import { Platform, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { haptics, springs } from "@/ui";

/** A browser ends a drag with a click on what was carried, and that would open it. */
export function dropClick() {
  if (Platform.OS !== "web") return;
  const stop = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
    forget();
  };
  const forget = () => {
    window.removeEventListener("click", stop, true);
    window.removeEventListener("pointerdown", forget, true);
  };
  window.addEventListener("click", stop, true);
  window.addEventListener("pointerdown", forget, true);
}
interface Hold { active: SharedValue<number>; over: SharedValue<number>; x: SharedValue<number>; y: SharedValue<number> }
/** Square tiles that change places while one is dragged. Holding is needed on touch, so the page can still scroll. */
export function SortableGrid<T>({ items, keyOf, columns, gap = 6, onMove, children, tail }: {
  items: T[];
  keyOf: (item: T) => string;
  columns: number;
  gap?: number;
  onMove: (from: number, to: number) => void;
  children: (item: T, index: number) => ReactNode;
  /** Tile after the last one. */
  tail?: ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const active = useSharedValue(-1), over = useSharedValue(-1), x = useSharedValue(0), y = useSharedValue(0);
  const order = items.map(keyOf).join(" ");
  // The tiles are already in their new places: drop the shift in the same frame.
  useLayoutEffect(() => {
    active.set(-1);
    over.set(-1);
    x.set(0);
    y.set(0);
  }, [active, order, over, x, y]);
  const size = Math.max(0, Math.floor((width - gap * (columns - 1)) / columns)), cell = size + gap;
  const total = items.length + (tail ? 1 : 0);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height: size ? Math.ceil(total / columns) * cell - gap : undefined }}>
      {size > 0 && items.map((item, index) => (
        <Tile key={keyOf(item)} index={index} count={items.length} columns={columns} size={size} cell={cell} hold={{ active, over, x, y }} onMove={onMove}>
          {children(item, index)}
        </Tile>
      ))}
      {size > 0 && !!tail && (
        <View style={{ position: "absolute", left: (items.length % columns) * cell, top: Math.floor(items.length / columns) * cell, width: size, height: size }}>{tail}</View>
      )}
    </View>
  );
}
function Tile({ index, count, columns, size, cell, hold, onMove, children }: { index: number; count: number; columns: number; size: number; cell: number; hold: Hold; onMove: (from: number, to: number) => void; children: ReactNode }) {
  const { active, over, x, y } = hold;
  const column = index % columns, row = Math.floor(index / columns);
  const style = useAnimatedStyle(() => {
    const from = active.get(), to = over.get();
    if (from < 0) return { zIndex: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    if (from === index) return { zIndex: 2, transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: 1.06 }] };
    const place = from < index && index <= to ? index - 1 : to <= index && index < from ? index + 1 : index;
    return {
      zIndex: 0,
      transform: [
        { translateX: withSpring(((place % columns) - column) * cell, springs.smooth) },
        { translateY: withSpring((Math.floor(place / columns) - row) * cell, springs.smooth) },
        { scale: 1 },
      ],
    };
  });
  const lifted = () => {
    dropClick();
    haptics.press();
  };
  const base = Platform.OS === "web" ? Gesture.Pan().minDistance(6) : Gesture.Pan().activateAfterLongPress(220);
  const pan = base
    .onStart(() => {
      active.set(index);
      over.set(index);
      scheduleOnRN(lifted);
    })
    .onUpdate((event) => {
      x.set(event.translationX);
      y.set(event.translationY);
      const toColumn = Math.min(columns - 1, Math.max(0, Math.round(column + event.translationX / cell)));
      const toRow = Math.max(0, Math.round(row + event.translationY / cell));
      over.set(Math.min(count - 1, toRow * columns + toColumn));
    })
    .onFinalize(() => {
      if (active.get() !== index) return;
      const to = over.get();
      x.set(withSpring(((to % columns) - column) * cell, springs.snappy));
      y.set(
        withSpring((Math.floor(to / columns) - row) * cell, springs.snappy, (finished) => {
          if (!finished) return;
          if (to === index) active.set(-1);
          else scheduleOnRN(onMove, index, to);
        }),
      );
    });
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ position: "absolute", left: column * cell, top: row * cell, width: size, height: size }, style]}>{children}</Animated.View>
    </GestureDetector>
  );
}
