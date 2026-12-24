import { useEffect, useEffectEvent, useRef, useState, type PropsWithChildren, type ReactNode } from "react";
import { BackHandler, Platform, Pressable, StyleSheet, View } from "react-native";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { lastTouch } from "@/features/home/last-touch";
import { changeDevicePrefs, useDevicePrefs, type DevicePrefs } from "@/hooks/use-device-prefs";
import { useViewportWidth } from "@/hooks/use-viewport-width";
import { useText } from "@/i18n";
import { Counter, durations, Glass, Icon, PaneContext, Press, springs, T, ThemeScope, useLetterScale, useSize, useTheme, type IconName } from "@/ui";
import { useCounts, useInside } from "./destinations";
import { HomePanel, ListPanel, MenuPanel } from "./panels";
import { useSignals } from "./unread";

type Edge = "left" | "right";
const web = Platform.OS === "web";
/** With a mouse the drag is for selecting text: there the edge, the button and the keyboard open the panels. */
const mouseFirst = web && typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
/** A screen narrower than this is no longer comfortable, so what is pinned folds until there is room again. */
const LEAST = 440;
const LIST = 330;
const pin = (name: keyof DevicePrefs["panels"]) => changeDevicePrefs(({ panels }) => ({ panels: { ...panels, [name]: !panels[name] } }));

/**
 * What goes round the screens from 600 points. Outside, the menu stays beside them. Entering a Space or a conversation
 * folds it, leaving gives it back, and what this person pins does not move. The screens keep their place in the tree,
 * so nothing that is open is lost when the window changes.
 */
