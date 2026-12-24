import { createContext, useContext, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type PropsWithChildren, type ReactNode } from "react";
import { BackHandler, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, type GestureType } from "react-native-gesture-handler";
import Animated, { interpolate, scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import { withAlpha } from "@nhur/ui";
import { useText } from "@/i18n";
import { IconButton } from "./button";
import { Glass } from "./glass";
import { gradient } from "./gradient";
import { useKeyboard } from "./keyboard";
import { durations, easeOut, springs } from "./motion";
import { Portal } from "./overlay";
import { T } from "./text";
import { useTheme } from "./theme";

const web = Platform.OS === "web";
/** Drag of the sheet a control is in. Controls that move vertically block it while they are held. */
const DragContext = createContext<GestureType | null>(null);
export const useSheetDrag = () => useContext(DragContext);
/** Open sheets, the last one on top. Only that one answers to Back, Escape and Tab. */
const useStack = create<{ ids: string[] }>(() => ({ ids: [] }));
const isTop = (id: string) => useStack.getState().ids.at(-1) === id;

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  /** Pinned under the scrolling content. */
  footer?: ReactNode;
  /** `auto` follows the content, `tall` takes most of the screen. */
  size?: "auto" | "tall";
  /** Off when the content scrolls by itself. */
  scroll?: boolean;
}
/** Panel that rises from the bottom. On wide screens it opens as a centred window. */
export function Sheet(props: PropsWithChildren<SheetProps>) {
  const { open, onClose } = props;
  const [mounted, setMounted] = useState(open);
  // Callers clear what the sheet was about when they close it, so the last content stays until it leaves.
  const [last, setLast] = useState(props);
  if (open && !mounted) setMounted(true);
  if (open && last !== props) setLast(props);
  if (!mounted) return null;
  return (
    <Portal>
      <SheetSurface {...(open ? props : last)} open={open} onClose={onClose} onGone={() => setMounted(false)} />
    </Portal>
  );
}

const focusable = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex="0"]';
/** Keyboard focus goes in when it opens, turns inside while it is open and returns to where it was. */
function useFocusTrap(id: string, open: boolean) {
  const panel = useRef<View | null>(null);
  // Read before the content mounts, because a field with `autoFocus` takes it at once.
  const [before] = useState(() => (web ? (document.activeElement as HTMLElement | null) : null));
  useEffect(() => {
    if (!web || !open) return;
    const root = panel.current as unknown as HTMLElement;
    if (!root.contains(document.activeElement)) root.focus({ preventScroll: true });
    const turn = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !isTop(id)) return;
      const stops = [...root.querySelectorAll<HTMLElement>(focusable)].filter((node) => node.tabIndex >= 0 && node.offsetParent !== null);
      const first = stops[0], end = stops.at(-1), current = document.activeElement;
      const outside = !root.contains(current) || current === root;
      if (!first || !end) event.preventDefault();
      else if (event.shiftKey ? current === first || outside : current === end || outside) {
        event.preventDefault();
        (event.shiftKey ? end : first).focus();
      }
    };
    window.addEventListener("keydown", turn);
    return () => {
      window.removeEventListener("keydown", turn);
      if (before?.isConnected && (root.contains(document.activeElement) || document.activeElement === document.body)) before.focus({ preventScroll: true });
    };
  }, [before, id, open]);
  return panel;
}

