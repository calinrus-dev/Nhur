import { Children, isValidElement, useEffect, useEffectEvent, useRef, useState, type PropsWithChildren } from "react";
import { Platform, ScrollView, View, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from "react-native-reanimated";
import { withAlpha } from "@nhur/ui";
import { gradient, mark } from "./gradient";
import { durations } from "./motion";
import { useTheme } from "./theme";

const web = Platform.OS === "web", android = Platform.OS === "android";
/** Width of the fade at an edge with more content behind. */
const FADE = 34;
const chosen = '[aria-selected="true"], [aria-pressed="true"], [aria-checked="true"], [aria-current="page"]';

/** Dragging with the mouse and the wheel. Browsers only bring touch and the sideways wheel. */
function followPointer(node: HTMLElement, snap?: number) {
  const events = new AbortController(), { signal } = events;
  let start: { x: number; left: number } | null = null, dragging = false, last = { x: 0, at: 0 }, speed = 0;
  // A page that scrolls under a still pointer must not get stuck here: the row takes the wheel only once the pointer moves over it.
  let aimed = false;
  const room = () => node.scrollWidth - node.clientWidth;
  node.addEventListener("pointermove", (event) => {
    if (event.movementX || event.movementY) aimed = true;
  }, { signal });
  node.addEventListener("pointerleave", () => (aimed = false), { signal });
  node.addEventListener("wheel", (event) => {
    const turn = event.deltaMode === 1 ? event.deltaY * 24 : event.deltaY;
    if (!aimed || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    if (turn > 0 ? node.scrollLeft >= room() - 1 : node.scrollLeft <= 0) return;
    event.preventDefault();
    node.style.scrollSnapType = "none";
    node.scrollLeft += turn;
  }, { signal, passive: false });
  node.addEventListener("dragstart", (event) => event.preventDefault(), { signal });
  node.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || room() <= 0) return;
    if ((event.target as HTMLElement).closest('input, textarea, [role="slider"]')) return;
    start = { x: event.clientX, left: node.scrollLeft };
    last = { x: event.clientX, at: event.timeStamp };
    speed = 0;
  }, { signal });
  window.addEventListener("pointermove", (event) => {
    if (!start) return;
    const moved = event.clientX - start.x;
    if (!dragging && Math.abs(moved) < 6) return;
    if (!dragging) {
      dragging = true;
      node.style.scrollSnapType = "none";
      node.style.cursor = "grabbing";
    }
    speed = (event.clientX - last.x) / Math.max(1, event.timeStamp - last.at);
    last = { x: event.clientX, at: event.timeStamp };
    node.scrollLeft = start.left - moved;
  }, { signal });
  const release = (event: PointerEvent) => {
    if (dragging) {
      const thrown = event.timeStamp - last.at < 60 ? speed * 220 : 0;
      const rest = node.scrollLeft - thrown;
      node.scrollTo({ left: snap ? Math.round(rest / snap) * snap : rest, behavior: "smooth" });
      node.style.cursor = "";
      // Letting go over a card is the end of the gesture, not a touch on it.
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    }
    start = null;
    dragging = false;
  };
  window.addEventListener("pointerup", release, { signal });
  window.addEventListener("pointercancel", release, { signal });
  return () => events.abort();
}

