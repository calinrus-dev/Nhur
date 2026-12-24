import { useEffect, useRef, useState, type RefObject } from "react";
import { ActivityIndicator, View } from "react-native";
import { LegendList, type LegendListRef } from "@legendapp/list/react-native";
import Animated, { FadeInDown, FadeOutDown, useDerivedValue, useSharedValue, ZoomIn } from "react-native-reanimated";
import { chatRows, dayLabel, rowOfMessage, sameChatRow, type ChatRow } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import type { TypingPerson } from "@/data/realtime";
import type { MessageHistory } from "@/data/social/selectors";
import { Counter, Empty, Glass, Icon, ListColumn, Press, T, toast, useScreen, useScreenScroll, useTheme } from "@/ui";
import { BubbleFlow } from "./bubble";
import { useChat, useChatUi } from "./chat-context";
import { TypingBubble, useChatPins } from "./chat-top";
import { MessageRow } from "./message-row";

/** Where each conversation was left, while the app is open. Without an entry it was left at its end. */
const places = new Map<string, string>();
export const leftAt = (id: string) => places.get(id);
const nearTop = 700;
/** On entering, it takes this long at most to know whether there are older messages. */
const settleMs = 2500;
/** A quote can point very far back. Past this many pages it is not worth the wait. */
const maxPages = 12;
/** The conversation from its end upwards. Older pages join above without moving what is being read. */
export function MessageList({ history, unreadFrom, unreadCount, startAt, typing, composerHeight, settled, listRef, onEndChange, onDrag, emptyTitle, emptyBody }: {
  history: MessageHistory;
  unreadFrom: string | null;
  /** What was new on entering. Later messages, one's own included, do not add to it. */
  unreadCount: number;
  /** Message to open the conversation at. It opens at its end without one. */
  startAt: string | null;
  typing: TypingPerson[];
  composerHeight: number;
  /** Room covered at the top while the conversation is raised by the keyboard. */
  settled: number;
  listRef: RefObject<LegendListRef | null>;
  onEndChange: (atEnd: boolean) => void;
  onDrag: () => void;
  emptyTitle: string;
  emptyBody: string;
}) {
  const theme = useTheme(), { id } = useChat(), { top, scrollY } = useScreen(), onScreenScroll = useScreenScroll();
  const { messages, hasOlder, loadingOlder, loadOlder } = history;
  const [now] = useState(() => Date.now());
  const [atEnd, setAtEnd] = useState(!startAt), [high, setHigh] = useState(true);
  // Counts from the last message seen, so what arrives while reading above is announced.
  const [seen, setSeen] = useState(() => (startAt && unreadFrom ? messages[messages.findIndex((message) => message.id === unreadFrom) - 1] : messages.at(-1))?.id);
  const last = messages.at(-1)?.id;
  if (atEnd && seen !== last) setSeen(last);
  const seenAt = messages.findLastIndex((message) => message.id === seen);
  const missed = atEnd || seenAt < 0 ? 0 : messages.length - 1 - seenAt;
  const rows = chatRows(messages, unreadFrom), pinned = useChatPins().length > 0;
  const [start] = useState(() => {
    const index = startAt ? rowOfMessage(rows, startAt) : -1;
    // The line that announces what is new stays in view, under the header.
    return index < 0 ? undefined : { index, viewOffset: startAt === unreadFrom ? top + 64 : 0 };
  });
  const resized = useSharedValue(0);
  const moved = useDerivedValue(() => scrollY.get() + resized.get() / 1000);
  const reach = (end: boolean) => {
    if (end === atEnd) return;
    setAtEnd(end);
    onEndChange(end);
    if (end) places.delete(id);
  };
  const toEnd = () => void listRef.current?.scrollToEnd({ animated: theme.motion });
  return (
    <BubbleFlow.Provider value={moved}>
      <View style={{ flex: 1 }}>
        <LegendList
          ref={listRef}
          data={rows}
          keyExtractor={(row) => row.id}
          getItemType={(row) => (row.kind === "message" ? (row.message.kind ?? "text") : row.kind)}
          itemsAreEqual={sameChatRow}
          renderItem={({ item }) => <ListColumn width={860}><ChatRowView row={item} now={now} unreadCount={unreadCount} /></ListColumn>}
          estimatedItemSize={70}
          drawDistance={500}
          alignItemsAtEnd
          initialScrollAtEnd={!start}
          initialScrollIndex={start}
          onReady={() => {
            // A conversation that fits whole never scrolls.
            if (listRef.current?.getState().isAtEnd) reach(true);
          }}
          onItemSizeChanged={() => resized.set(resized.get() + 1)}
          onFirstVisibleItemChanged={({ item }) => {
            if (!atEnd && item.kind === "message") places.set(id, item.id);
          }}
          maintainScrollAtEnd={{ animated: theme.motion }}
          maintainScrollAtEndThreshold={0.12}
          maintainVisibleContentPosition={{ data: true, size: true }}
          onStartReached={() => {
            if (hasOlder && !loadingOlder) loadOlder();
          }}
          onStartReachedThreshold={1.2}
          onScroll={(event) => {
            onScreenScroll(event as Parameters<typeof onScreenScroll>[0]);
            const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
            reach(contentSize.height - layoutMeasurement.height - contentOffset.y < 90);
            if (contentOffset.y < nearTop !== high) setHigh(contentOffset.y < nearTop);
          }}
          onScrollBeginDrag={onDrag}
          scrollEventThrottle={16}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={hasOlder || loadingOlder ? null : <Empty icon="chat" title={emptyTitle} body={emptyBody} />}
          ListHeaderComponent={
            <View style={{ paddingTop: top + (pinned ? 58 : 0) + (high ? settled : 0) + 8, minHeight: 34, alignItems: "center", justifyContent: "flex-end" }}>
              {loadingOlder && <ActivityIndicator color={theme.accentInk} style={{ paddingVertical: 10 }} />}
            </View>
          }
          ListFooterComponent={
            <View style={{ paddingBottom: composerHeight + 14 }}>
              <ListColumn width={860}><TypingBubble people={typing} /></ListColumn>
            </View>
          }
          style={{ flex: 1 }}
        />
        {!atEnd && (
          <Animated.View entering={theme.motion ? FadeInDown.duration(180) : undefined} exiting={theme.motion ? FadeOutDown.duration(140) : undefined} style={{ position: "absolute", right: 14, bottom: composerHeight + 12 }}>
            <Press label={missed ? `Ir al final. ${missed} mensajes nuevos` : "Ir al final"} onPress={toEnd} pressScale={0.88} style={{ width: 46, height: 46, alignItems: "center", justifyContent: "center" }}>
              <Glass solid radius={23} glow={missed ? 0.5 : 0} style={{ position: "absolute", inset: 0 }} />
              <Icon name="chevronDown" size={23} color={theme.ink} />
              {missed > 0 && (
                <Animated.View key={missed} entering={theme.motion ? ZoomIn.springify().damping(13) : undefined} style={{ position: "absolute", top: -7, alignSelf: "center" }}>
                  <Counter value={missed} />
                </Animated.View>
              )}
            </Press>
          </Animated.View>
        )}
        <JumpTo rows={rows} listRef={listRef} history={history} />
      </View>
    </BubbleFlow.Provider>
  );
}
function ChatRowView({ row, now, unreadCount }: { row: ChatRow; now: number; unreadCount: number }) {
  const theme = useTheme();
  if (row.kind === "message") return <MessageRow row={row} />;
  if (row.kind === "day")
    return (
      <View style={{ alignItems: "center", paddingTop: 18, paddingBottom: 6 }}>
        <View style={{ paddingHorizontal: 13, paddingVertical: 5, borderRadius: 14, backgroundColor: withAlpha(theme.canvas, 0.66), borderWidth: 1, borderColor: theme.line }}>
          <T variant="caption" weight="medium" tone="muted">{dayLabel(row.at, now)}</T>
        </View>
      </View>
    );
  const line = <View style={{ flex: 1, height: 1, backgroundColor: withAlpha(theme.accent, 0.6) }} />;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4 }}>
      {line}
      <T variant="caption" weight="semibold" tone="accent">{unreadCount === 1 ? "1 mensaje nuevo" : `${unreadCount} mensajes nuevos`}</T>
      {line}
    </View>
  );
}
/** Follows the requests to go to a message, loading older pages until it appears. */
function JumpTo({ rows, listRef, history }: { rows: ChatRow[]; listRef: RefObject<LegendListRef | null>; history: MessageHistory }) {
  const theme = useTheme();
  const target = useChatUi((ui) => ui.highlight);
  const done = useRef(0), search = useRef({ turn: 0, pages: 0 });
  const index = target ? rowOfMessage(rows, target.id) : -1;
  const { hasOlder, loadingOlder, loadOlder } = history;
  useEffect(() => {
    if (!target || done.current === target.turn) return;
    if (index >= 0) {
      done.current = target.turn;
      void listRef.current?.scrollToIndex({ index, viewPosition: 0.4, animated: theme.motion });
      return;
    }
    if (loadingOlder) return;
    if (search.current.turn !== target.turn) search.current = { turn: target.turn, pages: 0 };
    if (hasOlder && search.current.pages++ < maxPages) return loadOlder();
    const timer = setTimeout(() => {
      done.current = target.turn;
      toast.info("Ese mensaje ya no está a mano.");
    }, hasOlder ? 0 : settleMs);
    return () => clearTimeout(timer);
  }, [hasOlder, index, listRef, loadOlder, loadingOlder, target, theme.motion]);
  return null;
}
