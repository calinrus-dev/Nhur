import { createContext, useContext, useRef, useState, type PropsWithChildren } from "react";
import { Platform, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { withAlpha } from "@nhur/ui";
import { dropClick } from "@/features/compose/sortable-grid";
import { Glass, haptics, Icon, springs, T, useTheme } from "@/ui";

const web = Platform.OS === "web";
interface Target { id: string; x: number; y: number; width: number; height: number }
interface Drag {
  over: SharedValue<string>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  targets: SharedValue<Target[]>;
  register: (id: string, view: View | null) => void;
  begin: (key: string) => void;
  cancel: () => void;
  end: (key: string, target: string, moved: boolean) => void;
}
const DragContext = createContext<Drag | null>(null);
function useDrag() {
  const drag = useContext(DragContext);
  if (!drag) throw new Error("DragArea required");
  return drag;
}
/** Things that are carried to a folder with the finger or the mouse. Holding without moving chooses them. */
export function DragArea({ label, onDrop, onHold, children }: PropsWithChildren<{ /** What is being carried. */ label: (key: string) => string; onDrop: (key: string, target: string) => void; onHold: (key: string) => void }>) {
  const theme = useTheme();
  const area = useRef<View>(null), views = useRef(new Map<string, View>());
  const [held, setHeld] = useState<string | null>(null);
  const over = useSharedValue(""), x = useSharedValue(0), y = useSharedValue(0), left = useSharedValue(0), top = useSharedValue(0), targets = useSharedValue<Target[]>([]);
  const ghost = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() - left.get() + 12 }, { translateY: y.get() - top.get() - 22 }, { scale: withSpring(over.get() ? 0.9 : 1, springs.snappy) }] }));
  const drag: Drag = {
    over, x, y, targets,
    register: (id, view) => void (view ? views.current.set(id, view) : views.current.delete(id)),
    cancel: () => setHeld(null),
    begin: (key) => {
      dropClick();
      haptics.press();
      setHeld(key);
      area.current?.measureInWindow((areaX, areaY) => {
        left.set(areaX);
        top.set(areaY);
      });
      // Where the folders are now, wherever the page has scrolled to.
      const found: Target[] = [];
      for (const [id, view] of views.current) view.measureInWindow((targetX, targetY, width, height) => {
        found.push({ id, x: targetX, y: targetY, width, height });
        targets.set([...found]);
      });
    },
    end: (key, target, moved) => {
      setHeld(null);
      if (target && target !== key) {
        haptics.success();
        onDrop(key, target);
      } else if (!moved && !web) onHold(key);
    },
  };
  return (
    <DragContext.Provider value={drag}>
      <View ref={area} collapsable={false} style={{ flex: 1 }}>
        {children}
        {held !== null && (
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, maxWidth: 240 }, ghost]}>
            <Glass overlay radius={theme.radius.md} style={{ flexDirection: "row", alignItems: "center", gap: 9, minHeight: 44, paddingHorizontal: 13 }}>
              <Icon name="move" size={16} color={theme.accentInk} />
              <T variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>{label(held)}</T>
            </Glass>
          </Animated.View>
        )}
      </View>
    </DragContext.Provider>
  );
}
export function Draggable({ id, enabled = true, children }: PropsWithChildren<{ id: string; enabled?: boolean }>) {
  const { over, x, y, targets, begin, cancel, end } = useDrag();
  const base = web ? Gesture.Pan().minDistance(9) : Gesture.Pan().activateAfterLongPress(280);
  const pan = base
    .enabled(enabled)
    .onStart((event) => {
      over.set("");
      x.set(event.absoluteX);
      y.set(event.absoluteY);
      scheduleOnRN(begin, id);
    })
    .onUpdate((event) => {
      x.set(event.absoluteX);
      y.set(event.absoluteY);
      const target = targets.get().find((item) => event.absoluteX >= item.x && event.absoluteX <= item.x + item.width && event.absoluteY >= item.y && event.absoluteY <= item.y + item.height);
      over.set(target?.id ?? "");
    })
    .onEnd((event) => {
      scheduleOnRN(end, id, over.get(), Math.abs(event.translationX) + Math.abs(event.translationY) > 12);
      over.set("");
    })
    .onFinalize((_event, finished) => {
      if (finished) return;
      over.set("");
      scheduleOnRN(cancel);
    });
  return <GestureDetector gesture={pan} touchAction="pan-y"><View collapsable={false}>{children}</View></GestureDetector>;
}
/** Place where things can be dropped. It lights up while something is over it. */
export function DropTarget({ id, radius, children }: PropsWithChildren<{ id: string; radius: number }>) {
  const theme = useTheme(), { over, register } = useDrag();
  const lit = useAnimatedStyle(() => ({ opacity: over.get() === id ? 1 : 0 }));
  return (
    <View ref={(view) => register(id, view)} collapsable={false}>
      {children}
      <Animated.View pointerEvents="none" style={[{ position: "absolute", inset: 0, borderRadius: radius, borderWidth: 2, borderColor: theme.accent, backgroundColor: withAlpha(theme.accent, 0.16) }, lit]} />
    </View>
  );
}
