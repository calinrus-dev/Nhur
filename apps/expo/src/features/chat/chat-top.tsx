import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { cancelAnimation, FadeInDown, FadeInUp, FadeOutUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { messageLine, messageSpeaker, searchMessages, shortWhen, type SocialMessage } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import type { TypingPerson } from "@/data/realtime";
import { useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { easeOut, Empty, Glass, Icon, IconButton, MemberAvatar, Avatar, Press, SearchField, T, useGlowClock, useTheme } from "@/ui";
import { LegendList } from "@legendapp/list/react-native";
import { Bubble, bubbleLook } from "./bubble";
import { useChat, useChatUi } from "./chat-context";
import { ChatSheet } from "./chat-sheet";

export function TypingDots({ color }: { color: string }) {
  const { breath } = useGlowClock();
  const left = useAnimatedStyle(() => ({ opacity: 0.3 + breath.get() * 0.7 }));
  const middle = useAnimatedStyle(() => ({ opacity: 1 - Math.abs(breath.get() - 0.5) }));
  const right = useAnimatedStyle(() => ({ opacity: 1 - breath.get() * 0.7 }));
  const dot = { width: 4, height: 4, borderRadius: 2, backgroundColor: color };
  return (
    <View aria-hidden style={{ flexDirection: "row", gap: 3, alignItems: "center" }}>
      <Animated.View style={[dot, left]} />
      <Animated.View style={[dot, middle]} />
      <Animated.View style={[dot, right]} />
    </View>
  );
}
export const typingText = (people: TypingPerson[]) =>
  people.length === 1 ? `${people[0].name} escribe` : people.length === 2 ? `${people[0].name} y ${people[1].name} escriben` : `${people.length} personas escriben`;

/** Who writes, at the end of the conversation and in the place of the message that is coming. */
export function TypingBubble({ people }: { people: TypingPerson[] }) {
  const theme = useTheme(), { spaceId, kind } = useChat();
  if (!people.length) return null;
  const look = bubbleLook(theme, false);
  return (
    <Animated.View
      aria-hidden
      entering={theme.motion ? FadeInDown.springify().damping(18).stiffness(300) : undefined}
      style={{ flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 10, paddingTop: 12 }}
    >
      {kind !== "direct" && (
        <View style={{ flexDirection: "row" }}>
          {people.slice(0, 3).map((person, index) => (
            <View key={person.userId} style={{ marginLeft: index ? -14 : 0 }}><MemberAvatar userId={person.userId} spaceId={spaceId} name={person.name} size={36} /></View>
          ))}
        </View>
      )}
      <Bubble mine={false} first last look={look}>
        <View style={{ height: 22, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 2 }}>
          {[0, 1, 2].map((order) => <Bounce key={order} order={order} color={look.ink} />)}
        </View>
      </Bubble>
    </Animated.View>
  );
}
function Bounce({ order, color }: { order: number; color: string }) {
  const theme = useTheme(), at = useSharedValue(0);
  useEffect(() => {
    if (!theme.motion) return;
    at.set(withDelay(order * 140, withRepeat(withSequence(withTiming(1, { duration: 280, easing: easeOut }), withTiming(0, { duration: 420 }), withTiming(0, { duration: 260 })), -1)));
    return () => cancelAnimation(at);
  }, [at, order, theme.motion]);
  const style = useAnimatedStyle(() => ({ opacity: 0.5 + at.get() * 0.5, transform: [{ translateY: at.get() * -6 }] }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }, style]} />;
}

export const useChatPins = () => {
  const { id } = useChat();
  return useSocialSelector((s) =>
    (s.pins ?? [])
      .filter((pin) => pin.channelId === id)
      .sort((a, b) => b.pinnedAt.localeCompare(a.pinnedAt))
      .flatMap((pin) => s.messages.find((message) => message.id === pin.messageId && !message.deletedAt) ?? []),
  );
};
/** Pinned messages, one at a time. Each touch goes to one and prepares the next. */
export function PinnedBar({ top }: { top: number }) {
  const theme = useTheme(), { jumpTo, ui } = useChat(), store = useSocialStore();
  const pins = useChatPins();
  const [turn, setTurn] = useState(0);
  if (!pins.length) return null;
  const pin = pins[turn % pins.length];
  return (
    <Animated.View entering={theme.motion ? FadeInUp.duration(200) : undefined} exiting={theme.motion ? FadeOutUp.duration(140) : undefined} style={{ position: "absolute", top, left: 0, right: 0 }}>
      {/* Joined to the header, so nothing shows between the two. */}
      <Glass solid radius={0} border={false} style={{ borderBottomWidth: 1, borderBottomColor: theme.line, flexDirection: "row", alignItems: "center", paddingHorizontal: 6 }}>
        <Press
          label={`Fijado: ${messageSpeaker(pin)}, ${messageLine(store.getState(), pin)}`}
          pressScale={0.99}
          onPress={() => {
            jumpTo(pin.id);
            setTurn((turn + 1) % pins.length);
          }}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingLeft: 11, paddingVertical: 6 }}
        >
          <View style={{ width: 3, height: 30, gap: 2 }}>
            {pins.slice(0, 4).map((item, index) => (
              <View key={item.id} style={{ flex: 1, borderRadius: 2, backgroundColor: index === Math.min(3, turn % pins.length) ? theme.accentInk : withAlpha(theme.accentInk, 0.3) }} />
            ))}
          </View>
          <Animated.View key={pin.id} entering={theme.motion ? FadeInUp.duration(170) : undefined} style={{ flex: 1 }}>
            <T variant="caption" weight="semibold" tone="accent" numberOfLines={1}>{messageSpeaker(pin)}</T>
            <T variant="caption" tone="muted" numberOfLines={1}>{messageLine(store.getState(), pin)}</T>
          </Animated.View>
        </Press>
        <IconButton icon="pin" label={pins.length === 1 ? "Ver lo fijado" : `Ver los ${pins.length} fijados`} size="sm" onPress={() => ui.setState({ info: true })} style={{ marginRight: 6 }} />
      </Glass>
    </Animated.View>
  );
}

