/** Channels of a Space with their groups, unread marks and voice rooms. `compact` is for the side panel. */
import type { ReactNode } from "react";
import { View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useDerivedValue, withSpring } from "react-native-reanimated";
import { useRouter } from "expo-router";
import {
  canReadChannel,
  compareChannels,
  hasSpacePermission,
  memberView,
  messageLine,
  relativeTime,
  spaceChannelGroups,
  type PictureRef,
  type SocialChannel,
  type SocialState,
} from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { create } from "zustand";
import { useConversationList, type ConversationSummary } from "@/data/social/selectors";
import { SignalMark } from "@/features/shell/signal-mark";
import { signalText, useSignals } from "@/features/shell/unread";
import { useSocialSelector } from "@/features/social/social-context";
import { AvatarStack, Empty, Icon, Press, routes, springs, T, useGlowClock, useTheme } from "@/ui";
import { channelIcon, isRestricted, isRoom, kindInfo, kindInk } from "./channel-kinds";
import { openChannelMenu } from "./channel-menu";
import { useRememberChannel, useResumeChannel } from "./device-state";

const useCollapsed = create<{ closed: Record<string, boolean> }>(() => ({ closed: {} }));
const fold = (id: string) => useCollapsed.setState(({ closed }) => ({ closed: { ...closed, [id]: !closed[id] } }));
const searchable = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export type ChannelFilter = "all" | "unread" | "voice";
const readable = (state: SocialState, spaceId: string) =>
  state.channels.filter((channel) => channel.spaceId === spaceId && !channel.archivedAt && canReadChannel(state, channel)).sort(compareChannels);
/** Last message and unread count of each Channel. */
function useActivity(spaceId: string): Partial<Record<string, ConversationSummary>> {
  return Object.fromEntries(useConversationList(spaceId).map((conversation) => [conversation.id, conversation]));
}
export interface Talker { id: string; name: string; picture: PictureRef | null }
/** People inside each voice room of a Space. */
export function useTalkers(spaceId: string): Partial<Record<string, Talker[]>> {
  const rooms = useSocialSelector((s) =>
    (s.conversations ?? [])
      .filter((room) => room.kind === "voice" && room.spaceId === spaceId && room.channelId && room.participantIds.length > 0)
      // Strings keep the selection stable for the one-level comparison of the store.
      .map((room) =>
        JSON.stringify([
          room.channelId,
          room.participantIds.map((id) => {
            const { name, avatar } = memberView(s, id, spaceId);
            return { id, name, picture: avatar };
          }),
        ]),
      ),
  );
  return Object.fromEntries(rooms.map((room) => JSON.parse(room) as [string, Talker[]]));
}