export interface ScrollRowProps {
  label: string;
  gap?: number;
  /** Padding of the container that the row has to cross to reach the edge. */
  bleed?: number;
  /** Distance between the starts of two items, to stop at each one. */
  snap?: number;
  /** Place of the chosen item when it is not a direct child with `selected`. The row brings it to the centre. */
  focus?: { x: number; width: number } | null;
  /** Colour behind the row, for the fade on phones. The canvas when missing. */
  behind?: string;
}
/** Horizontal row that fades at the edges instead of cutting its content, and keeps the chosen item in view. */
export function ScrollRow({ children, label, gap = 8, bleed = 16, snap, focus, behind }: PropsWithChildren<ScrollRowProps>) {
  const scroller = useRef<ScrollView>(null);
  const [frame, setFrame] = useState(0), [content, setContent] = useState(0);
  const [more, setMore] = useState({ start: false, end: true });
  const overflows = frame > 0 && content > frame + 2;
  const start = overflows && more.start, end = overflows && more.end;

  useEffect(() => (web ? followPointer(scroller.current!.getScrollableNode() as HTMLElement, snap) : undefined), [snap]);

  // On phones each child is measured, because the row does not know where they are.
  const items = web || focus !== undefined ? null : Children.toArray(children);
  const index = items?.findIndex((item) => isValidElement<{ selected?: boolean }>(item) && item.props.selected) ?? -1;
  const [places, setPlaces] = useState<Record<number, { x: number; width: number }>>({});
  const target = focus ?? places[index];
  const seen = useRef<Element | null>(null), settled = useRef(false);
  const centre = useEffectEvent((x: number, width: number) => {
    scroller.current?.scrollTo({ x: Math.max(0, x - (frame - width) / 2), animated: settled.current });
    settled.current = true;
  });
  const x = target?.x, width = target?.width;
  useEffect(() => {
    if (overflows && x !== undefined && width) centre(x, width);
  }, [overflows, x, width]);
  // Browsers can be asked which one is chosen, whatever the depth. A row with several has no single place to go.
  useEffect(() => {
    if (!web || focus !== undefined || !overflows) return;
    const node = scroller.current!.getScrollableNode() as HTMLElement;
    const found = node.querySelectorAll(chosen);
    if (found.length !== 1 || found[0] === seen.current) return;
    seen.current = found[0];
    const box = found[0].getBoundingClientRect();
    centre(box.left - node.getBoundingClientRect().left + node.scrollLeft, box.width);
  });

  const mask = web
    ? {
        ...mark("nhurRow", snap ? "snap" : "free"),
        style: [{ flexGrow: 0, marginHorizontal: -bleed, scrollPaddingLeft: bleed, "--nhur-start": start ? `${FADE}px` : "0px", "--nhur-end": end ? `${FADE}px` : "0px" } as ViewStyle],
      }
    : { style: { flexGrow: 0 } };
  const row = (
    <ScrollView
      ref={scroller}
      horizontal
      // Inside a page that also moves sideways, Android gives the finger to the row only when it asks for it.
      nestedScrollEnabled={content > frame}
      accessibilityLabel={label}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      decelerationRate={snap ? "fast" : "normal"}
      snapToInterval={snap}
      scrollEventThrottle={32}
      // Android fades the content itself, so it works over any surface. It would do it with nothing behind the edge too.
      fadingEdgeLength={android ? { start: start ? FADE : 0, end: end ? FADE : 0 } : undefined}
      onLayout={(event) => setFrame(event.nativeEvent.layout.width)}
      onContentSizeChange={(next) => setContent(next)}
      onScroll={({ nativeEvent }) => {
        const at = nativeEvent.contentOffset.x;
        const next = { start: at > 3, end: at < nativeEvent.contentSize.width - nativeEvent.layoutMeasurement.width - 3 };
        if (next.start !== more.start || next.end !== more.end) setMore(next);
      }}
      contentContainerStyle={{ paddingHorizontal: bleed, gap }}
      {...mask}
    >
      {items?.map((item, position) => (
        <View
          key={isValidElement(item) ? item.key : position}
          style={{ flexDirection: "row" }}
          onLayout={({ nativeEvent: { layout } }) => setPlaces((all) => (all[position]?.x === layout.x && all[position]?.width === layout.width ? all : { ...all, [position]: { x: layout.x, width: layout.width } }))}
        >
          {item}
        </View>
      )) ?? children}
    </ScrollView>
  );
  if (web) return row;
  return (
    <View style={{ marginHorizontal: -bleed }}>
      {row}
      {!android && <Fade shown={start} color={behind} />}
      {!android && <Fade shown={end} color={behind} right />}
    </View>
  );
}
function Fade({ shown, right = false, color }: { shown: boolean; right?: boolean; color?: string }) {
  const theme = useTheme(), ink = color ?? theme.canvas;
  const visible = useDerivedValue(() => withTiming(shown ? 1 : 0, { duration: durations.base }));
  const style = useAnimatedStyle(() => ({ opacity: visible.get() }));
  return (
    <Animated.View
      style={[
        { position: "absolute", top: 0, bottom: 0, width: FADE, pointerEvents: "none", ...(right ? { right: 0 } : { left: 0 }) },
        gradient(`linear-gradient(${right ? 90 : 270}deg, ${withAlpha(ink, 0)}, ${withAlpha(ink, 0.7)} 55%, ${ink})`),
        style,
      ]}
    />
  );
}