/** A message in a list outside the conversation: search, pins. */
export function MessageLink({ message, now, onPress }: { message: SocialMessage; now: number; onPress: () => void }) {
  const theme = useTheme(), store = useSocialStore(), { spaceId } = useChat();
  const line = messageLine(store.getState(), message);
  return (
    <Press label={`${messageSpeaker(message)}: ${line}`} onPress={onPress} pressScale={0.985} hoverStyle={{ backgroundColor: theme.wash }} style={{ flexDirection: "row", gap: 11, paddingVertical: 9, paddingHorizontal: 10, borderRadius: theme.radius.md }}>
      {message.mask
        ? <Avatar name={message.mask.name} picture={message.mask.avatar} color={message.mask.color} size={38} />
        : <MemberAvatar userId={message.authorId} spaceId={spaceId} name={message.authorName} size={38} />}
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <T variant="label" numberOfLines={1} style={{ flex: 1 }}>{messageSpeaker(message)}</T>
          <T variant="caption" tone="faint">{shortWhen(message.createdAt, now)}</T>
        </View>
        <T variant="caption" tone="muted" numberOfLines={2}>{line}</T>
      </View>
    </Press>
  );
}

/** Search inside the open conversation. Mounted once. */
export function ChatSearch({ messages, hasOlder, loadOlder }: { messages: SocialMessage[]; hasOlder: boolean; loadOlder: () => void }) {
  const { ui } = useChat();
  const query = useChatUi((state) => state.search);
  return (
    <ChatSheet open={query !== null} onClose={() => ui.setState({ search: null })} title="Buscar en la conversación" size="tall" scroll={false}>
      <SearchBody query={query ?? ""} messages={messages} hasOlder={hasOlder} loadOlder={loadOlder} />
    </ChatSheet>
  );
}
function SearchBody({ query, messages, hasOlder, loadOlder }: { query: string; messages: SocialMessage[]; hasOlder: boolean; loadOlder: () => void }) {
  const { ui, jumpTo } = useChat(), store = useSocialStore(), theme = useTheme();
  const [now] = useState(() => Date.now());
  const found = searchMessages(store.getState(), messages, query);
  const older = hasOlder && (
    <Press label="Buscar en mensajes anteriores" onPress={loadOlder} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <Icon name="history" size={17} color={theme.accentInk} />
      <T variant="label" tone="accent">Buscar en mensajes anteriores</T>
    </Press>
  );
  return (
    <View style={{ flex: 1, minHeight: 0, paddingHorizontal: 14, gap: 8 }}>
      <SearchField autoFocus placeholder="Palabra, persona o #etiqueta" value={query} onChangeText={(text) => ui.setState({ search: text })} />
      {!!query.trim() && (
        <T variant="caption" tone="faint" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 6 }}>
          {found.length === 1 ? "1 resultado" : `${found.length} resultados`}
        </T>
      )}
      <LegendList
        data={found}
        keyExtractor={(message) => message.id}
        estimatedItemSize={64}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => (
          <MessageLink
            message={item}
            now={now}
            onPress={() => {
              ui.setState({ search: null });
              jumpTo(item.id);
            }}
          />
        )}
        ListEmptyComponent={<Empty icon="search" title={query.trim() ? "Nada por aquí" : "Encuentra ese momento"} body={query.trim() ? "Prueba con otra palabra o con el nombre de quien lo dijo." : "Busca por lo que se dijo o por quién lo dijo."} />}
        ListFooterComponent={older || null}
        style={{ flex: 1 }}
      />
    </View>
  );
}