export function ChannelList({ spaceId, compact = false, activeChannelId, query = "", filter = "all" }: { spaceId: string; compact?: boolean; activeChannelId?: string; query?: string; filter?: ChannelFilter }) {
  const theme = useTheme();
  const channels = useSocialSelector((s) => readable(s, spaceId));
  const groups = useSocialSelector((s) => spaceChannelGroups(s, spaceId));
  const activity = useActivity(spaceId), talkers = useTalkers(spaceId);
  const canManage = useSocialSelector((s) => {
    const space = s.spaces.find((item) => item.id === spaceId);
    return !!space && hasSpacePermission(s, space, "manage_channels");
  });
  const closed = useCollapsed((state) => state.closed);
  const needle = searchable(query.trim());
  const unread = (channel: SocialChannel) => activity[channel.id]?.unread ?? 0;
  const found = channels.filter(
    (channel) =>
      (!needle || searchable(`${channel.name} ${channel.topic ?? ""} ${channel.description}`).includes(needle)) &&
      (filter === "all" || (filter === "voice" ? isRoom(channel) : unread(channel) > 0)),
  );
  const layout = theme.motion ? LinearTransition.springify().damping(26).stiffness(260) : undefined;

  if (!found.length) {
    if (needle) return <Empty icon="search" title="Sin resultados" body={`Ningún Canal coincide con «${query.trim()}».`} />;
    if (filter === "unread") return <Empty icon="checkAll" title="Estás al día" body="No queda nada por leer en este Entorno." />;
    if (filter === "voice") return <Empty icon="headphones" title="Sin Canales de voz" body="Este Entorno todavía no tiene ninguno." />;
    return (
      <Empty
        icon="hash"
        title="Todavía no hay Canales"
        body={canManage ? "Crea el primero para empezar a conversar." : "Cuando el equipo cree uno, aparecerá aquí."}
        action={canManage ? { children: "Crear Canal", icon: "plus", href: routes.channelSettings(spaceId) } : undefined}
      />
    );
  }

  const sections = [
    { id: null as string | null, name: "" },
    ...groups.map((group) => ({ id: group.id as string | null, name: group.name })),
  ];
  return (
    <View style={{ gap: compact ? 8 : 12 }}>
      {sections.map((section) => {
        const rows = found.filter((channel) => (groups.some((group) => group.id === channel.groupId) ? channel.groupId : null) === section.id);
        if (!rows.length) return null;
        const folded = !needle && filter === "all" && section.id !== null && !!closed[section.id];
        const visible = folded ? rows.filter((channel) => unread(channel) || channel.id === activeChannelId) : rows;
        const list = visible.map((channel) => (
          <Animated.View
            key={channel.id}
            layout={layout}
            entering={theme.motion ? FadeIn.duration(180) : undefined}
            exiting={theme.motion ? FadeOut.duration(120) : undefined}
          >
            <ChannelRow channel={channel} activity={activity[channel.id]} talking={talkers[channel.id]} compact={compact} active={channel.id === activeChannelId} />
          </Animated.View>
        ));
        return (
          <Animated.View key={section.id ?? "none"} layout={layout} style={{ gap: 2 }}>
            {section.id !== null && <GroupHeader name={section.name} count={rows.length} folded={folded} onPress={() => fold(section.id!)} />}
            {compact ? list : list.length > 0 && <ChannelPanel>{list}</ChannelPanel>}
          </Animated.View>
        );
      })}
    </View>
  );
}

/** Quiet, steady surface: names are read over it and not over the living background. */
export function ChannelPanel({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ padding: 4, gap: 2, borderRadius: theme.radius.lg, borderCurve: "continuous", backgroundColor: withAlpha(theme.surface, theme.light === "reduced" ? 1 : 0.9), borderWidth: 1, borderColor: theme.line }}>
      {children}
    </View>
  );
}

/** What deserves a look today: where this person was, what they have not read and who is talking. */
export function ChannelHighlights({ spaceId, max = 4 }: { spaceId: string; max?: number }) {
  const channels = useSocialSelector((s) => readable(s, spaceId));
  const activity = useActivity(spaceId), talkers = useTalkers(spaceId), resume = useResumeChannel(spaceId);
  const urgency = (channel: SocialChannel) => (talkers[channel.id] ? 2 : 0) + (activity[channel.id]?.unread ? 1 : 0);
  const lively = channels
    .filter((channel) => channel.id !== resume?.channel.id && urgency(channel) > 0)
    .sort((a, b) => urgency(b) - urgency(a) || (activity[b.id]?.last?.createdAt ?? "").localeCompare(activity[a.id]?.last?.createdAt ?? ""))
    .slice(0, max - (resume ? 1 : 0));
  if (!resume && !lively.length) return null;
  return (
    <ChannelPanel>
      {resume && <ChannelRow channel={resume.channel} activity={activity[resume.channel.id]} note={resume.visited ? "Sigue donde lo dejaste" : "Lo que más se mueve"} />}
      {lively.map((channel) => <ChannelRow key={channel.id} channel={channel} activity={activity[channel.id]} talking={talkers[channel.id]} />)}
    </ChannelPanel>
  );
}

function GroupHeader({ name, count, folded, onPress }: { name: string; count: number; folded: boolean; onPress: () => void }) {
  const theme = useTheme();
  const turn = useDerivedValue(() => withSpring(folded ? -90 : 0, springs.snappy));
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));
  return (
    <Press label={`Grupo ${name}, ${count === 1 ? "1 Canal" : `${count} Canales`}`} expanded={!folded} haptic="select" pressScale={0.99} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 8 }}>
      <T variant="caption" weight="semibold" tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</T>
      <Animated.View style={chevron}><Icon name="chevronDown" size={14} color={theme.inkFaint} /></Animated.View>
      <View style={{ flex: 1 }} />
      {folded && <T variant="caption" tone="faint">{count}</T>}
    </Press>
  );
}