function SheetSurface({ open, onClose, onGone, title, subtitle, footer, size = "auto", scroll = true, children }: PropsWithChildren<SheetProps & { onGone: () => void }>) {
  const theme = useTheme(), insets = useSafeAreaInsets(), frame = useWindowDimensions(), { kit } = useText();
  const id = useId();
  const wide = frame.width >= 760, tall = size === "tall";
  const above = useStack(({ ids }) => (ids.includes(id) ? ids.length - 1 - ids.indexOf(id) : 0));
  const { height: keyboard } = useKeyboard();
  const progress = useSharedValue(0), drag = useSharedValue(0);
  const offset = useSharedValue(0), anchor = useSharedValue(0);
  const list = useAnimatedRef<Animated.ScrollView>();
  const panelRef = useFocusTrap(id, open);
  const close = useEffectEvent(() => onClose());

  useEffect(() => {
    if (open) {
      drag.set(0);
      progress.set(theme.motion ? withSpring(1, springs.smooth) : withTiming(1, { duration: durations.fast }));
    } else {
      progress.set(withTiming(0, { duration: durations.base, easing: easeOut }, (finished) => finished && scheduleOnRN(onGone)));
    }
    // The surface lives for one opening: only `open` drives it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    useStack.setState(({ ids }) => ({ ids: [...ids, id] }));
    return () => useStack.setState(({ ids }) => ({ ids: ids.filter((item) => item !== id) }));
  }, [id, open]);
  useEffect(() => {
    if (!open) return;
    if (web) {
      const cancel = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || !isTop(id)) return;
        event.stopImmediatePropagation();
        close();
      };
      window.addEventListener("keydown", cancel);
      return () => window.removeEventListener("keydown", cancel);
    }
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!isTop(id)) return false;
      close();
      return true;
    });
    return () => back.remove();
  }, [id, open]);

  const release = (velocity: number) => {
    "worklet";
    const pulled = drag.get();
    if (pulled > 110 || (pulled > 12 && velocity > 900)) scheduleOnRN(onClose);
    else drag.set(withSpring(0, springs.smooth));
  };
  const headerPan = Gesture.Pan()
    .activeOffsetY(6)
    .onUpdate((event) => drag.set(Math.max(0, event.translationY)))
    .onEnd((event) => release(event.velocityY));
  // The content scrolls until it reaches its start. From there the same finger moves the sheet.
  const inner = Gesture.Native();
  const bodyPan = Gesture.Pan()
    .enabled(!web && scroll)
    .activeOffsetY(8)
    .failOffsetX([-16, 16])
    .simultaneousWithExternalGesture(inner)
    .onStart((event) => anchor.set(event.translationY))
    // eslint-disable-next-line react-hooks/refs -- the worklet reads the list while the finger moves
    .onUpdate((event) => {
      if (offset.get() > 0.5 && drag.get() <= 0) {
        anchor.set(event.translationY);
        return;
      }
      drag.set(Math.max(0, event.translationY - anchor.get()));
      if (drag.get() > 0) scrollTo(list, 0, 0, false);
    })
    .onEnd((event) => release(event.velocityY));
  const onScroll = useAnimatedScrollHandler((event) => offset.set(event.contentOffset.y));

  const buried = useDerivedValue(() => withSpring(above, springs.smooth));
  const scrim = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.get()) * interpolate(drag.get(), [0, 400], [1, 0.3], "clamp") }));
  const room = frame.height - insets.top - (wide ? 80 : 28);
  const panel = useAnimatedStyle(() => {
    const shown = progress.get(), covered = keyboard.get(), depth = buried.get();
    // The keyboard takes its height from the panel, so the title never leaves the screen.
    const limit = Math.max(220, room + covered);
    const bounds = tall ? { maxHeight: limit, height: limit } : { maxHeight: limit };
    return wide
      ? { ...bounds, opacity: Math.min(1, shown), transform: [{ translateY: (1 - shown) * 26 + drag.get() + covered / 2 - depth * 14 }, { scale: 0.96 + shown * 0.04 - depth * 0.04 }] }
      : { ...bounds, transform: [{ translateY: (1 - shown) * frame.height * 0.9 + drag.get() + covered - depth * 12 }, { scale: 1 - depth * 0.05 }] };
  });

  return (
    <View style={[StyleSheet.absoluteFill, wide ? s.centre : s.bottom]} accessibilityViewIsModal pointerEvents={open ? "auto" : "none"}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }, scrim]}>
        <Pressable accessibilityLabel={kit.close} tabIndex={-1} style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View
        ref={panelRef}
        role="dialog"
        aria-modal
        aria-label={title ?? kit.panel}
        tabIndex={web ? -1 : undefined}
        onAccessibilityEscape={onClose}
        style={[s.panel, web && s.quiet, panel]}
      >
        <Glass overlay radius={theme.radius.xl} style={[{ flexShrink: 1, flexGrow: tall ? 1 : 0, minHeight: 0 }, !wide && s.flat]}>
          {/* Glass keeps the light of its edge outside this clip. */}
          <View style={[{ flexShrink: 1, flexGrow: tall ? 1 : 0, minHeight: 0, overflow: "hidden", borderRadius: theme.radius.xl, borderCurve: "continuous" }, !wide && s.flat]}>
            <GestureDetector gesture={headerPan}>
              <View style={{ paddingTop: 10 }}>
                <View style={[s.spark, gradient(`linear-gradient(90deg, ${withAlpha(theme.accent, 0)}, ${withAlpha(theme.accentAlt, 0.75)}, ${withAlpha(theme.accent, 0)})`)]} />
                {!wide && <View style={[s.grip, { backgroundColor: theme.lineStrong }]} />}
                {!!title && (
                  <View style={s.header}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T variant="heading">{title}</T>
                      {!!subtitle && <T variant="caption" tone="muted">{subtitle}</T>}
                    </View>
                    <IconButton icon="close" label={kit.close} size="sm" onPress={onClose} />
                  </View>
                )}
              </View>
            </GestureDetector>
            {scroll ? (
              <DragContext.Provider value={bodyPan}>
                <GestureDetector gesture={bodyPan}>
                  <View style={{ flexShrink: 1, flexGrow: tall ? 1 : 0, minHeight: 0 }}>
                    <GestureDetector gesture={inner}>
                      <Animated.ScrollView
                        ref={list}
                        onScroll={onScroll}
                        scrollEventThrottle={16}
                        bounces={false}
                        overScrollMode="never"
                        keyboardShouldPersistTaps="handled"
                        automaticallyAdjustKeyboardInsets={false}
                        showsVerticalScrollIndicator={false}
                        style={{ flexShrink: 1, flexGrow: tall ? 1 : 0 }}
                        contentContainerStyle={s.body}
                      >
                        {children}
                      </Animated.ScrollView>
                    </GestureDetector>
                  </View>
                </GestureDetector>
              </DragContext.Provider>
            ) : (
              <View style={{ flexShrink: 1, flexGrow: tall ? 1 : 0, minHeight: 0 }}>{children}</View>
            )}
            {!!footer && <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>{footer}</View>}
            <View style={{ height: wide ? 20 : insets.bottom + 16 }} />
          </View>
        </Glass>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  bottom: { justifyContent: "flex-end", alignItems: "center" },
  centre: { justifyContent: "center", alignItems: "center", padding: 24 },
  panel: { width: "100%", maxWidth: 560, transformOrigin: "50% 0%" },
  quiet: { outlineWidth: 0 },
  flat: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  spark: { position: "absolute", top: 0, left: "22%", right: "22%", height: 1.5, pointerEvents: "none" },
  grip: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, marginBottom: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 12 },
  body: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 8, gap: 14 },
});
