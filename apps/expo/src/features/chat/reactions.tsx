import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, ZoomIn, ZoomOut } from "react-native-reanimated";
import { messageRights, type SocialMessage } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { useSocialSelector } from "@/features/social/social-context";
import { Chip, durations, easeOut, haptics, Icon, MemberAvatar, Press, Row, ScrollRow, springs, T, useTheme } from "@/ui";
import { useChat, useChatUi } from "./chat-context";
import { ChatSheet } from "./chat-sheet";
import { useMemberNames } from "./people";

export const quickReactions = ["❤️", "😂", "🔥", "😮", "😢", "👏"];
/** The most used first. On a tie each one keeps the place it arrived in. */
const entries = (reactions: SocialMessage["reactions"]) =>
  Object.entries(reactions ?? {}).filter(([, people]) => people.length).sort(([, a], [, b]) => b.length - a.length);

export function ReactionChips({ message, mine }: { message: SocialMessage; mine: boolean }) {
  const theme = useTheme(), { ownerId, react, ui } = useChat();
  const list = entries(message.reactions);
  // Counts that were already here do not celebrate themselves.
  const [before] = useState(() => new Map(list.map(([emoji, people]) => [emoji, people.length])));
  const allowed = useSocialSelector((s) => list.length > 0 && messageRights(s, message).react);
  if (!list.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 5, marginBottom: 2, justifyContent: mine ? "flex-end" : "flex-start" }}>
      {list.map(([emoji, people]) => (
        <Animated.View
          key={emoji}
          entering={theme.motion ? ZoomIn.springify().damping(12).stiffness(320) : undefined}
          exiting={theme.motion ? ZoomOut.duration(130) : undefined}
          layout={theme.motion ? LinearTransition.springify().damping(24).stiffness(300) : undefined}
        >
          <ReactionChip
            emoji={emoji}
            count={people.length}
            started={before.get(emoji) ?? 0}
            own={people.includes(ownerId)}
            onPress={() => react(message, emoji)}
            onLongPress={() => ui.setState({ reactions: message.id })}
          />
        </Animated.View>
      ))}
      {allowed && (
        <Animated.View layout={theme.motion ? LinearTransition.springify().damping(24).stiffness(300) : undefined}>
          <Press
            label="Añadir otra reacción"
            pressScale={0.86}
            hitSlop={{ top: 6, bottom: 6, right: 6 }}
            onPress={() => ui.setState({ picking: message })}
            style={{ width: 38, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.line, backgroundColor: withAlpha(theme.raised, 0.85) }}
          >
            <Icon name="smile" size={17} color={theme.inkMuted} />
            <View style={{ position: "absolute", right: 5, bottom: 5, width: 11, height: 11, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: theme.raised }}>
              <Icon name="plus" size={10} color={theme.ink} strokeWidth={3} />
            </View>
          </Press>
        </Animated.View>
      )}
    </View>
  );
}
function ReactionChip({ emoji, count, started, own, onPress, onLongPress }: { emoji: string; count: number; started: number; own: boolean; onPress: () => void; onLongPress: () => void }) {
  const theme = useTheme();
  const [seen, setSeen] = useState(started), [jumps, setJumps] = useState(0);
  if (count !== seen) {
    setSeen(count);
    if (count > seen) setJumps(jumps + 1);
  }
  const hop = useSharedValue(0);
  useEffect(() => {
    if (jumps && theme.motion) hop.set(withSequence(withTiming(1, { duration: 130, easing: easeOut }), withSpring(0, springs.bouncy)));
  }, [hop, jumps, theme.motion]);
  const jump = useAnimatedStyle(() => ({ transform: [{ translateY: hop.get() * -9 }, { scale: 1 + hop.get() * 0.45 }, { rotate: `${hop.get() * -12}deg` }] }));
  return (
    <Press
      label={`${emoji}, ${count === 1 ? "1 persona" : `${count} personas`}`}
      hint="Mantén pulsado para ver quién"
      selected={own}
      pressScale={0.86}
      hitSlop={{ top: 5, bottom: 5 }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{
        height: 34, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, borderRadius: 17, borderWidth: own ? 1.5 : 1,
        borderColor: own ? theme.accentInk : theme.line, backgroundColor: theme.raised,
        ...(own && theme.glow ? { boxShadow: `0 0 ${Math.round(14 * theme.glow)}px ${withAlpha(theme.accent, 0.4 * theme.glow)}` } : {}),
      }}
    >
      <Animated.View style={jump}>
        <T allowFontScaling={false} style={{ fontSize: 18, lineHeight: 24 }}>{emoji}</T>
      </Animated.View>
      <Animated.View key={count} entering={theme.motion && jumps ? FadeInDown.duration(durations.base) : undefined}>
        <T variant="label" weight="semibold" tone={own ? "accent" : "muted"} style={{ fontVariant: ["tabular-nums"] }}>{count}</T>
      </Animated.View>
      {jumps > 0 && theme.motion && <Burst key={jumps} emoji={emoji} many={theme.light === "immersive"} />}
    </Press>
  );
}
const sparks = [[0, -52, 1], [-22, -38, 0.7], [22, -40, 0.75], [-11, -66, 0.55], [13, -70, 0.6]] as const;
/** Copies of the emoji that rise from the reaction that has just grown. */
function Burst({ emoji, many }: { emoji: string; many: boolean }) {
  return (
    <View aria-hidden style={{ position: "absolute", left: 10, top: 4, pointerEvents: "none" }}>
      {sparks.slice(0, many ? 5 : 1).map(([x, y, size]) => <Spark key={x} emoji={emoji} x={x} y={y} size={size} />)}
    </View>
  );
}
function Spark({ emoji, x, y, size }: { emoji: string; x: number; y: number; size: number }) {
  const rise = useSharedValue(0);
  useEffect(() => {
    rise.set(withTiming(1, { duration: 720, easing: easeOut }));
  }, [rise]);
  const style = useAnimatedStyle(() => {
    const at = rise.get();
    return { opacity: at < 0.45 ? Math.min(1, at * 8) : Math.max(0, 1 - (at - 0.45) / 0.5), transform: [{ translateX: at * x }, { translateY: at * y }, { scale: size * (0.6 + at * 0.7) }] };
  });
  return (
    <Animated.View style={[{ position: "absolute" }, style]}>
      <T allowFontScaling={false} style={{ fontSize: 20, lineHeight: 26 }}>{emoji}</T>
    </Animated.View>
  );
}

