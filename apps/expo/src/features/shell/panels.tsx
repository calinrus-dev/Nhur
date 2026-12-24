import { ScrollView, StyleSheet, View } from "react-native";
import { usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useState, type ReactNode } from "react";
import { messageLine, shortWhen } from "@nhur/domain";
import { useConversationList, useMySpaces, useSpace } from "@/data/social/selectors";
import { ChannelList } from "@/features/channels/channel-list";
import { GroupFace } from "@/features/chat/inbox-row";
import { openNewMessage } from "@/features/chat/new-chat";
import { Waiting } from "@/features/home/waiting";
import { useSocialSelector } from "@/features/social/social-context";
import { useRouter } from "@/hooks/use-router";
import { useText } from "@/i18n";
import { accentGradient, Counter, Icon, IconButton, MemberAvatar, Press, routes, SpaceIcon, T, useTheme, type IconName } from "@/ui";
import { openCreate } from "./create-sheet";
import { destinations, useCounts } from "./destinations";
import { SignalMark } from "./signal-mark";
import { signalText, useSignals, type Signal } from "./unread";

export interface PinProps { pinned: boolean; onPin: () => void; /** After choosing something in a panel that is over the page. */ onDone?: () => void }
function PinButton({ pinned, onPin, name }: { pinned: boolean; onPin: () => void; name: string }) {
  const { nav: t } = useText();
  return <IconButton icon={pinned ? "pinOff" : "pin"} label={pinned ? t.unpin(name) : t.pin(name)} size="sm" selected={pinned} onPress={onPin} />;
}

