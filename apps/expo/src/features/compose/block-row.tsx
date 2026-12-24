import { memo } from "react";
import { Platform, Pressable, StyleSheet, View, type GestureResponderEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { Block } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { Tick } from "@/blocks/renderer/marks";
import { Icon, useTheme } from "@/ui";
import { BlockBody, ProblemNote, useHover } from "./block-body";
import { kindInfo } from "./block-kinds";
import { isInside, useCompose, useComposer } from "./composer";
import { kindOf } from "./document";

const web = Platform.OS === "web";
/** Margin of the page, where each block has its handle. */
export const GUTTER = 28;
export interface RowDrag {
  /** Id of the block that is being moved, or empty. */
  held: SharedValue<string>;
  /** How far it is from its place, counting what the page has scrolled. */
  shift: SharedValue<number>;
  finger: SharedValue<number>;
  /** Height of the finger on the screen. */
  pointer: SharedValue<number>;
  begin: (id: string) => void;
  drop: () => void;
}
interface RowProps { id: string; drag: RowDrag }

function BlockRowView({ id, drag }: RowProps) {
  const theme = useTheme(), composer = useComposer(), { hovered, handlers } = useHover();
  const block = useCompose((s) => s.blocks[id] as Block | undefined);
  const { active, picking, picked } = useCompose((s) => ({ active: isInside(s, id), picking: s.picked.length > 0, picked: s.picked.includes(id) }));
  // Alone on the page it invites to write; later, only the empty line with the cursor explains itself.
  const alone = useCompose((s) => s.order.length === 1 || (s.order.length === 2 && s.order[1] === id));
  const { held, shift } = drag;
  const lifted = useAnimatedStyle(() =>
    held.get() === id
      ? { zIndex: 5, opacity: 0.86, transform: [{ translateY: shift.get() }, { scale: 1.015 }] }
      : { zIndex: 0, opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
  );
  if (!block) return null;
  const choose = (event: GestureResponderEvent) => ((event.nativeEvent as unknown as MouseEvent).shiftKey ? composer.pickUntil(id) : composer.togglePick(id));
  return (
    <Animated.View
      onLayout={({ nativeEvent: { layout } }) => composer.measure(id, layout.y, layout.height)}
      style={[{ paddingLeft: GUTTER, paddingRight: 16, paddingVertical: 6 }, lifted]}
      {...handlers}
    >
      <View pointerEvents="none" style={[s.wash, { borderRadius: theme.radius.sm, backgroundColor: picked ? theme.wash : active ? withAlpha(theme.ink, 0.028) : "transparent" }]} />
      <Handle block={block} active={active} strength={active ? 0.9 : hovered ? 0.6 : web ? 0 : 0.26} drag={drag} />
      <BlockBody block={block} placeholder={alone ? "Escribe, o pulsa / para elegir un bloque" : active ? "Escribe o pulsa /" : undefined} />
      <ProblemNote id={id} />
      {picking && (
        <Pressable role="checkbox" aria-checked={picked} accessibilityLabel={`Elegir ${kindInfo[kindOf(block)].label}`} onPress={choose} style={StyleSheet.absoluteFill}>
          <View style={{ position: "absolute", left: 3, top: 10 }}><Tick on={picked} /></View>
        </Pressable>
      )}
    </Animated.View>
  );
}
/** A change of order draws the whole list again, and with 200 fields that would be noticed on every Enter. */
export const BlockRow = memo(BlockRowView);

/** Touching it opens the actions of the block, dragging it moves the block. */
function Handle({ block, active, strength, drag }: { block: Block; active: boolean; strength: number; drag: RowDrag }) {
  const theme = useTheme(), composer = useComposer(), { id } = block;
  const { finger, pointer, begin, drop } = drag;
  const start = () => begin(id), open = () => composer.openPanel("menu", id);
  const base = web ? Gesture.Pan().minDistance(5) : Gesture.Pan().activateAfterLongPress(180);
  const pan = base
    .onStart((event) => {
      finger.set(0);
      pointer.set(event.absoluteY);
      scheduleOnRN(start);
    })
    .onUpdate((event) => {
      finger.set(event.translationY);
      pointer.set(event.absoluteY);
    })
    .onFinalize(() => scheduleOnRN(drop));
  const tap = Gesture.Tap().maxDistance(8).onEnd(() => scheduleOnRN(open));
  const keys = web && {
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") open();
      else if (event.key === "ArrowUp") composer.nudge(id, -1);
      else if (event.key === "ArrowDown") composer.nudge(id, 1);
      else return;
      event.preventDefault();
    },
  };
  return (
    <GestureDetector gesture={Gesture.Exclusive(pan, tap)} touchAction="none">
      <View
        accessible
        role="button"
        tabIndex={active ? 0 : -1}
        accessibilityLabel={`${kindInfo[kindOf(block)].label}, acciones`}
        accessibilityHint="Mantén pulsado y arrastra para moverlo."
        accessibilityActions={[{ name: "activate" }, { name: "up", label: "Subir" }, { name: "down", label: "Bajar" }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => (actionName === "activate" ? open() : composer.nudge(id, actionName === "up" ? -1 : 1))}
        hitSlop={{ top: 4, bottom: 4, right: 4 }}
        style={[s.handle, web && ({ cursor: "grab" } as object)]}
        {...keys}
      >
        <View style={{ opacity: strength }}><Icon name="drag" size={16} color={theme.inkMuted} /></View>
      </View>
    </GestureDetector>
  );
}
const s = StyleSheet.create({
  wash: { position: "absolute", left: 4, right: 6, top: 1, bottom: 1 },
  handle: { position: "absolute", left: 0, top: 0, width: GUTTER, height: 40, alignItems: "center", justifyContent: "center" },
});