/** Who reacted to a message. Mounted once. */
export function ReactionSheet() {
  const { ui } = useChat();
  const id = useChatUi((state) => state.reactions);
  const [last, setLast] = useState(id);
  // Keeps the content while the sheet goes down.
  if (id && id !== last) setLast(id);
  const reactions = useSocialSelector((s) => s.messages.find((message) => message.id === last)?.reactions);
  return (
    <ChatSheet open={!!id} onClose={() => ui.setState({ reactions: null })} title="Reacciones">
      {last && <ReactionPeople key={last} list={entries(reactions)} />}
    </ChatSheet>
  );
}
function ReactionPeople({ list }: { list: [string, string[]][] }) {
  const { spaceId, ui } = useChat();
  const [filter, setFilter] = useState<string | null>(null);
  const rows = list.filter(([emoji]) => !filter || emoji === filter).flatMap(([emoji, people]) => people.map((userId) => ({ emoji, userId })));
  const people = useMemberNames(rows.map((row) => row.userId), spaceId);
  if (!list.length) return <T tone="muted">Todavía no hay reacciones.</T>;
  return (
    <>
      <ScrollRow label="Reacciones" bleed={20}>
        <Chip selected={!filter} onPress={() => setFilter(null)}>Todas</Chip>
        {list.map(([emoji, who]) => (
          <Chip key={emoji} selected={filter === emoji} onPress={() => setFilter(emoji)}>{`${emoji} ${who.length}`}</Chip>
        ))}
      </ScrollRow>
      <View style={{ marginHorizontal: -8 }}>
        {rows.map(({ emoji, userId }, index) => (
          <Row
            key={emoji + userId}
            title={people[index].name}
            left={<MemberAvatar userId={userId} spaceId={spaceId} size={38} />}
            right={<T style={{ fontSize: 22, lineHeight: 28 }}>{emoji}</T>}
            onPress={() => {
              haptics.select();
              ui.setState({ reactions: null });
              openMemberSheet(userId, spaceId);
            }}
          />
        ))}
      </View>
    </>
  );
}