/** The five destinations and the Spaces. With `names` it says them beside, and without them, under each picture. */
export function MenuPanel({ names, currentId, pinned, onPin, onDone }: PinProps & { names: boolean; currentId: string | null }) {
  const theme = useTheme(), insets = useSafeAreaInsets(), pathname = usePathname(), router = useRouter(), { nav: t } = useText();
  const spaces = useMySpaces(), signals = useSignals(), counts = useCounts();
  const go = (run: () => void) => () => {
    onDone?.();
    run();
  };
  return (
    <ScrollView role="navigation" aria-label={t.main} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 3, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, paddingHorizontal: names ? 12 : 7 }}>
      <View style={{ flexDirection: names ? "row" : "column", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <Press label={t.create} onPress={go(() => openCreate(currentId))} style={[{ minHeight: 50, minWidth: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.accent }, names && { flex: 1 }, accentGradient(theme)]}>
          <Icon name="plus" size={22} color={theme.onAccent} strokeWidth={2.4} />
          {names && <T variant="label" weight="semibold" tone="onAccent">{t.create}</T>}
        </Press>
        <PinButton name={t.menu} pinned={pinned} onPin={onPin} />
      </View>
      {destinations.map(({ key, icon }) => (
        <Item key={key} names={names} title={t.places[key]} icon={icon} signal={counts[key] ? { calls: counts[key], fresh: true } : undefined} news={counts[key] ? t.waitingCount(counts[key]) : ""} selected={!currentId && pathname === `/${key}`} onPress={go(() => router.push(routes[key]()))} />
      ))}
      <View style={{ height: 1, marginVertical: 8, backgroundColor: theme.line }} />
      {spaces.map((space) => (
        <Item key={space.id} names={names} title={space.name} picture={<SpaceIcon space={space} size={names ? 34 : 42} />} signal={signals.spaces[space.id]} news={signalText(signals.spaces[space.id])} selected={space.id === currentId} onPress={go(() => router.push(routes.space(space.id)))} />
      ))}
      <Item names={names} title={t.allSpaces} icon="grid" selected={pathname === "/spaces"} onPress={go(() => router.push(routes.spaces()))} />
    </ScrollView>
  );
}
function Item({ names, title, icon, picture, signal, news, selected, onPress }: { names: boolean; title: string; icon?: IconName; picture?: ReactNode; signal?: Signal; news?: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const mark = <SignalMark signal={signal} style={names ? undefined : { position: "absolute", top: -5, right: -8 }} />;
  return (
    <Press
      label={news ? `${title}, ${news}` : title}
      role="link"
      selected={selected}
      pressScale={0.97}
      hoverStyle={{ backgroundColor: theme.fill }}
      onPress={onPress}
      style={{ minHeight: names ? 48 : 60, flexDirection: names ? "row" : "column", alignItems: "center", justifyContent: names ? "flex-start" : "center", gap: names ? 12 : 5, paddingVertical: 6, paddingHorizontal: names ? 11 : 2, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: selected ? theme.wash : undefined }}
    >
      <View>
        {picture ?? <View style={names && { width: 34, alignItems: "center" }}><Icon name={icon!} size={22} color={selected ? theme.accentInk : theme.inkMuted} strokeWidth={selected ? 2.3 : 1.8} /></View>}
        {!names && mark}
      </View>
      <T variant={names ? "label" : "micro"} weight="semibold" tone={selected ? "ink" : "muted"} align={names ? undefined : "center"} numberOfLines={2} style={names ? { flex: 1 } : { width: "100%" }}>{title}</T>
      {names && mark}
    </Press>
  );
}

/** What is one step away from the conversation: the Channels inside a Space, and the chats outside. */
export function ListPanel({ spaceId, openId, pinned, onPin }: PinProps & { spaceId: string | null; openId?: string }) {
  const insets = useSafeAreaInsets(), space = useSpace(spaceId), { nav: t } = useText(), title = space ? t.parts.channels : t.places.chats;
  return (
    <ScrollView role="navigation" aria-label={title} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, paddingHorizontal: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 6 }}>
        <T variant="heading" style={{ flex: 1 }}>{title}</T>
        {!space && <IconButton icon="edit" label={t.write} size="sm" onPress={openNewMessage} />}
        <PinButton name={title} pinned={pinned} onPin={onPin} />
      </View>
      {space ? <ChannelList spaceId={space.id} compact activeChannelId={openId} /> : <Chats openId={openId} />}
    </ScrollView>
  );
}
const CHATS = 30;
function Chats({ openId }: { openId?: string }) {
  const [now] = useState(() => Date.now());
  const chats = useConversationList().filter((item) => item.kind !== "channel").slice(0, CHATS), theme = useTheme(), router = useRouter(), { nav: t } = useText();
  const lines = useSocialSelector((s) => Object.fromEntries(chats.map((chat) => [chat.id, chat.last ? messageLine(s, chat.last) : ""])));
  const groups = useSocialSelector((s) => Object.fromEntries((s.conversations ?? []).map((group) => [group.id, group.participantIds])));
  if (!chats.length) return <T variant="callout" tone="muted" style={{ paddingHorizontal: 6 }}>{t.noChats}</T>;
  return chats.map((chat) => (
    <Press key={chat.id} label={`${chat.name}. ${lines[chat.id]}`} role="link" selected={chat.id === openId} pressScale={0.985} hoverStyle={{ backgroundColor: theme.fill }} onPress={() => router.push(routes.chat(chat.id))} style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: theme.radius.md, backgroundColor: chat.id === openId ? theme.wash : undefined }}>
      {chat.kind === "direct" ? <MemberAvatar userId={chat.id.replace(/^dm:/, "")} name={chat.name} size={42} shape="circle" /> : <GroupFace people={groups[chat.id] ?? []} size={42} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="label" weight="semibold" numberOfLines={1}>{chat.name}</T>
        <T variant="caption" tone="muted" numberOfLines={1}>{lines[chat.id]}</T>
      </View>
      <View style={{ alignItems: "flex-end", gap: 3 }}>
        {chat.last && <T variant="micro" tone="faint">{shortWhen(chat.last.createdAt, now)}</T>}
        {chat.unread > 0 && <Counter value={chat.unread} />}
      </View>
    </Press>
  ));
}
/** Beside Home, where there is room: what waits, and the chats. */
export function HomePanel() {
  const insets = useSafeAreaInsets(), { nav: t } = useText();
  return (
    <ScrollView showsVerticalScrollIndicator={false} style={StyleSheet.absoluteFill} contentContainerStyle={{ gap: 26, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 20, paddingHorizontal: 16 }}>
      <Waiting />
      <View style={{ gap: 4 }}>
        <T variant="heading">{t.places.chats}</T>
        <View style={{ marginHorizontal: -8 }}><Chats /></View>
      </View>
    </ScrollView>
  );
}
