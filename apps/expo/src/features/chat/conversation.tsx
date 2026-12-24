import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState, Platform, View } from "react-native";
import { useIsFocused } from "expo-router";
import { useAnimatedReaction } from "react-native-reanimated";
import type { LegendListRef } from "@legendapp/list/react-native";
import { normalizeChannel } from "@nhur/domain";
import { useConversationSignals, useSpacePresence, type SpacePresence, type TypingPerson } from "@/data/realtime";
import { useConversationList, useMessageHistory, useOwnerId } from "@/data/social/selectors";
import { channelIcon } from "@/features/channels/channel-kinds";
import { MovedChannel } from "@/features/portability";
import { Unavailable } from "@/features/safety";
import { useSocialActions, useSocialStatus } from "@/features/social/social-context";
import { Button, Empty, Glass, Icon, IconButton, MemberAvatar, Press, routes, Screen, ScreenHeader, Skeleton, SpaceIcon, T, toast, useScreen, useTheme } from "@/ui";
import { ChatContext, createChatUi, useChat, type ChatContextValue } from "./chat-context";
import { ChatInfoSheet } from "./chat-info";
import { ChatSearch, PinnedBar, TypingDots, typingText } from "./chat-top";
import { firstWord, useComposer } from "./composer";
import { ImageViewer } from "./image-viewer";
import { GroupFace } from "./inbox-row";
import { KeyboardStage, useKeyboardStage } from "./keyboard-stage";
import { leftAt, MessageList } from "./message-list";
import { MessageMenu } from "./message-menu";
import { startReading } from "./reading";
import { ReactionSheet } from "./reactions";
import { useConversationInfo, useMessageActions, useReadMark, type ConversationInfo } from "./use-conversation";

/** A whole conversation with its own look. `embedded` is the right side of a wide screen, and `message` the one to open it at. */
export function Conversation({ id, message, embedded = false }: { id: string; message?: string; embedded?: boolean }) {
  const { ready, error } = useSocialStatus();
  const info = useConversationInfo(id);
  if (!ready || !info.readable)
    return (
      <Screen title="Chat" header={<ScreenHeader title={ready ? info.name : "Chat"} back={!embedded} fallback={routes.chats()} />}>
        {ready ? (
          <Unavailable target={{ kind: "channel", id }}>
            <MovedChannel channelId={id} />
            <Empty
              icon={info.kind === "missing" ? "chat" : info.channel?.archivedAt ? "archive" : "lock"}
              title={info.kind === "missing" ? "Esta conversación ya no está" : info.channel?.archivedAt ? "Este Canal está archivado" : "No tienes acceso"}
              body={info.kind === "missing" ? "Puede que se haya retirado o que el enlace sea antiguo." : info.channel?.archivedAt ? "Ya no se escribe en él." : (info.blocker ?? "Pide a alguien del equipo que te invite.")}
              action={info.space ? { children: `Ir a ${info.space.name}`, href: routes.space(info.space.id) } : { children: "Ver mis chats", href: routes.chats() }}
            />
          </Unavailable>
        ) : error ? (
          <Empty icon="alert" title="No se pueden abrir tus chats" body={error} />
        ) : (
          [220, 160, 250, 190].map((width, index) => (
            <View key={width} style={{ alignItems: index % 2 ? "flex-end" : "flex-start" }}>
              <Skeleton width={width} height={48} radius={20} />
            </View>
          ))
        )}
      </Screen>
    );
  return <OpenConversation key={id} id={id} message={message} info={info} embedded={embedded} />;
}
function OpenConversation({ id, message: linked, info, embedded }: { id: string; message?: string; info: ConversationInfo; embedded: boolean }) {
  const ownerId = useOwnerId(), { demo } = useSocialStatus(), { react } = useMessageActions();
  const [local] = useState(() => ({ openedAt: Date.now(), arrived: new Set<string>(), unfolded: new Set<string>(), ui: createChatUi() }));
  const chat: ChatContextValue = {
    id,
    kind: info.kind as ChatContextValue["kind"],
    spaceId: info.space?.id ?? null,
    channelId: info.channel?.id ?? null,
    ownerId,
    demo,
    ...local,
    react: (message, emoji) => void react(message, emoji),
    jumpTo: (messageId) => local.ui.setState(({ highlight }) => ({ highlight: { id: messageId, turn: (highlight?.turn ?? 0) + 1 } })),
  };
  const arrive = useEffectEvent(chat.jumpTo);
  useEffect(() => {
    if (linked) arrive(linked);
  }, [linked]);
  useEffect(() => startReading(id), [id]);
  const { typing, notifyTyping } = useConversationSignals(id);
  const presence = useSpacePresence(info.space?.id);
  return (
    <ChatContext.Provider value={chat}>
      <Screen
        title={info.name}
        spaceId={info.space?.id}
        channelId={info.channel?.id}
        scroll={false}
        header={<ConversationHeader info={info} typing={typing} online={Math.max(info.space?.onlineCount ?? 0, Object.values(presence).filter((status) => status === "online").length)} embedded={embedded} />}
      >
        <ConversationBody info={info} linked={linked} presence={presence} typing={typing} notifyTyping={notifyTyping} />
      </Screen>
    </ChatContext.Provider>
  );
}