/** Someone is talking: a dot that breathes with the rest of the light. */
function LiveDot() {
  const theme = useTheme(), { breath } = useGlowClock();
  const pulse = useAnimatedStyle(() => ({ opacity: 0.15 + breath.get() * 0.35, transform: [{ scale: 1 + breath.get() * 0.9 }] }));
  const dot = { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.success } as const;
  return (
    <View style={dot}>
      {theme.motion && <Animated.View style={[dot, { position: "absolute" }, pulse]} />}
    </View>
  );
}

interface ChannelRowProps {
  channel: SocialChannel;
  activity?: ConversationSummary;
  talking?: Talker[];
  compact?: boolean;
  active?: boolean;
  /** Says why this Channel is here, over its name. */
  note?: string;
}
function ChannelRow({ channel, activity, talking = [], compact = false, active = false, note }: ChannelRowProps) {
  const theme = useTheme(), router = useRouter(), remember = useRememberChannel(), signal = useSignals().channels[channel.id];
  const { last } = activity ?? {}, unread = !!signal;
  const line = useSocialSelector((s) => (last && !compact ? messageLine(s, last) : ""));
  const speaker = useSocialSelector((s) => (!last ? "" : last.mask ? last.mask.name : last.authorId === s.ownerId ? "Tú" : last.authorName));
  const room = isRoom(channel), live = room && talking.length > 0, restricted = isRestricted(channel);
  const names = talking.map((person) => person.name).join(", ");
  const strong = unread || active || live;
  const label = [
    note,
    channel.name,
    kindInfo[channel.kind ?? "text"].label,
    restricted && "privado",
    signalText(signal),
    live && `hablando ahora: ${names}`,
    line && `${speaker}: ${line}`,
  ].filter(Boolean).join(", ");
  const open = () => {
    if (!room) remember(channel);
    router.push(room ? routes.call(channel.id) : routes.chat(channel.id));
  };
  const box = compact ? 24 : 40;
  return (
    <Press
      label={label}
      selected={active}
      pressScale={0.985}
      hoverStyle={{ backgroundColor: theme.fill }}
      onPress={open}
      onLongPress={() => openChannelMenu(channel.id)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: compact ? 9 : 12,
        minHeight: compact ? 44 : 60,
        paddingVertical: compact ? 5 : 8,
        paddingLeft: compact ? 10 : 11,
        paddingRight: 10,
        borderRadius: theme.radius.md,
        borderCurve: "continuous",
        backgroundColor: active ? theme.wash : live && !compact ? withAlpha(theme.success, 0.09) : "transparent",
      }}
    >
      {unread && <View style={{ position: "absolute", left: 0, top: "50%", width: 4, height: 22, marginTop: -11, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: theme.accentInk }} />}
      <View style={{ width: box, height: box, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: compact ? "transparent" : theme.fill }}>
        <Icon name={channelIcon(channel)} size={compact ? 17 : 19} color={active ? theme.accentInk : live ? theme.success : kindInk(theme, channel)} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        {!!note && <T variant="micro" weight="semibold" tone="accent">{note}</T>}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <T variant={compact ? "callout" : "body"} weight={strong ? "semibold" : "medium"} tone={strong || !compact ? "ink" : "muted"} numberOfLines={1} style={{ flexShrink: 1 }}>
            {channel.name}
          </T>
          {restricted && <Icon name="lock" size={12} color={theme.inkFaint} />}
        </View>
        {live ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 20 }}>
            <LiveDot />
            {compact && <AvatarStack people={talking} size={18} max={3} />}
            <T variant="caption" tone="success" numberOfLines={1} style={{ flexShrink: 1 }}>{names}</T>
          </View>
        ) : (
          !compact && (
            <T variant="caption" tone={unread ? "ink" : "muted"} numberOfLines={1}>
              {line ? `${speaker}: ${line}` : room ? "Nadie dentro. Estrénalo." : channel.topic || channel.description || "Sin mensajes todavía"}
            </T>
          )
        )}
      </View>
      {live && !compact ? (
        <AvatarStack people={talking} size={28} max={3} />
      ) : (
        (unread || (!compact && last)) && (
          <View style={{ alignItems: "flex-end", gap: 5 }}>
            {!compact && last && <T variant="micro" tone={unread ? "accent" : "faint"}>{relativeTime(last.createdAt)}</T>}
            <SignalMark signal={signal} />
          </View>
        )
      )}
    </Press>
  );
}
