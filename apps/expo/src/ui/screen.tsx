import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from "react";
import { Platform, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from "react-native";
import { useFocusEffect, useIsFocused, useRouter, type Href } from "expo-router";
import Head from "expo-router/head";
import { StatusBar } from "expo-status-bar";
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ThemeSpec } from "@nhur/domain";
import { useText } from "@/i18n";
import { useViewportWidth } from "@/hooks/use-viewport-width";
import { Backdrop, BackdropPlayback } from "./backdrop";
import { IconButton } from "./button";
import { Glass, GlassTarget, GlassTargetContext, useGlassStage, Veil } from "./glass";
import { LightSweep, ScrollLightContext } from "./glow";
import { T } from "./text";
import { ThemeScope, useLetterScale, useTheme } from "./theme";

const web = Platform.OS === "web";
/** From this width the app shows its side rail instead of the floating dock. */
export const WIDE = 900;
export const useWide = () => useViewportWidth() >= WIDE;
/** Room for a title of two lines, or a title and what goes under it, whatever the size of the letters. */
const useBars = () => {
  const letters = useLetterScale();
  return { header: Math.max(58, Math.round(46 * letters + 12)), sticky: Math.max(50, Math.round(20 * letters + 26)) };
};
const DOCK_HEIGHT = 84;
/** How far above a floating bar the content starts to go out. */
const VEIL = 30;

interface ScreenFrame {
  /** Room to leave above and below the content so bars never cover it. */
  top: number;
  bottom: number;
  /** Of the whole screen, without the side navigation. */
  width: number;
  scrollY: SharedValue<number>;
}
const FrameContext = createContext<ScreenFrame | null>(null);
export function useScreen() {
  const frame = useContext(FrameContext);
  if (!frame) throw new Error("Use it inside <Screen>");
  return frame;
}
/** `onScroll` for lists, so the header reacts to them. */
export function useScreenScroll() {
  const { scrollY } = useScreen();
  return (event: NativeSyntheticEvent<NativeScrollEvent>) => scrollY.set(event.nativeEvent.contentOffset.y);
}

/** Centres a row of a list on wide screens. The list keeps the whole width, so the wheel works beside its rows. */
export function ListColumn({ width = 760, children }: PropsWithChildren<{ width?: number }>) {
  return <View style={{ width: "100%", maxWidth: width, marginHorizontal: "auto" }}>{children}</View>;
}
/** Data of a list of tiles, to draw with `<TileRow>`. The columns of the list itself go from edge to edge and cannot be centred. */
export const inRows = <Item,>(items: readonly Item[], columns: number) =>
  Array.from({ length: Math.ceil(items.length / columns) }, (_, row) => items.slice(row * columns, (row + 1) * columns));
/** Tiles of equal width, also when the row is not full. */
export function TileRow<Item>({ row, columns, width, render }: { row: readonly Item[]; columns: number; width?: number; render: (item: Item) => ReactNode }) {
  return (
    <ListColumn width={width}>
      <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingBottom: 12 }}>
        {Array.from({ length: columns }, (_, index) => (
          <View key={index} style={{ flex: 1, minWidth: 0 }}>{index < row.length && render(row[index])}</View>
        ))}
      </View>
    </ListColumn>
  );
}

