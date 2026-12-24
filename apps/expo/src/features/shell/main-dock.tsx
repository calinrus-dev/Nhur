import { useEffect, useState, type ComponentProps } from "react";
import { View } from "react-native";
import { useGlobalSearchParams } from "expo-router";
import type { Tabs } from "expo-router/js-tabs";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useMySpaces } from "@/data/social/selectors";
import { useRouter } from "@/hooks/use-router";
import { useText } from "@/i18n";
import { accentGradient, Counter, durations, Glass, Icon, Press, routes, ScrollRow, SpaceIcon, springs, T, ThemeScope, useDockHeight, useLetterScale, useSize, useTheme } from "@/ui";
import { openCreate } from "./create-sheet";
import { destinations, useCounts, type Destination } from "./destinations";
import { SignalMark } from "./signal-mark";
import { signalText, useSignals } from "./unread";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];
/** Bar of a phone. In Home it carries the Spaces, and inside one of them it folds into a button. */
export function MainDock({ state, navigation }: TabBarProps) {
  const size = useSize(), { space } = useGlobalSearchParams<{ space?: string }>(), spaces = useMySpaces();
  const active = state.routes[state.index].name as Destination, here = active === "global" ? spaces.find((item) => item.id === space) : undefined;
  if (size !== "compact") return null;
  const go = (key: Destination) => {
    const route = state.routes.find((item) => item.name === key)!;
    const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (active !== key && !event.defaultPrevented) navigation.navigate(key);
  };
  return (
    <ThemeScope spaceId={here?.id}>
      <Dock key={here ? "inside" : "outside"} active={active} spaceId={here?.id} onGo={go} />
    </ThemeScope>
  );
}
const CAPSULE = 48;
function Dock({ active, spaceId, onGo }: { active: Destination; spaceId?: string; onGo: (key: Destination) => void }) {
  const theme = useTheme(), insets = useSafeAreaInsets(), counts = useCounts(), { nav: t } = useText();
  const [height, setHeight] = useState(0), [open, setOpen] = useState(!spaceId);
  /** 0 with the bar up and 1 with it folded. The finger moves it in both directions. */
  const folded = useSharedValue(spaceId ? 1 : 0), from = useSharedValue(0);
  const settle = (up: boolean) => {
    "worklet";
    folded.set(theme.motion ? withSpring(up ? 0 : 1, springs.smooth) : withTiming(up ? 0 : 1, { duration: durations.fast }));
    scheduleOnRN(setOpen, up);
  };
  useEffect(() => {
    if (height) useDockHeight.setState({ height: spaceId ? CAPSULE + 20 + insets.bottom : height });
  }, [height, insets.bottom, spaceId]);
  useEffect(() => () => useDockHeight.setState({ height: 0 }), []);
  const pull = Gesture.Pan()
    .enabled(!!spaceId)
    .activeOffsetY([-8, 8])
    .onStart(() => from.set(folded.get()))
    .onUpdate((event) => folded.set(Math.min(1, Math.max(0, from.get() + event.translationY / Math.max(1, height)))))
    .onEnd((event) => settle(Math.abs(event.velocityY) > 400 ? event.velocityY < 0 : folded.get() < 0.5));
  const bar = useAnimatedStyle(() => ({ transform: [{ translateY: folded.get() * (height + 20) }] }));
  const button = useAnimatedStyle(() => ({ opacity: interpolate(folded.get(), [0.5, 1], [0, 1], "clamp"), transform: [{ translateY: interpolate(folded.get(), [0, 1], [CAPSULE, 0]) }] }));
  return (
    <GestureDetector gesture={pull} touchAction={spaceId ? "none" : "auto"}>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, pointerEvents: "box-none" }}>
        {!!spaceId && (
          <Animated.View style={[{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 10, alignItems: "center", pointerEvents: open ? "none" : "box-none" }, button]}>
            <Press label={counts.total ? `${t.openMenu}, ${t.waitingCount(counts.total)}` : t.openMenu} expanded={open} focusable={!open} onPress={() => settle(true)}>
              <Glass overlay radius={CAPSULE / 2} style={{ minHeight: CAPSULE, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 18 }}>
                <Icon name="chevronUp" size={18} color={theme.ink} />
                <T variant="label" weight="semibold">Nhur</T>
                {counts.total > 0 && <Counter value={counts.total} />}
              </Glass>
            </Press>
          </Animated.View>
        )}
        <Animated.View onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height))} aria-hidden={!open} style={[bar, { pointerEvents: open ? "auto" : "none" }]}>
          <Glass overlay radius={0} border={false} style={{ borderTopWidth: 1, borderTopColor: theme.line, paddingBottom: Math.max(6, insets.bottom) }}>
            {!!spaceId && (
              <Press label={t.closeMenu} focusable={open} onPress={() => settle(false)} hitSlop={6} style={{ alignSelf: "center", width: 72, height: 18, alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: theme.lineStrong }} />
              </Press>
            )}
            {active === "global" && <Strip spaceId={spaceId} focusable={open} />}
            <Bar active={active} onGo={onGo} focusable={open} />
          </Glass>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
