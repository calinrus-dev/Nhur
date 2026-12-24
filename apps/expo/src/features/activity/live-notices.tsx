import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeInUp, FadeOutUp, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import { hasConversationMark, quietHour } from "@nhur/domain";
import { useSound } from "@/components/sound-provider";
import { useSpace } from "@/data/social/selectors";
import { openMeasure } from "@/features/governance";
import { useSocialSelector, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { useDevicePrefs } from "@/hooks/use-device-prefs";
import { Glass, Icon, IconButton, MemberAvatar, Press, springs, T, ThemeScope, useTheme, useWide } from "@/ui";
import { noticeIcons } from "./activity-screen";
import { readNotices, useNoticeEvents, type NoticeEvent } from "./notices";

const SHOWN_MS = 6000;
/** Older than this, it comes from a history that has just been downloaded. */
const RECENT_MS = 10 * 60_000, REACTED_MS = 24 * 3_600_000;
interface Arrival { event: NoticeEvent; more: number }
const useArrival = create<{ arrival: Arrival | null }>(() => ({ arrival: null }));
const dismiss = () => useArrival.setState({ arrival: null });

/** Tells what has just happened while the person is elsewhere in the app. Goes once, in the root layout. */
export function LiveNotices() {
  const events = useNoticeEvents(), store = useSocialStore(), play = useSound();
  const pathname = usePathname(), { id } = useGlobalSearchParams<{ id?: string }>();
  const { ready, demo } = useSocialStatus(), synced = useSocialSelector((s) => s.lastSyncedAt !== null);
  const banners = useDevicePrefs((prefs) => prefs.banners);
  // Before the first copy arrives everything is history.
  const settled = ready && (demo || synced);
  const known = useRef<Set<string> | null>(null);
  const { arrival } = useArrival();
  const openChat = pathname === "/chat" ? id : undefined, reading = pathname === "/notifications";
  useEffect(() => {
    if (!settled) return;
    const before = known.current, now = Date.now();
    known.current = new Set(events.map((event) => event.id));
    if (!before) return;
    const state = store.getState();
    const fresh = events.filter((event) =>
      !before.has(event.id) &&
      now - Date.parse(event.order) < (event.at ? RECENT_MS : REACTED_MS) &&
      !(event.conversationId && hasConversationMark(state, event.conversationId, "muted")));
    if (!fresh.length || quietHour(state, new Date(now).getHours())) return;
    play("notification");
    // What is already in front of the person only sounds.
    const elsewhere = reading ? [] : fresh.filter((event) => !event.conversationId || event.conversationId !== openChat);
    if (banners && elsewhere.length) useArrival.setState({ arrival: { event: elsewhere[0], more: elsewhere.length - 1 } });
  }, [banners, events, openChat, play, reading, settled, store]);
  useEffect(() => {
    if (!arrival) return;
    const timer = setTimeout(dismiss, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [arrival]);
  // Another account must not find it.
  useEffect(() => dismiss, []);
  return arrival && (
    <ThemeScope spaceId={arrival.event.spaceId}>
      <Banner key={arrival.event.id} {...arrival} onGone={dismiss} />
    </ThemeScope>
  );
}
function Banner({ event, more, onGone }: Arrival & { onGone: () => void }) {
  const theme = useTheme(), insets = useSafeAreaInsets(), wide = useWide(), router = useRouter(), space = useSpace(event.spaceId);
  const drag = useSharedValue(0);
  const pan = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .onUpdate((touch) => drag.set(touch.translationY < 0 ? touch.translationY : touch.translationY * 0.2))
    .onEnd((touch) => {
      if (touch.translationY < -20 || touch.velocityY < -500) scheduleOnRN(onGone);
      else drag.set(withSpring(0, springs.snappy));
    });
  const follow = useAnimatedStyle(() => ({ transform: [{ translateY: drag.get() }] }));
  const text = event.plain ? event.does[0] : `${event.name} ${event.does[0]}`;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: wide ? "flex-end" : "center", paddingTop: insets.top + 8, paddingHorizontal: 12 }]}>
      <Animated.View entering={theme.motion ? FadeInUp.springify().damping(20).stiffness(260) : undefined} exiting={FadeOutUp.duration(160)} style={{ width: "100%", maxWidth: 420 }}>
        <GestureDetector gesture={pan}>
          <Animated.View style={follow}>
            <Glass overlay radius={theme.radius.lg} style={{ flexDirection: "row", alignItems: "center", paddingRight: 6 }}>
              <Press
                label={`${text}. Abrir`}
                role="link"
                pressScale={0.985}
                onPress={() => {
                  readNotices([event.id]);
                  onGone();
                  if (event.measureId) openMeasure(event.measureId);
                  else router.push(event.href);
                }}
                style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, padding: 10 }}
              >
                {event.plain ? <Icon name={noticeIcons[event.kind]} size={24} color={theme.accentInk} /> : <MemberAvatar userId={event.userId} spaceId={event.spaceId} name={event.name} size={38} />}
                <View accessibilityLiveRegion="polite" style={{ flex: 1, minWidth: 0 }}>
                  <T variant="label" weight="semibold" numberOfLines={1}>{text}</T>
                  {!!event.preview && <T variant="caption" tone="muted" numberOfLines={1}>{event.preview}</T>}
                  {(!!space || more > 0) && <T variant="caption" tone="faint" numberOfLines={1}>{[space?.name, more > 0 && `y ${more} más`].filter(Boolean).join(" · ")}</T>}
                </View>
              </Press>
              <IconButton icon="close" label="Descartar" size="sm" onPress={onGone} />
            </Glass>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </View>
  );
}