export function Shell({ off, children }: PropsWithChildren<{ /** Before entering there is nowhere to go. */ off: boolean }>) {
  const theme = useTheme(), size = useSize(), viewport = useViewportWidth(), letters = useLetterScale(), pathname = usePathname(), { nav: t } = useText();
  const { id: openId } = useGlobalSearchParams<{ id?: string }>();
  const { spaceId, talking, inside } = useInside(), counts = useCounts(), signals = useSignals(), pins = useDevicePrefs((prefs) => prefs.panels);
  const [open, setOpen] = useState<{ side: Edge; hover: boolean } | null>(null), [taken, setTaken] = useState({ left: 0, right: 0 });
  const left = useSharedValue(0), right = useSharedValue(0);

  const on = !off && size !== "compact", names = size === "large", grown = 1 + (Math.min(letters, 1.6) - 1) * 0.5;
  const menuWidth = Math.round((names ? 224 : 92) * grown), listWidth = Math.round(LIST * Math.min(grown, 1.15));
  const menuFixed = on && (inside ? pins.menu && viewport - menuWidth >= LEAST : pins.outside);
  const listFixed = on && inside && pins.list && viewport - (menuFixed ? menuWidth : 0) - listWidth >= LEAST;
  const home = on && !inside && pathname === "/global" && (size === "expanded" || size === "large");
  const homeWidth = Math.max(310, Math.round((viewport - (menuFixed ? menuWidth : 0)) * 0.31));
  const canLeft = on && !menuFixed, canRight = on && inside && !listFixed;
  const width = viewport - (menuFixed ? menuWidth : 0) - (listFixed ? listWidth : 0) - (home ? homeWidth : 0);

  const move = (side: Edge, shown: boolean) => (side === "left" ? left : right).set(shown && theme.motion ? withSpring(1, springs.smooth) : withTiming(shown ? 1 : 0, { duration: durations.base }));
  const show = (side: Edge, hover = false) => {
    if (open && open.side !== side) move(open.side, false);
    move(side, true);
    setOpen({ side, hover });
  };
  const hide = () => {
    if (open) move(open.side, false);
    setOpen(null);
  };
  const toggle = (side: Edge) => (open?.side === side ? hide() : show(side));
  // Whatever was opened with a panel, the panel is no longer needed. Neither is it where it cannot be.
  const place = [pathname, spaceId, openId, menuFixed, listFixed, on].join(), [last, setLast] = useState(place);
  if (place !== last) {
    setLast(place);
    setOpen(null);
  }
  useEffect(() => {
    left.set(0);
    right.set(0);
  }, [left, place, right]);

  const keys = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape" && open) return hide();
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    const side = event.key.toLowerCase() === "b" ? "left" : event.key.toLowerCase() === "j" ? "right" : null;
    // In a text, Ctrl+B is bold.
    if (!side || (event.target as HTMLElement).closest("input, textarea, [contenteditable=true]")) return;
    if (side === "left" ? canLeft : canRight) {
      event.preventDefault();
      toggle(side);
    } else if (inside && on) {
      event.preventDefault();
      pin(side === "left" ? "menu" : "list");
    }
  });
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mouse = useEffectEvent((event: PointerEvent) => {
    if (event.pointerType !== "mouse" || event.buttons) return;
    const side = event.clientX < 10 && canLeft ? "left" : event.clientX > window.innerWidth - 10 && canRight ? "right" : null;
    const beyond = open?.hover && (open.side === "left" ? event.clientX > 320 : event.clientX < window.innerWidth - listWidth - 40);
    clearTimeout(wait.current);
    if (side && !open) wait.current = setTimeout(show, 130, side, true);
    else if (beyond) wait.current = setTimeout(hide, 220);
  });
  useEffect(() => {
    if (!web || !on) return;
    const press = (event: KeyboardEvent) => keys(event), point = (event: PointerEvent) => mouse(event);
    window.addEventListener("keydown", press);
    window.addEventListener("pointermove", point);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("pointermove", point);
      clearTimeout(wait.current);
    };
  }, [on]);
  const back = useEffectEvent(hide), shown = !!open;
  useEffect(() => {
    if (web || !shown) return;
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => handler.remove();
  }, [shown]);

  const settle = (side: Edge, opened: boolean) => (opened ? show(side) : hide());
  const reach = { left: Math.min(300, viewport * 0.8), right: Math.min(listWidth, viewport * 0.8) };
  // From anywhere on the page, further than what a row of the page needs to start moving.
  const drag = Gesture.Pan()
    .enabled(on && !open && (canLeft || canRight))
    .activeOffsetX([-28, 28])
    .failOffsetY([-16, 16])
    .onUpdate(({ translationX }) => {
      left.set(canLeft && translationX > 0 ? Math.min(1, translationX / reach.left) : 0);
      right.set(canRight && translationX < 0 ? Math.min(1, -translationX / reach.right) : 0);
    })
    .onEnd(({ translationX, velocityX }) => {
      const side = translationX > 0 ? "left" : "right";
      if (side === "left" ? !canLeft : !canRight) return;
      const far = Math.abs(translationX) > reach[side] * 0.3 || velocityX * Math.sign(translationX) > 500;
      if (!far) (side === "left" ? left : right).set(withTiming(0, { duration: durations.base }));
      scheduleOnRN(settle, side, far);
    });
  const listTitle = spaceId ? t.parts.channels : t.places.chats;
  const calls = spaceId ? (signals.spaces[spaceId]?.calls ?? 0) : counts.chats ?? 0;
  const screens = (
    <View style={s.fill} onTouchStart={(event) => Object.assign(lastTouch, { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY })} onPointerDown={(event) => Object.assign(lastTouch, { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY })}>
      <PaneContext.Provider value={{ width, left: canLeft ? taken.left : 0, right: canRight ? taken.right : 0 }}>{children}</PaneContext.Provider>
    </View>
  );
  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: theme.canvas }}>
      {menuFixed && (
        <Side key="menu" width={menuWidth} spaceId={spaceId} edge="right">
          <MenuPanel names={names} currentId={spaceId} pinned onPin={() => pin(inside ? "menu" : "outside")} />
        </Side>
      )}
      <View key="screens" style={s.fill}>
        {mouseFirst ? screens : <GestureDetector gesture={drag} touchAction="pan-y" userSelect="auto">{screens}</GestureDetector>}
        <ThemeScope spaceId={spaceId}>
          {canLeft && <EdgeButton side="left" icon="panels" title="Nhur" label={t.openMenu} count={counts.total} keys="B" onPress={() => show("left")} onWidth={(value) => setTaken((now) => ({ ...now, left: value }))} />}
          {canRight && <EdgeButton side="right" icon={spaceId ? "hash" : "chats"} title={listTitle} label={listTitle} count={calls} keys="J" onPress={() => show("right")} onWidth={(value) => setTaken((now) => ({ ...now, right: value }))} />}
        </ThemeScope>
      </View>
      {listFixed && (
        <Side key="list" width={listWidth} spaceId={spaceId} edge="left">
          <ListPanel spaceId={spaceId} openId={talking ? openId : undefined} pinned onPin={() => pin("list")} />
        </Side>
      )}
      {home && <Side key="home" width={homeWidth} spaceId={null} edge="left"><HomePanel /></Side>}
      {canLeft && (
        <Over side="left" width={reach.left} progress={left} open={open?.side === "left"} label={t.menu} spaceId={spaceId} onClose={hide}>
          <MenuPanel names currentId={spaceId} pinned={false} onPin={() => pin(inside ? "menu" : "outside")} onDone={hide} />
        </Over>
      )}
      {canRight && (
        <Over side="right" width={reach.right} progress={right} open={open?.side === "right"} label={listTitle} spaceId={spaceId} onClose={hide}>
          <ListPanel spaceId={spaceId} openId={talking ? openId : undefined} pinned={false} onPin={() => pin("list")} />
        </Over>
      )}
    </View>
  );
}