function ConversationHeader({ info, typing, online, embedded }: { info: ConversationInfo; typing: TypingPerson[]; online: number; embedded: boolean }) {
  const theme = useTheme(), { ui } = useChat();
  const place = info.kind === "direct" ? "Mensaje directo" : (info.space?.name ?? (info.conversation ? `Grupo de ${info.conversation.participantIds.length}` : ""));
  const subtitle = online && info.member ? `${place} · ${online} en línea` : place;
  return (
    <ScreenHeader
      back={!embedded}
      fallback={routes.chats()}
      right={
        <>
          {info.member && (info.channel?.kind === "voice" || info.channel?.kind === "stage") && <IconButton icon="headphones" label="Entrar en el Canal de voz" color={theme.accentInk} href={routes.call(info.channel.id)} />}
          <IconButton icon="search" label="Buscar en la conversación" onPress={() => ui.setState({ search: "" })} />
        </>
      }
    >
      <Press
        label={`${info.name}. Ver información`}
        pressScale={0.98}
        onPress={() => ui.setState({ info: true })}
        style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 }}
      >
        {info.peerId ? <MemberAvatar userId={info.peerId} name={info.name} size={38} /> : info.space ? <SpaceIcon space={info.space} size={38} /> : info.conversation && <GroupFace people={info.conversation.participantIds} size={38} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            {info.channel && info.kind === "channel" && <Icon name={channelIcon(info.channel)} size={15} color={theme.accentInk} />}
            <T variant="subheading" numberOfLines={1} style={{ flexShrink: 1 }}>{info.name}</T>
          </View>
          {typing.length ? (
            <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <T variant="caption" tone="accent" numberOfLines={1} style={{ flexShrink: 1 }}>{typingText(typing)}</T>
              <TypingDots color={theme.accentInk} />
            </View>
          ) : (
            <T variant="caption" tone="muted" numberOfLines={1}>{subtitle}</T>
          )}
        </View>
      </Press>
    </ScreenHeader>
  );
}

