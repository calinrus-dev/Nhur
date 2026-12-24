import type { ReactNode } from "react";
import { View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { messageLine, messageSpeaker, plainText, shortWhen } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useConversationSignals } from "@/data/realtime";
import { useChannel, useOwnerId, useSpace, type ConversationSummary } from "@/data/social/selectors";
import { channelIcon } from "@/features/channels/channel-kinds";
import { useSocialSelector } from "@/features/social/social-context";
import { Avatar, Counter, gradient, Icon, MemberAvatar, Press, SpaceIcon, SwipeRow, T, useTheme } from "@/ui";
import { TypingDots, typingText } from "./chat-top";

export interface InboxRowProps {
  item: ConversationSummary;
  now: number;
  pinned: boolean;
  muted: boolean;
  /** What is new speaks to this person: a direct, a mention or an answer. */
  calls: boolean;
  selected: boolean;
  /** Listens to who is writing. Only for the ones at the top. */
  live: boolean;
  onOpen: () => void;
  onMore: () => void;
  onRead: () => void;
  onPin: () => void;
  onMute: () => void;
}
export function InboxRow({ item, now, pinned, muted, calls, selected, live, onOpen, onMore, onRead, onPin, onMute }: InboxRowProps) {
  const theme = useTheme();
  const space = useSpace(item.spaceId), channel = useChannel(item.kind === "channel" ? item.id : null);
  const draft = useSocialSelector((s) => s.messageDrafts?.[item.id] ?? "");
  const line = useSocialSelector((s) => (item.last ? messageLine(s, item.last) : (channel?.topic || channel?.description || "")));
  const own = useSocialSelector((s) => item.last?.authorId === s.ownerId);
  const direct = item.kind === "direct";
  const spoken = item.last && !item.last.deletedAt && item.last.kind !== "system" ? item.last : null;
  const speaker = !spoken ? "" : own && !spoken.mask ? "Tú: " : direct ? "" : `${messageSpeaker(spoken)}: `;
  const fresh = item.unread > 0 && !muted, urgent = fresh && calls;
  const people = useSocialSelector((s) => (item.kind === "conversation" ? (s.conversations?.find((group) => group.id === item.id)?.participantIds ?? []) : none));
  const place = [space?.name, people.length ? `Grupo de ${people.length}` : ""].filter(Boolean).join(" · ");
  const preview = draft
    ? <T variant="callout" tone="muted" numberOfLines={1}><T variant="callout" weight="semibold" tone="warning">Borrador: </T>{plainText(draft).replace(/\s+/g, " ")}</T>
    : (
      <T variant="callout" weight={fresh ? "medium" : "regular"} tone={fresh ? "ink" : "muted"} numberOfLines={1}>
        {!!speaker && <T variant="callout" weight="semibold" tone={fresh ? "ink" : "muted"}>{speaker}</T>}{line}
      </T>
    );
  return (
    <SwipeRow
      onRight={item.unread > 0 ? { icon: "checkAll", label: "Leído", onPress: onRead } : undefined}
      left={[
        { icon: muted ? "bell" : "bellOff", label: muted ? "Avisar" : "Silenciar", onPress: onMute },
        { icon: pinned ? "pinOff" : "pin", label: pinned ? "Soltar" : "Fijar", onPress: onPin },
      ]}
    >
      <Press
        label={`${item.name}${place ? `, ${place}` : ""}. ${urgent ? "Te hablan a ti. " : ""}${item.unread ? `${item.unread} sin leer. ` : ""}${pinned ? "Fijado. " : ""}${muted ? "Silenciado. " : ""}${speaker}${line}`}
        hint="Mantén pulsado para más opciones"
        selected={selected}
        onPress={onOpen}
        onLongPress={onMore}
        pressScale={0.985}
        hoverStyle={{ backgroundColor: theme.wash }}
        style={{
          minHeight: 78, flexDirection: "row", alignItems: "center", gap: 13, paddingLeft: 13, paddingRight: 11, paddingVertical: 10, borderRadius: theme.radius.md, overflow: "hidden",
          backgroundColor: selected ? theme.washStrong : urgent ? theme.wash : fresh ? theme.glassFill : "transparent",
        }}
      >
        {urgent && <View style={[{ position: "absolute", left: 0, top: 12, bottom: 12, width: 3.5, borderRadius: 2, backgroundColor: theme.accent }, gradient(`linear-gradient(180deg, ${theme.accent}, ${theme.accentAlt})`)]} />}
        <View style={{ opacity: muted && !selected ? 0.62 : 1 }}>
          {direct ? <MemberAvatar userId={item.id.slice(3)} name={item.name} size={54} shape="circle" />
            : space ? <SpaceIcon space={space} size={54} />
              : <GroupFace people={people} />}
          {channel && spoken && !own && (
            // Who spoke last, over the place where they did.
            <View style={{ position: "absolute", right: -6, bottom: -5, borderRadius: 14, borderWidth: 2, borderColor: theme.canvas }}>
              {spoken.mask
                ? <Avatar name={spoken.mask.name} picture={spoken.mask.avatar} color={spoken.mask.color} size={24} shape="circle" />
                : <MemberAvatar userId={spoken.authorId} spaceId={item.spaceId} name={spoken.authorName} size={24} shape="circle" />}
            </View>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {channel && <Icon name={channelIcon(channel)} size={15} color={fresh ? theme.accentInk : theme.inkMuted} />}
            <T variant="subheading" weight={fresh ? "display" : "semibold"} tone={muted ? "muted" : "ink"} numberOfLines={1} style={{ flexShrink: 1 }}>{item.name}</T>
            {muted && <Icon name="bellOff" size={14} color={theme.inkFaint} />}
            {pinned && <Icon name="pin" size={13} color={theme.inkFaint} />}
            <View style={{ flex: 1 }} />
            {item.last && <T variant="caption" weight={fresh ? "semibold" : "regular"} tone={urgent ? "accent" : "faint"}>{shortWhen(item.last.createdAt, now)}</T>}
          </View>
          {!!place && <T variant="caption" tone="faint" numberOfLines={1}>{place}</T>}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}>{live ? <LivePreview id={item.id}>{preview}</LivePreview> : preview}</View>
            {item.unread > 0 && (
              <Animated.View key={item.unread} entering={theme.motion ? ZoomIn.springify().damping(14).stiffness(320) : undefined} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                {urgent && !direct && <Icon name="at" size={17} color={theme.accentInk} strokeWidth={2.4} />}
                {urgent ? <Counter value={item.unread} style={{ minWidth: 22, height: 22, borderRadius: 11 }} /> : (
                  <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(theme.ink, fresh ? 0.2 : 0.1) }}>
                    <T variant="micro" weight="semibold" tone={fresh ? "ink" : "muted"}>{item.unread > 99 ? "99+" : item.unread}</T>
                  </View>
                )}
              </Animated.View>
            )}
          </View>
        </View>
      </Press>
    </SwipeRow>
  );
}
const none: string[] = [];
/** The first two others, one over the other. */
export function GroupFace({ people, size = 54 }: { people: readonly string[]; size?: number }) {
  const theme = useTheme(), ownerId = useOwnerId();
  const [first, second] = people.filter((id) => id !== ownerId);
  const face = Math.round(size * 0.66);
  return (
    <View style={{ width: size, height: size }}>
      {second && <View style={{ position: "absolute", right: 0, top: 0 }}><MemberAvatar userId={second} size={face} shape="circle" /></View>}
      {first && <View style={{ position: "absolute", left: 0, bottom: 0, borderRadius: 21, borderWidth: 2, borderColor: theme.canvas }}><MemberAvatar userId={first} size={face} shape="circle" /></View>}
    </View>
  );
}
function LivePreview({ id, children }: { id: string; children: ReactNode }) {
  const theme = useTheme(), { typing } = useConversationSignals(id);
  if (!typing.length) return children;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <T variant="callout" tone="accent" numberOfLines={1} style={{ flexShrink: 1 }}>{typingText(typing)}</T>
      <TypingDots color={theme.accentInk} />
    </View>
  );
}