/** A panel with its own place beside the screens. */
function Side({ width, spaceId, edge, children }: PropsWithChildren<{ width: number; spaceId: string | null; edge: Edge }>) {
  return <ThemeScope spaceId={spaceId}><SideSurface width={width} edge={edge}>{children}</SideSurface></ThemeScope>;
}
function SideSurface({ width, edge, children }: PropsWithChildren<{ width: number; edge: Edge }>) {
  const theme = useTheme(), line = { borderColor: theme.line };
  return <View style={[{ width, backgroundColor: theme.surface }, line, edge === "right" ? { borderRightWidth: 1 } : { borderLeftWidth: 1 }]}>{children}</View>;
}
/** Folded is not hidden: the name of the panel stays at its edge, with what waits inside. */
function EdgeButton({ side, icon, title, label, count, keys, onPress, onWidth }: { side: Edge; icon: IconName; title: string; label: string; count: number; keys: string; onPress: () => void; onWidth: (width: number) => void }) {
  const theme = useTheme(), insets = useSafeAreaInsets(), { nav: t } = useText();
  return (
    <View onLayout={(event) => onWidth(Math.round(event.nativeEvent.layout.width) + 6)} style={{ position: "absolute", top: insets.top + 7, [side]: 10 }}>
      <Press label={count ? `${label}, ${t.waitingCount(count)}` : label} hint={web ? t.shortcut(keys) : undefined} onPress={onPress}>
        <Glass overlay radius={theme.corners === "sharp" ? theme.radius.md : 22} lit={false} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 13 }}>
          <Icon name={icon} size={18} color={theme.ink} />
          <T variant="label" weight="semibold">{title}</T>
          {count > 0 && <Counter value={count} />}
        </Glass>
      </Press>
    </View>
  );
}
const focusable = 'button, a[href], input, [tabindex="0"]';
/** A folded panel that comes over the page and follows the finger back. */
function Over({ side, width, progress, open, label, spaceId, onClose, children }: { side: Edge; width: number; progress: SharedValue<number>; open: boolean; label: string; spaceId: string | null; onClose: () => void; children: ReactNode }) {
  const theme = useTheme(), sign = side === "left" ? -1 : 1, box = useRef<View>(null);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - Math.min(1, progress.get())) * (width + 16) * sign }] }));
  const scrim = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.get()) }));
  const pull = Gesture.Pan()
    .activeOffsetX(side === "left" ? -10 : 10)
    .failOffsetY([-14, 14])
    .onUpdate((event) => progress.set(1 - Math.min(1, Math.max(0, event.translationX * sign) / width)))
    .onEnd((event) => {
      if (event.translationX * sign > width * 0.25 || event.velocityX * sign > 500) scheduleOnRN(onClose);
      else progress.set(withSpring(1, springs.smooth));
    });
  useEffect(() => {
    if (!web) return;
    const root = box.current as unknown as HTMLElement;
    root.inert = !open;
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    root.querySelector<HTMLElement>(focusable)?.focus({ preventScroll: true });
    return () => {
      if (root.contains(document.activeElement) && before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [open]);
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden", pointerEvents: open ? "auto" : "none" }]} aria-hidden={!open} importantForAccessibility={open ? "auto" : "no-hide-descendants"}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }, scrim]}>
        <Pressable accessibilityLabel={label} tabIndex={-1} style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <GestureDetector gesture={pull} touchAction="pan-y">
        <Animated.View ref={box} role="dialog" aria-label={label} onAccessibilityEscape={onClose} style={[{ position: "absolute", top: 0, bottom: 0, width, [side]: 0 }, slide]}>
          <ThemeScope spaceId={spaceId}><OverSurface>{children}</OverSurface></ThemeScope>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
const OverSurface = ({ children }: PropsWithChildren) => <Glass overlay radius={0} style={{ flex: 1 }}>{children}</Glass>;
const s = StyleSheet.create({ fill: { flex: 1, minWidth: 0 } });