/** The app is in front and the person is on this screen. */
function useAttention() {
  const focused = useIsFocused();
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    if (Platform.OS === "web") {
      const read = () => setAwake(document.visibilityState !== "hidden");
      document.addEventListener("visibilitychange", read);
      return () => document.removeEventListener("visibilitychange", read);
    }
    const watch = AppState.addEventListener("change", (state) => setAwake(state === "active"));
    return () => watch.remove();
  }, []);
  return focused && awake;
}
/** Fewer than these fit on the screen when it opens at its end. */
const manyUnread = 8;
function ConversationBody({ info, linked, presence, typing, notifyTyping }: { info: ConversationInfo; linked?: string; presence: SpacePresence; typing: TypingPerson[]; notifyTyping: (name: string) => void }) {
  const { id, kind, ownerId } = useChat(), { top, scrollY } = useScreen();
  const history = useMessageHistory(id);
  const unread = useConversationList().find((item) => item.id === id)?.unread ?? 0;
  // The mark stays where it was on entering, even though everything counts as read right away.
  const [unreadFrom] = useState(() => (unread ? (history.messages.filter((message) => message.authorId !== ownerId && !message.deletedAt).at(-unread)?.id ?? null) : null));
  const [unreadCount] = useState(unread);
  // A link goes to its message. Otherwise it goes on where it was left. With a lot of news, from the first one.
  const [startAt] = useState(() => {
    const place = [linked, leftAt(id)].find((wanted) => wanted && history.messages.some((message) => message.id === wanted));
    if (place) return place;
    return unread > manyUnread ? unreadFrom : null;
  });
  const [atEnd, setAtEnd] = useState(!startAt), [composerHeight, setComposerHeight] = useState(68);
  const looking = useAttention();
  useReadMark(id, history.messages, info.member && looking && atEnd, kind === "direct" || info.conversation?.access === "private");
  const stage = useKeyboardStage();
  // Raised messages pass under the bar even when the list has not scrolled, so it needs its glass.
  useAnimatedReaction(
    () => stage.lift.get() > 24,
    (raised) => {
      if (raised && scrollY.get() < 60) scrollY.set(60);
    },
  );
  const list = useRef<LegendListRef>(null);
  const features = info.channel ? normalizeChannel(info.channel).features : null;
  const { bar, panel, closePanel } = useComposer({
    stage,
    features,
    resumesAt: info.resumesAt,
    placeholder: info.peerId ? `Mensaje para ${firstWord(info.name)}` : "Escribe algo",
    notifyTyping,
    onSent: () => requestAnimationFrame(() => void list.current?.scrollToEnd({ animated: true })),
  });
  const outside = info.space && !info.member;
  return (
    <>
      <KeyboardStage
        stage={stage}
        onComposerHeight={setComposerHeight}
        list={
          <MessageList
            history={history}
            unreadFrom={unreadFrom}
            unreadCount={unreadCount}
            startAt={startAt}
            typing={typing}
            composerHeight={composerHeight}
            settled={stage.settled}
            listRef={list}
            onEndChange={setAtEnd}
            onDrag={closePanel}
            emptyTitle={info.peerId ? `Saluda a ${info.name}` : "Aquí empieza todo"}
            emptyBody={info.peerId ? "Todavía no os habéis escrito." : (info.channel?.topic || "Rompe el silencio con el primer mensaje.")}
          />
        }
        composer={outside ? <JoinBar info={info} inset={stage.inset} /> : info.blocker ? <BlockedBar text={info.blocker} inset={stage.inset} /> : bar}
        panel={outside || info.blocker ? null : panel}
      />
      <PinnedBar top={top} />
      <ChatInfoSheet info={info} messages={history.messages} presence={presence} />
      <ChatSearch messages={history.messages} hasOlder={history.hasOlder} loadOlder={history.loadOlder} />
      <ReactionSheet />
      <MessageMenu />
      <ImageViewer />
    </>
  );
}
function JoinBar({ info, inset }: { info: ConversationInfo; inset: number }) {
  const { mutate } = useSocialActions();
  const [busy, setBusy] = useState(false);
  const space = info.space!;
  const join = async () => {
    setBusy(true);
    const result = await mutate({ type: "join", spaceId: space.id });
    setBusy(false);
    if (result.ok) toast.success(`Ya formas parte de ${space.name}`);
    else toast.error(result.error.message);
  };
  return (
    <View style={{ width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10 + inset }}>
      <Glass solid glow={0.4} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }}>
        <SpaceIcon space={space} size={44} />
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={1}>Únete a {space.name}</T>
          <T variant="caption" tone="muted" numberOfLines={2}>Entra para escribir, reaccionar y crear tu personaje.</T>
        </View>
        <Button size="sm" style={{ alignSelf: "center" }} loading={busy} onPress={() => void join()}>Unirme</Button>
      </Glass>
    </View>
  );
}
function BlockedBar({ text, inset }: { text: string; inset: number }) {
  const theme = useTheme();
  return (
    <View style={{ width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10 + inset }}>
      <Glass solid style={{ flexDirection: "row", alignItems: "center", gap: 11, padding: 14 }}>
        <Icon name="lock" size={18} color={theme.inkMuted} />
        <T variant="callout" tone="muted" style={{ flex: 1 }}>{text}</T>
      </Glass>
    </View>
  );
}
