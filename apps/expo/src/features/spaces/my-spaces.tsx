import type { ReactNode } from "react";
import { View } from "react-native";
import type { Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { hasConversationMark, messageLine, messageSpeaker, type SocialSpace } from "@nhur/domain";
import { useChannel, useConversationList, useMySpaces, useOwnerId, useSpace, type ConversationSummary } from "@/data/social/selectors";
import { channelIcon, isRoom } from "@/features/channels/channel-kinds";
import { useTalkers } from "@/features/channels/channel-list";
import { openChannelMenu } from "@/features/channels/channel-menu";
import { useRememberChannel } from "@/features/channels/device-state";
import { SignalMark } from "@/features/shell/signal-mark";
import { signalText, useSignals, type Signal } from "@/features/shell/unread";
import { useSocialSelector } from "@/features/social/social-context";
import { AvatarStack, Card, Icon, Press, Reveal, routes, SpaceIcon, T, ThemeScope, useTheme, useWide, type IconName } from "@/ui";
import { countLabel } from "./space-bits";

/** Channels with news under each Space. The rest are one touch further, in Canales. */
const NEWS = 3;

/** Your Spaces, the ones where something happens first, with what is new in each of them at hand. */
export function MySpacesList({ filter }: { filter: (space: SocialSpace) => boolean }) {
  const wide = useWide(), spaces = useMySpaces(), { spaces: signals } = useSignals(), conversations = useConversationList();
  const pinned = useSocialSelector((s) => conversations.filter((item) => item.kind === "channel" && hasConversationMark(s, item.id, "pinned")));
  const last = (space: SocialSpace) => conversations.findIndex((item) => item.spaceId === space.id && item.last);
  const weight = (space: SocialSpace) => (signals[space.id]?.calls ? 2 : signals[space.id]?.fresh ? 1 : 0);
  // Sorting is stable, so the ones that never had a message keep the order in which they were joined.
  const ordered = spaces.filter(filter).sort((a, b) => weight(b) - weight(a) || (last(a) < 0 ? Infinity : last(a)) - (last(b) < 0 ? Infinity : last(b)) || 0);
  return (
    <>
      {pinned.length > 0 && (
        <View style={{ gap: 8 }}>
          <T variant="label" tone="muted">A mano</T>
          <Card style={{ padding: 6, gap: 2 }}>
            {pinned.map((item) => <ThemeScope key={item.id} spaceId={item.spaceId}><NewsRow item={item} place /></ThemeScope>)}
          </Card>
        </View>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: 12 }}>
        {ordered.map((space, index) => (
          <Reveal key={space.id} index={index} style={{ flexBasis: wide ? "46%" : "100%", flexGrow: 1, minWidth: 0 }}>
            <ThemeScope spaceId={space.id}><MySpace space={space} atHand={pinned.map((item) => item.id)} /></ThemeScope>
          </Reveal>
        ))}
      </View>
    </>
  );
}

/** `atHand` are the Channels that are already at the top of the page. */
function MySpace({ space, atHand }: { space: SocialSpace; atHand: string[] }) {
  const router = useRouter(), signals = useSignals(), signal = signals.spaces[space.id];
  const channels = useConversationList(space.id).filter((item) => item.kind === "channel" && signals.channels[item.id] && !atHand.includes(item.id));
  const news = [...channels].sort((a, b) => signals.channels[b.id]!.calls - signals.channels[a.id]!.calls);
  const talkers = useTalkers(space.id), ownerId = useOwnerId();
  const rooms = useSocialSelector((s) => s.channels.filter((channel) => isRoom(channel) && talkers[channel.id]?.some((person) => person.id !== ownerId)).map((channel) => channel.id));
  const live = rooms[0];
  return (
    <Card style={{ padding: 6, gap: 2 }}>
      <Line
        label={[space.name, signalText(signal)].filter(Boolean).join(", ")}
        href={routes.space(space.id)}
        left={<SpaceIcon space={space} size={48} active={!!signal} />}
        title={space.name}
        big
        detail={space.onlineCount ? countLabel(space.onlineCount, "persona en línea", "personas en línea") : signal ? "Hay novedades" : "Al día"}
        signal={signal}
      />
      {live && <LiveRow channelId={live} people={talkers[live]!} />}
      {news.slice(0, NEWS).map((item) => <NewsRow key={item.id} item={item} />)}
      {news.length > NEWS && (
        <Press label={`Ver los ${news.length} Canales con novedades`} onPress={() => router.push(routes.channels(space.id))} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12 }}>
          <T variant="caption" weight="medium" tone="accent">{news.length - NEWS === 1 ? "Y 1 Canal más" : `Y ${news.length - NEWS} Canales más`}</T>
        </Press>
      )}
    </Card>
  );
}

/** A Channel with its last message. `place` says of which Space, where that is not already clear. */
function NewsRow({ item, place = false }: { item: ConversationSummary; place?: boolean }) {
  const channel = useChannel(item.id), space = useSpace(item.spaceId), signal = useSignals().channels[item.id], remember = useRememberChannel();
  const line = useSocialSelector((s) => (item.last ? `${item.last.authorId === s.ownerId && !item.last.mask ? "Tú" : messageSpeaker(item.last)}: ${messageLine(s, item.last)}` : ""));
  if (!channel) return null;
  return (
    <Line
      label={[item.name, place && space?.name, signalText(signal), line].filter(Boolean).join(". ")}
      href={routes.chat(item.id)}
      onOpen={() => remember(channel)}
      onMore={() => openChannelMenu(item.id)}
      icon={channelIcon(channel)}
      title={item.name}
      detail={place && !signal ? (space?.name ?? "") : line}
      signal={signal}
    />
  );
}
function LiveRow({ channelId, people }: { channelId: string; people: { id: string; name: string }[] }) {
  const channel = useChannel(channelId), theme = useTheme();
  if (!channel) return null;
  const names = people.map((person) => person.name).join(", ");
  return <Line label={`${channel.name}. Hablando ahora: ${names}`} href={routes.call(channelId)} icon="headphones" ink={theme.success} title={channel.name} detail={names} right={<AvatarStack people={people} size={24} max={3} />} />;
}

function Line({ label, href, onOpen, onMore, left, icon, ink, title, big = false, detail, signal, right }: {
  label: string; href: Href; onOpen?: () => void; onMore?: () => void; left?: ReactNode; icon?: IconName; ink?: string; title: string; big?: boolean; detail: string; signal?: Signal; right?: ReactNode;
}) {
  const theme = useTheme(), router = useRouter();
  return (
    <Press
      label={label}
      role="link"
      pressScale={0.985}
      hoverStyle={{ backgroundColor: theme.fill }}
      onPress={() => {
        onOpen?.();
        router.push(href);
      }}
      onLongPress={onMore}
      style={{ minHeight: big ? 64 : 52, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6, paddingLeft: big ? 8 : 6, paddingRight: 12, borderRadius: theme.radius.md }}
    >
      {left ?? <View style={{ width: 50, alignItems: "center" }}><Icon name={icon!} size={19} color={ink ?? (signal?.calls ? theme.accentInk : theme.inkMuted)} /></View>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant={big ? "subheading" : "label"} weight="semibold" numberOfLines={1}>{title}</T>
        {!!detail && <T variant="caption" tone={ink ? undefined : "muted"} color={ink} numberOfLines={big ? 2 : 1}>{detail}</T>}
      </View>
      {right ?? <SignalMark signal={signal} />}
    </Press>
  );
}
