import { useEffect, useEffectEvent, useRef, useState, type PropsWithChildren, type ReactNode } from "react";
import { BackHandler, Platform, ScrollView, useWindowDimensions, View } from "react-native";
import { useIsFocused, useLocalSearchParams } from "expo-router";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useMySpaces } from "@/data/social/selectors";
import { AllPage } from "@/features/content/global-screen";
import { useSocialStatus } from "@/features/social/social-context";
import { SpacePage } from "@/features/spaces/space-page";
import { homeHref, isPart } from "@/hooks/home-address";
import { useRouter } from "@/hooks/use-router";
import { easeOut, PageActiveContext, routes, useSize, useTheme } from "@/ui";
import { lastTouch } from "./last-touch";

const web = Platform.OS === "web";
/** Everything together, and each Space of this person beside it. The address says which one is open. */
export function HomeScreen() {
  const { space: asked, part, view } = useLocalSearchParams<{ space?: string; part?: string; view?: string }>();
  const router = useRouter(), size = useSize(), focused = useIsFocused(), { ready } = useSocialStatus(), spaces = useMySpaces();
  const index = asked ? spaces.findIndex((space) => space.id === asked) : -1, stray = ready && !!asked && index < 0;
  // The first page of a visit is just there. From then on, going in and coming out is seen.
  const [been, setBeen] = useState(false);
  if (index >= 0 && !been) setBeen(true);
  // As a whole address: taking a parameter away on its own leaves it in the bar of the browser.
  const show = (space: string | undefined) => router.push(space ? homeHref(space) : routes.global());
  const leave = useEffectEvent(() => {
    show(undefined);
    router.push(routes.space(asked!));
  });
  // Someone who left a Space, or a link to one that is not theirs: it opens on top, with its door.
  useEffect(() => {
    if (stray) leave();
  }, [stray]);
  const inside = index >= 0 && focused, out = useEffectEvent(() => show(undefined));
  useEffect(() => {
    if (!inside || web) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      out();
      return true;
    });
    return () => back.remove();
  }, [inside]);
  const page = (at: number) => {
    const space = spaces[at], open = at === index;
    if (!space) return <AllPage />;
    return <SpacePage space={space} part={open && isPart(part) ? part : "home"} view={open ? view : undefined} onPart={(next, half) => router.push(homeHref(space.id, next, half))} />;
  };
  if (size !== "compact") return <Arrive key={index < 0 ? "all" : spaces[index].id} way={index >= 0 ? "in" : been ? "out" : null}>{page(index)}</Arrive>;
  return <Pager count={spaces.length + 1} at={index + 1} onAt={(next) => show(spaces[next - 1]?.id)} keyOf={(at) => spaces[at - 1]?.id ?? "all"}>{(at) => page(at - 1)}</Pager>;
}

/** Entering a Space is changing place: it opens from where it was touched. Coming out, Home is found again behind it. */
function Arrive({ way, children }: PropsWithChildren<{ way: "in" | "out" | null }>) {
  const theme = useTheme(), frame = useWindowDimensions();
  const [from] = useState(() => (way === "out" ? { x: 0, y: 0, scale: 1.06 } : { x: (lastTouch.x - frame.width / 2) * 0.1, y: (lastTouch.y - frame.height / 2) * 0.1, scale: 0.9 }));
  // Moved by hand: in browsers, `entering` keeps the size it measured halfway and the page stays small.
  const there = useSharedValue(way && theme.motion ? 0 : 1);
  useEffect(() => there.set(withTiming(1, { duration: 260, easing: easeOut })), [there]);
  const style = useAnimatedStyle(() => {
    const left = 1 - there.get();
    return { opacity: there.get(), transform: [{ translateX: from.x * left }, { translateY: from.y * left }, { scale: 1 + (from.scale - 1) * left }] };
  });
  return <Animated.View style={[{ flex: 1 }, style]}>{children}</Animated.View>;
}

const SETTLES_MS = 140, NEIGHBOURS_MS = 350;
/** Pages side by side that follow the finger. Only the open one and its neighbours are drawn. */
function Pager({ count, at, onAt, keyOf, children }: { count: number; at: number; onAt: (at: number) => void; keyOf: (at: number) => string; children: (at: number) => ReactNode }) {
  const theme = useTheme(), list = useRef<ScrollView>(null), [width, setWidth] = useState(0);
  /** `told` is the page this one has asked for and the address does not say yet. Until then, what comes from the address is old. */
  const seen = useRef(at), told = useRef<number | null>(null), placed = useRef(0), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [near, setNear] = useState(at);
  useEffect(() => {
    const later = setTimeout(() => setNear(at), NEIGHBOURS_MS);
    return () => clearTimeout(later);
  }, [at]);
  useEffect(() => {
    if (!width) return;
    if (told.current !== null && placed.current === width) {
      if (told.current === at) told.current = null;
      return;
    }
    told.current = null;
    const step = Math.abs(seen.current - at), turned = placed.current !== width;
    if (!step && !turned) return;
    list.current?.scrollTo({ x: at * width, animated: !turned && step === 1 && theme.motion });
    seen.current = at;
    placed.current = width;
  }, [at, theme.motion, width]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const settle = (x: number) => {
    const next = Math.min(count - 1, Math.max(0, Math.round(x / width)));
    if (Math.abs(x - next * width) > 2 || next === seen.current) return;
    seen.current = next;
    told.current = next;
    onAt(next);
  };
  return (
    <ScrollView
      ref={list}
      horizontal
      pagingEnabled
      bounces={false}
      directionalLockEnabled
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      contentOffset={{ x: at * width, y: 0 }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onScroll={({ nativeEvent: { contentOffset: { x } } }) => {
        clearTimeout(timer.current);
        timer.current = setTimeout(settle, SETTLES_MS, x);
      }}
      style={{ flex: 1, backgroundColor: theme.canvas }}
      contentContainerStyle={{ height: "100%" }}
    >
      {width > 0 && Array.from({ length: count }, (_, page) => (
        <Page key={keyOf(page)} active={page === at} width={width}>{(page === at || Math.abs(page - near) <= 1) && children(page)}</Page>
      ))}
    </ScrollView>
  );
}
function Page({ active, width, children }: PropsWithChildren<{ active: boolean; width: number }>) {
  const box = useRef<View>(null);
  // The Tab key must not walk into a page that is out of sight.
  useEffect(() => {
    if (web) (box.current as unknown as HTMLElement).inert = !active;
  }, [active]);
  return (
    <View ref={box} aria-hidden={!active} importantForAccessibility={active ? "auto" : "no-hide-descendants"} style={{ width, height: "100%" }}>
      <PageActiveContext.Provider value={active}>{children}</PageActiveContext.Provider>
    </View>
  );
}