export interface ScreenProps {
  /** Page title for the browser and assistive technology. */
  title: string;
  spaceId?: string | null;
  channelId?: string | null;
  theme?: ThemeSpec;
  /** Usually a `<ScreenHeader />`. Omit it for a screen with its own top. */
  header?: ReactNode;
  /** Bar pinned to the bottom, above the safe area. */
  footer?: ReactNode;
  /** Row fixed under the header, usually `<PageTabs />`. The content already leaves room for it. */
  sticky?: ReactNode;
  /** `true` leaves room for the dock of the main tabs. A node, such as `<SpaceDock />`, is drawn floating here. */
  dock?: boolean | ReactNode;
  /** Turn off when the content is a list or manages its own scroll; then read `useScreen()`. */
  scroll?: boolean;
  /** Step of an assistant. Each one starts at its top. */
  step?: number;
  maxWidth?: number;
  contentStyle?: StyleProp<ViewStyle>;
}
export function Screen({ spaceId, channelId, theme, ...props }: PropsWithChildren<ScreenProps>) {
  return (
    <ThemeScope spaceId={spaceId} channelId={channelId} override={theme}>
      <ScreenBody {...props} />
    </ThemeScope>
  );
}
function ScreenBody({ title, header, sticky, footer, dock = false, scroll = true, step = 0, maxWidth = 760, contentStyle, children }: PropsWithChildren<Omit<ScreenProps, "spaceId" | "channelId" | "theme">>) {
  const insets = useSafeAreaInsets(), wide = useWide(), theme = useTheme(), heights = useBars();
  const focused = useIsFocused();
  const target = useRef<View | null>(null);
  const scrollY = useSharedValue(0);
  const [footerHeight, setFooterHeight] = useState(0), [width, setWidth] = useState(0);
  useFocusEffect(useCallback(() => useGlassStage.setState({ target }), []));
  useEffect(() => scrollY.set(0), [scrollY, step]);
  // Text selection and the keyboard focus of the browser take the colour of the place.
  useEffect(() => {
    if (focused && web) document.documentElement.style.setProperty("--nhur-accent", theme.accentInk);
  }, [focused, theme.accentInk]);
  const bars = insets.top + (header ? heights.header : 0);
  const top = bars + (sticky ? heights.sticky : 0);
  const bottom = footer ? footerHeight : (dock && !wide ? DOCK_HEIGHT : 16) + insets.bottom;
  const onScroll = useAnimatedScrollHandler((event) => scrollY.set(event.contentOffset.y));
  const topBars = (
    <GlassTargetContext.Provider value={target}>
      {!header && sticky && <View style={[s.header, { height: top, pointerEvents: "none" }]}><BarGlass height={top} /></View>}
      {header && <View style={[s.header, { height: bars }]}>{header}</View>}
      {sticky && (
        <View style={[s.header, { top: bars, height: heights.sticky, justifyContent: "center" }]}>
          <View style={{ width: "100%", maxWidth, alignSelf: "center", paddingHorizontal: 16 }}>{sticky}</View>
        </View>
      )}
    </GlassTargetContext.Provider>
  );
  return (
    <FrameContext.Provider value={{ top, bottom, width, scrollY }}>
      <ScrollLightContext.Provider value={scrollY}>
        <Head>
          <title>{`${title} · Nhur`}</title>
        </Head>
        {focused && <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />}
        {/* Light drawn past the edges would make mobile browsers zoom the whole page out. */}
        <View role="main" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flex: 1, overflow: "hidden" }}>
          {/* The Tab key follows the order of the page. On phones the glass needs what it blurs to be there first. */}
          {web && topBars}
          <GlassTarget target={target} style={{ flex: 1 }}>
            <BackdropPlayback playing={focused}>
              <Backdrop />
            </BackdropPlayback>
            {scroll ? (
              <Animated.ScrollView
                key={step}
                onScroll={onScroll}
                scrollEventThrottle={16}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                  { paddingTop: top + 12, paddingBottom: bottom + 24, paddingHorizontal: 16, gap: 18, width: "100%", maxWidth, alignSelf: "center" },
                  contentStyle,
                ]}
              >
                {children}
              </Animated.ScrollView>
            ) : (
              <View style={[{ flex: 1, minHeight: 0 }, contentStyle]}>{children}</View>
            )}
          </GlassTarget>
          {!web && topBars}
          <GlassTargetContext.Provider value={target}>
            {footer ? footerHeight > 0 && <Veil height={footerHeight + VEIL} /> : dock && !wide && <Veil height={bottom + VEIL} />}
            {footer && (
              <View style={s.footer} onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}>
                {footer}
              </View>
            )}
            {dock && dock !== true && (
              <View pointerEvents="box-none" style={s.footer}>
                {dock}
              </View>
            )}
          </GlassTargetContext.Provider>
          {focused && theme.light === "immersive" && theme.motion && <LightSweep />}
        </View>
      </ScrollLightContext.Provider>
    </FrameContext.Provider>
  );
}

/** Material of the top bars. Clear at the start of the page, glass once the content slides under it. */
function BarGlass({ height }: { height: number }) {
  const theme = useTheme(), { scrollY } = useScreen();
  const presence = useDerivedValue(() => interpolate(scrollY.get(), [2, 30], [0, 1], "clamp"));
  const line = useAnimatedStyle(() => ({ opacity: presence.get() }));
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, height, pointerEvents: "none" }}>
      <Glass overlay radius={0} border={false} presence={presence} style={[StyleSheet.absoluteFill, { boxShadow: "none" }]} />
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: theme.lineStrong }, line]} />
    </View>
  );
}
/** Main action of a form, on glass so the form can pass under it. Goes in `footer`. */
export function FooterBar({ children }: PropsWithChildren) {
  const insets = useSafeAreaInsets();
  return (
    <Glass overlay radius={0} border={false} style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12 }}>
      <View style={{ width: "100%", maxWidth: 520, alignSelf: "center" }}>{children}</View>
    </Glass>
  );
}

/** Top bar. Its glass goes on under the row that `Screen` keeps fixed below, so both are one piece. */
export function ScreenHeader({
  title,
  subtitle,
  left,
  right,
  back = true,
  fallback = "/global",
  children,
}: {
  title?: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  back?: boolean;
  /** Where Back goes when the screen was opened from a link. */
  fallback?: Href;
  /** Replaces the title. */
  children?: ReactNode;
}) {
  const router = useRouter(), insets = useSafeAreaInsets(), { top } = useScreen(), { kit } = useText(), { header: height } = useBars();
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <BarGlass height={top} />
      <View style={[s.bar, { height }, !back && !left && !children && { paddingLeft: 16 }]}>
        {back && <IconButton icon="back" label={kit.back} onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))} />}
        {left}
        <View style={{ flex: 1, minWidth: 0 }}>
          {children ?? (
            <>
              <T variant="subheading" numberOfLines={subtitle ? 1 : 2}>{title}</T>
              {!!subtitle && <T variant="caption" tone="muted" numberOfLines={1}>{subtitle}</T>}
            </>
          )}
        </View>
        {!!right && <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>{right}</View>}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  header: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 1 },
  footer: { position: "absolute", bottom: 0, left: 0, right: 0 },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10 },
});