function Bar({ active, onGo, focusable }: { active: Destination; onGo: (key: Destination) => void; focusable: boolean }) {
  const theme = useTheme(), counts = useCounts(), letters = useLetterScale(), { nav: t } = useText();
  const [width, setWidth] = useState(0), cell = width / destinations.length;
  // The longest name has to fit in its fifth of the bar, so the letters grow only while they do.
  const font = Math.min(12 * letters, cell ? cell / 4.9 : 12);
  return (
    <View role="navigation" aria-label={t.main} onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flexDirection: "row" }}>
      {destinations.map(({ key, icon }) => {
        const here = key === active, count = counts[key] ?? 0;
        return (
          <Press
            key={key}
            role="tab"
            label={count ? `${t.places[key]}, ${t.waitingCount(count)}` : t.places[key]}
            selected={here}
            focusable={focusable}
            pressScale={0.92}
            onPress={() => onGo(key)}
            style={{ flex: 1, minHeight: 54, alignItems: "center", justifyContent: "center", gap: 3, paddingVertical: 5 }}
          >
            <View>
              <Icon name={icon} size={23} color={here ? theme.accentInk : theme.inkMuted} strokeWidth={here ? 2.4 : 1.8} />
              {count > 0 && <Counter value={count} style={{ position: "absolute", top: -7, left: 13 }} />}
            </View>
            <T variant="micro" weight="semibold" color={here ? theme.ink : theme.inkMuted} allowFontScaling={false} numberOfLines={1} style={{ fontSize: font, lineHeight: font * 1.3, letterSpacing: 0 }}>{t.places[key]}</T>
          </Press>
        );
      })}
    </View>
  );
}
/** The Spaces of this person, one touch away, with all of them and creating at the ends. */
function Strip({ spaceId, focusable }: { spaceId?: string; focusable: boolean }) {
  const theme = useTheme(), router = useRouter(), spaces = useMySpaces(), signals = useSignals(), { nav: t } = useText();
  const [spots, setSpots] = useState<Partial<Record<string, { x: number; width: number }>>>({});
  const place = (id: string) => (event: { nativeEvent: { layout: { x: number; width: number } } }) => {
    const { x, width } = event.nativeEvent.layout;
    setSpots((all) => (all[id]?.x === x && all[id]?.width === width ? all : { ...all, [id]: { x, width } }));
  };
  const cell = (here: boolean) => ({ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 9, padding: 3, paddingRight: here ? 13 : 3, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: here ? theme.wash : "transparent" }) as const;
  const square = { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: theme.fill } as const;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 6, paddingRight: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ScrollRow label={t.yourSpaces} bleed={0} gap={6} focus={spots[spaceId ?? "all"] ?? null}>
          <View onLayout={place("all")} style={{ marginLeft: 10 }}>
            <Press label={t.all} selected={!spaceId} focusable={focusable} onPress={() => router.push(routes.global())} style={cell(!spaceId)}>
              <View style={square}><Icon name="layers" size={20} color={theme.accentInk} /></View>
              {!spaceId && <T variant="label" weight="semibold">{t.all}</T>}
            </Press>
          </View>
          {spaces.map((space) => {
            const here = space.id === spaceId, signal = signals.spaces[space.id];
            return (
              <View key={space.id} onLayout={place(space.id)}>
                <Press label={[space.name, signalText(signal)].filter(Boolean).join(", ")} selected={here} focusable={focusable} onPress={() => router.push(routes.space(space.id))} style={cell(here)}>
                  <View>
                    <SpaceIcon space={space} size={42} />
                    <SignalMark signal={signal} style={{ position: "absolute", top: -3, right: -4 }} />
                  </View>
                  {here && <T variant="label" weight="semibold" numberOfLines={1} style={{ maxWidth: 170 }}>{space.name}</T>}
                </Press>
              </View>
            );
          })}
          <Press label={t.allSpaces} focusable={focusable} onPress={() => router.push(routes.spaces())} style={cell(false)}><View style={square}><Icon name="grid" size={20} color={theme.inkMuted} /></View></Press>
        </ScrollRow>
      </View>
      <Press label={t.create} focusable={focusable} pressScale={0.9} onPress={() => openCreate(spaceId)} style={[{ width: 48, height: 48, marginLeft: 8, borderRadius: theme.corners === "sharp" ? theme.radius.md : 16, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent }, accentGradient(theme)]}>
        <Icon name="plus" size={24} color={theme.onAccent} strokeWidth={2.4} />
      </Press>
    </View>
  );
}
