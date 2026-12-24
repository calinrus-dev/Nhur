import { useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from "react";
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { usePathname, useRouter, type Href } from "expo-router";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { MyMeasures } from "@/features/governance";
import { StreakFlame } from "@/features/rewards/flame";
import { daysText } from "@/features/rewards/streaks";
import { useVisits } from "@/features/rewards/use-visits";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { useText } from "@/i18n";
import { AvatarStack, durations, easeOut, Glass, Icon, MemberAvatar, MemberName, Press, routes, Row, Segmented, springs, T, useTheme } from "@/ui";
import { openStatus } from "./status-sheet";

const useDrawer = create<{ open: boolean }>(() => ({ open: false }));
/** Side panel with what is yours and nobody else sees. */
export const openDrawer = () => useDrawer.setState({ open: true });
const close = () => useDrawer.setState({ open: false });

const web = Platform.OS === "web";
const mainTabs = new Set(["/global", "/spaces", "/chats", "/profile"]);
/** Opens the panel by sliding from the left edge of a main tab. Deeper screens keep that gesture to go back. */
export function EdgeSwipe({ children }: PropsWithChildren) {
  const active = mainTabs.has(usePathname());
  const swipe = Gesture.Pan()
    .enabled(active)
    // Android keeps the first points of the edge for its own Back gesture, so the area goes further in.
    .hitSlop(web ? undefined : { left: 0, width: 64 })
    .activeOffsetX(16)
    .failOffsetX(-8)
    .failOffsetY([-14, 14])
    .onStart(() => scheduleOnRN(openDrawer));
  if (!web) return <GestureDetector gesture={swipe}><View collapsable={false} style={s.fill}>{children}</View></GestureDetector>;
  return (
    <View style={s.fill}>
      {children}
      {active && <GestureDetector gesture={swipe} touchAction="pan-y"><View style={s.edge} /></GestureDetector>}
    </View>
  );
}

export function DrawerHost() {
  const { open } = useDrawer();
  const [mounted, setMounted] = useState(false);
  if (open && !mounted) setMounted(true);
  return mounted ? <Drawer open={open} onGone={() => setMounted(false)} /> : null;
}
function Drawer({ open, onGone }: { open: boolean; onGone: () => void }) {
  const theme = useTheme(), insets = useSafeAreaInsets(), frame = useWindowDimensions();
  const width = Math.min(340, frame.width - 44);
  const shown = useSharedValue(0), drag = useSharedValue(0);
  const panel = useRef<View>(null);
  useEffect(() => {
    if (open) {
      drag.set(0);
      shown.set(theme.motion ? withSpring(1, springs.smooth) : withTiming(1, { duration: durations.fast }));
    } else shown.set(withTiming(0, { duration: durations.base, easing: easeOut }, (finished) => finished && scheduleOnRN(onGone)));
    // The surface lives for one opening: only `open` drives it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!open) return;
    if (!web) {
      const back = BackHandler.addEventListener("hardwareBackPress", () => {
        close();
        return true;
      });
      return () => back.remove();
    }
    const root = panel.current as unknown as HTMLElement, before = document.activeElement as HTMLElement | null;
    root.focus({ preventScroll: true });
    const keys = (event: KeyboardEvent) => {
      // A sheet opened from here is outside the panel and handles its own keys.
      if (document.activeElement !== document.body && !root.contains(document.activeElement)) return;
      if (event.key === "Escape") return close();
      if (event.key !== "Tab") return;
      const stops = [...root.querySelectorAll<HTMLElement>('button, a[href], input, [tabindex="0"]')].filter((node) => node.tabIndex >= 0 && node.offsetParent !== null);
      const first = stops[0], end = stops.at(-1), current = document.activeElement;
      if (event.shiftKey ? current === first || current === root : current === end) {
        event.preventDefault();
        (event.shiftKey ? end : first)?.focus();
      }
    };
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("keydown", keys);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [open]);
  const pull = Gesture.Pan()
    .activeOffsetX(-12)
    .failOffsetX(12)
    .failOffsetY([-14, 14])
    .onUpdate((event) => drag.set(Math.min(0, event.translationX)))
    .onEnd((event) => {
      if (event.translationX < -70 || event.velocityX < -700) scheduleOnRN(close);
      else drag.set(withSpring(0, springs.smooth));
    });
  const scrim = useAnimatedStyle(() => ({ opacity: Math.min(1, shown.get()) * (1 + drag.get() / width) }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: Math.min(0, (shown.get() - 1) * (width + 20)) + drag.get() }] }));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? "auto" : "none"} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }, scrim]}>
        <Pressable accessibilityLabel="Cerrar" tabIndex={-1} style={StyleSheet.absoluteFill} onPress={close} />
      </Animated.View>
      <GestureDetector gesture={pull} touchAction="pan-y">
        <Animated.View ref={panel} role="dialog" aria-modal aria-label="Tu panel" tabIndex={web ? -1 : undefined} onAccessibilityEscape={close} style={[{ width, height: "100%", outlineWidth: 0 }, slide]}>
          <Glass solid radius={0} border={false} style={{ flex: 1, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 10 }}>
            <Panel />
          </Glass>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function Panel() {
  const theme = useTheme(), router = useRouter(), { update } = useSocialActions();
  const ownerId = useOwnerId(), me = useMember(ownerId);
  const masks = useSocialSelector((s) => (s.masks ?? []).filter((mask) => mask.ownerId === s.ownerId && !mask.archived));
  const status = useSocialSelector((s) => s.profile.card?.status), presence = useSocialSelector((s) => s.privacy?.status ?? "online");
  const mode = useSocialSelector((s) => s.mode);
  const { streak, done, visits } = useVisits(), { presence: presenceNames } = useText().shell;
  const go = (href: Href) => {
    close();
    router.push(href);
  };
  const line = (icon: Parameters<typeof Row>[0]["icon"], title: string, href: Href, right?: ReactNode) => <Row icon={icon} title={title} right={right} onPress={() => go(href)} />;
  return (
    <>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingBottom: 16 }}>
        <Press label={`Tu perfil, ${me.name}`} pressScale={0.98} onPress={() => go(routes.profile())} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 6, paddingLeft: 4 }}>
          <MemberAvatar userId={ownerId} size={58} presence={presence === "invisible" ? undefined : presence} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <MemberName name={me.name} look={me.cosmetics?.name} variant="heading" />
            <T variant="caption" tone="muted">Ver tu perfil</T>
          </View>
        </Press>
        <Press label={`Tu estado: ${status ? `${status.emoji} ${status.text}` : presenceNames[presence]}. Cambiar`} pressScale={0.98} onPress={openStatus} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 14, borderRadius: theme.radius.md, backgroundColor: theme.fill }}>
          <T variant="callout" numberOfLines={1} style={{ flex: 1 }}>{status ? `${status.emoji} ${status.text}` : "¿En qué andas?"}</T>
          <T variant="caption" tone="muted">{presenceNames[presence]}</T>
          <Icon name="edit" size={15} />
        </Press>
        <MyMeasures />
        <View style={{ marginHorizontal: -8 }}>
          {visits.length > 0 && (
            <Row
              left={<View style={{ width: 38, alignItems: "center" }}><StreakFlame days={streak} size={34} lit={done} /></View>}
              title="Recompensas"
              subtitle={streak ? `Racha de ${daysText(streak)}${done ? "" : ". Hoy falta tu visita"}` : "Empieza una racha hoy"}
              onPress={() => go(routes.rewards())}
            />
          )}
          {line("mask", "Tus Máscaras", routes.masks(), masks.length > 0 ? <AvatarStack people={masks.map(({ id, name, avatar }) => ({ id, name, picture: avatar }))} max={3} size={26} /> : undefined)}
          {line("books", "Biblioteca", routes.library())}
          {line("bookmark", "Guardadas", routes.saved())}
          {line("store", "Tienda", routes.store())}
          {line("sparkles", "Glow", routes.glow())}
        </View>
        <View style={{ gap: 8 }}>
          <T variant="label" tone="muted">Nivel de luz</T>
          <Segmented
            label="Nivel de luz"
            value={mode}
            onChange={(next) => void update((state) => ({ ...state, mode: next }))}
            options={[{ value: "reduced", label: "Calma" }, { value: "balanced", label: "Equilibrio" }, { value: "immersive", label: "Inmersivo" }]}
          />
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 8, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.lineStrong }}>
        {line("settings", "Ajustes", routes.settings())}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: 16 },
});
