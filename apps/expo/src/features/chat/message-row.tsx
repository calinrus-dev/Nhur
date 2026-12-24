import { memo, useEffect, useRef, useState, type PropsWithChildren } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { messageRights, messageTime, plainText, sameChatRow, type MessageChatRow, type SocialMessage } from "@nhur/domain";
import { legible, withAlpha } from "@nhur/ui";
import { WithdrawnReason } from "@/features/governance";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { Avatar, durations, easeOut, haptics, Icon, IconButton, MemberAvatar, MemberName, Press, springs, T, useTheme } from "@/ui";
import { useChat, useChatUi, type Frame } from "./chat-context";
import { tileAt } from "./media";
import { MessageContent, messageLabel, useSpeaker } from "./message-content";
import { ReactionChips } from "./reactions";
import { isLong } from "./rich-text";

/** With a mouse, dragging selects text, so the actions appear next to the message instead. */
const pointer = Platform.OS === "web" && typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const gutter = 36;

/** A long conversation draws hundreds of these: a row renders again only when its own messages change. */
export const MessageRow = memo(function MessageRow({ row }: { row: MessageChatRow }) {
  const theme = useTheme(), chat = useChat(), { message, first, joined } = row;
  const [fresh] = useState(() => messageTime(message.createdAt) > chat.openedAt && !chat.arrived.has(message.id));
  useEffect(() => {
    chat.arrived.add(message.id);
  }, [chat.arrived, message.id]);
  const mine = message.authorId === chat.ownerId;
  const body = message.kind === "system" ? <SystemLine text={message.body} />
    : message.deletedAt ? <Removed message={message} mine={mine} />
      : <SpokenRow row={row} mine={mine} fresh={fresh} />;
  return (
    <View style={{ paddingHorizontal: 10, paddingTop: first ? 13 : joined ? 2 : 4 }}>
      <Flash ids={(row.album ?? [message]).map((item) => item.id)} />
      {fresh && theme.motion ? <Arrival mine={mine}>{body}</Arrival> : body}
    </View>
  );
}, (before, after) => sameChatRow(before.row, after.row));

/** An own message leaves the composer; the ones of others come from their side. */
function Arrival({ mine, children }: PropsWithChildren<{ mine: boolean }>) {
  const theme = useTheme(), at = useSharedValue(0);
  const strong = theme.light === "immersive";
  useEffect(() => {
    at.set(withSpring(1, mine ? { stiffness: 260, damping: strong ? 17 : 22, mass: 0.85 } : springs.bouncy));
  }, [at, mine, strong]);
  const style = useAnimatedStyle(() => {
    const left = 1 - at.get();
    return {
      opacity: Math.min(1, at.get() * 2.4),
      transform: [{ translateX: left * (mine ? -36 : -14) }, { translateY: left * (mine ? 62 : 18) }, { scale: 1 - left * (mine ? 0.3 : 0.14) }],
    };
  });
  return <Animated.View style={[{ transformOrigin: mine ? "100% 100%" : "0% 100%" }, style]}>{children}</Animated.View>;
}
/** Shrinks and fades just before the message is deleted. */
function Leaving({ id, children }: PropsWithChildren<{ id: string }>) {
  const leaving = useChatUi((ui) => ui.leaving === id);
  const gone = useDerivedValue(() => withTiming(leaving ? 1 : 0, { duration: durations.base, easing: easeOut }));
  const style = useAnimatedStyle(() => ({ opacity: 1 - gone.get(), transform: [{ scale: 1 - gone.get() * 0.14 }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function SystemLine({ text }: { text: string }) {
  return <T variant="caption" tone="faint" align="center" style={{ paddingVertical: 6, paddingHorizontal: 30 }}>{text}</T>;
}
function Removed({ message, mine }: { message: SocialMessage; mine: boolean }) {
  const theme = useTheme(), { kind } = useChat();
  const moderated = !!message.deletedBy && message.deletedBy !== message.authorId;
  return (
    <Animated.View entering={theme.motion ? FadeIn.duration(durations.slow) : undefined} style={{ alignSelf: mine ? "flex-end" : "flex-start", marginLeft: mine || kind === "direct" ? 0 : gutter + 8, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 12, height: 32, borderRadius: 16, borderWidth: 1, borderColor: theme.line }}>
      <Icon name="ban" size={13} color={theme.inkFaint} />
      <T variant="caption" tone="faint">{moderated ? "Retirado por el equipo" : "Mensaje eliminado"}</T>
      {mine && moderated && <WithdrawnReason contentId={message.id} />}
    </Animated.View>
  );
}
/** Light over the message that a quote, a pin or a search points to. */
function Flash({ ids }: { ids: string[] }) {
  const turn = useChatUi((ui) => (ui.highlight && ids.includes(ui.highlight.id) ? ui.highlight.turn : 0));
  return turn ? <FlashLight key={turn} /> : null;
}
function FlashLight() {
  const theme = useTheme(), light = useSharedValue(0);
  useEffect(() => {
    light.set(withDelay(120, withSequence(withTiming(1, { duration: 220 }), withDelay(900, withTiming(0, { duration: 700 })))));
  }, [light]);
  const style = useAnimatedStyle(() => ({ opacity: light.get() }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: theme.radius.md, backgroundColor: theme.washStrong }, style]} />;
}

/** Point of the window that was touched. */
interface Touch { x: number; y: number }
function SpokenRow({ row, mine, fresh }: { row: MessageChatRow; mine: boolean; fresh: boolean }) {
  const { message, first, last, joined, album } = row;
  const chat = useChat(), { kind, spaceId, ui, react } = chat;
  const store = useSocialStore();
  const speaker = useSpeaker(message);
  const failure = useSocialSelector((s) => s.outbox.find((item) => item.status === "failed" && item.payload.type === "message" && item.payload.message.id === message.id)?.error);
  const box = useRef<View>(null);
  /** The message under the finger, which in a mosaic is one of its pictures. */
  const locate = (touch: Touch | null, then: (target: SocialMessage, frame: Frame) => void) =>
    box.current?.measureInWindow((x, y, width, height) => {
      if (!album || !touch) return then(message, { x, y, width, height });
      const { index, tile } = tileAt(album.length, (touch.x - x) / width, (touch.y - y) / height);
      then(album[index], { x: x + tile[0] * width, y: y + tile[1] * height, width: tile[2] * width, height: tile[3] * height });
    });
  const raise = (touch: Touch | null = null) =>
    locate(touch, (target, frame) => {
      haptics.press();
      Keyboard.dismiss();
      ui.setState({ raised: { message: target, frame, first, last } });
    });
  const reply = () => ui.setState({ replyTo: message, editing: null });
  const love = (touch: Touch | null) =>
    locate(touch, (target) => {
      if (!messageRights(store.getState(), target).react) return;
      haptics.tap();
      react(target, "❤️");
    });
  const profile = () => openMemberSheet(message.authorId, spaceId);
  const wide = message.kind === "narration";
  const plain = !pointer && !album && !message.replyTo && !message.maxViews && !message.rating && !message.unlockPrice && !isLong(message) && !message.body.startsWith("[nhur:") && !/https?:|nhur:|www\.|[@#]|\|\|/i.test(message.body);
  const named = first && !wide && message.kind !== "action" && message.kind !== "roll" && (!!message.mask || (!mine && kind !== "direct"));
  const face = !wide && (!!message.mask || (!mine && kind !== "direct"));
  const title = message.mask ? undefined : speaker.member.titles[0];
  const avatar = face && (
    <View style={{ width: gutter }}>
      {first && (
        // The name next to it already takes the keyboard there.
        <Press label={`Ver a ${speaker.name}`} onPress={profile} hitSlop={6} pressScale={0.9} focusable={!named}>
          {message.mask
            ? <Avatar name={message.mask.name} picture={message.mask.avatar} color={message.mask.color} size={gutter} />
            : <MemberAvatar userId={message.authorId} spaceId={spaceId} name={message.authorName} size={gutter} />}
        </Press>
      )}
    </View>
  );
  return (
    <Leaving id={message.id}>
      <SwipeToReply message={message} mine={mine} onReply={reply} onRaise={raise} onLove={love}>
        <View
          accessibilityLabel={messageLabel(message)}
          style={{ flexDirection: mine ? "row-reverse" : "row", gap: 9, alignItems: "flex-start" }}
        >
          {avatar}
          <View style={[{ flexShrink: 1, minWidth: 0, alignItems: mine ? "flex-end" : "flex-start" }, wide ? { flex: 1 } : { maxWidth: face ? "86%" : "82%" }]}>
            {named && (
              <Press label={`Ver a ${speaker.name}`} onPress={profile} haptic={false} pressScale={0.98} hitSlop={{ top: 6 }} style={{ maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 4, marginHorizontal: 4 }}>
                {message.mask
                  ? <T variant="label" weight="semibold" color={speaker.color} numberOfLines={1} style={{ flexShrink: 1 }}>{speaker.name}</T>
                  : <MemberName name={speaker.name} look={speaker.member.cosmetics?.name} color={speaker.color} style={{ flexShrink: 1 }} />}
                {message.mask
                  ? <Icon name="mask" size={13} color={speaker.color} />
                  : speaker.member.staff && <Icon name={speaker.member.staff === "owner" ? "crown" : "shield"} size={13} color={speaker.color} />}
                {title && <Distinction text={title.text} color={title.color} />}
              </Press>
            )}
            <View
              ref={box}
              collapsable={false}
              // Read as one piece unless it has buttons of its own inside.
              accessible={plain}
              accessibilityLabel={plain ? `${messageLabel(message)}: ${plainText(message.body)}` : undefined}
              accessibilityActions={plain ? [{ name: "activate", label: "Abrir acciones" }, { name: "reply", label: "Responder" }] : undefined}
              onAccessibilityAction={(event) => (event.nativeEvent.actionName === "reply" ? reply() : raise())}
              style={wide && { width: "100%" }}
            >
              <MessageContent message={message} first={first} last={last} joined={joined} album={album} fresh={fresh} />
            </View>
            {(album ?? [message]).map((item) => <ReactionChips key={item.id} message={item} mine={mine} />)}
            {!!failure && <T variant="caption" tone="danger" accessibilityLiveRegion="polite" style={{ marginTop: 3 }}>No se ha enviado. {failure}</T>}
          </View>
        </View>
      </SwipeToReply>
    </Leaving>
  );
}
function Distinction({ text, color }: { text: string; color: string }) {
  const theme = useTheme(), ink = legible(color, [theme.canvas], 4.5);
  return (
    <View style={{ flexShrink: 1, paddingHorizontal: 7, paddingVertical: 1, borderRadius: theme.radius.xs, backgroundColor: withAlpha(ink, 0.15) }}>
      <T variant="micro" weight="semibold" color={ink} numberOfLines={1}>{text}</T>
    </View>
  );
}

const reach = 58;
function SwipeToReply({ message, mine, onReply, onRaise, onLove, children }: PropsWithChildren<{ message: SocialMessage; mine: boolean; onReply: () => void; onRaise: (touch: Touch | null) => void; onLove: (touch: Touch | null) => void }>) {
  const theme = useTheme(), store = useSocialStore();
  const drag = useSharedValue(0), ready = useSharedValue(false);
  const [near, setNear] = useState(false);
  const attempt = () => {
    if (messageRights(store.getState(), message).reply) onReply();
  };
  const buzz = () => haptics.tap();
  const content = useAnimatedStyle(() => ({ transform: [{ translateX: drag.get() }] }));
  const hint = useAnimatedStyle(() => {
    const amount = interpolate(-drag.get(), [12, reach], [0, 1], "clamp");
    return { opacity: amount, transform: [{ scale: 0.5 + amount * 0.5 }] };
  });
  if (pointer)
    return (
      <View
        // Same menu as a long press, with the button that people expect on a computer.
        {...{ onContextMenu: (event: { preventDefault: () => void; nativeEvent: { clientX: number; clientY: number } }) => { event.preventDefault(); onRaise({ x: event.nativeEvent.clientX, y: event.nativeEvent.clientY }); } }}
        onPointerEnter={() => setNear(true)}
        onPointerLeave={() => setNear(false)}
      >
        {children}
        <View
          pointerEvents="box-none"
          style={[{ position: "absolute", top: -8, flexDirection: "row", borderRadius: 18, opacity: near ? 1 : 0, backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.line }, mine ? { left: 8 } : { right: 8 }]}
        >
          <IconButton icon="heart" label="Reaccionar con un corazón" size="sm" onPress={() => onLove(null)} />
          <IconButton icon="reply" label="Responder" size="sm" onPress={attempt} />
          <IconButton icon="more" label={`Acciones del mensaje de ${messageLabel(message)}`} size="sm" onPress={() => onRaise(null)} />
        </View>
      </View>
    );
  // Towards the left: the other way belongs to the gesture that goes back.
  const pan = Gesture.Pan()
    .activeOffsetX(-14)
    .failOffsetX(8)
    .failOffsetY([-12, 12])
    .onUpdate((event) => {
      const distance = Math.min(0, event.translationX + 14);
      drag.set(distance > -reach ? distance : -reach + (distance + reach) * 0.22);
      const past = distance <= -reach;
      if (past !== ready.get()) {
        ready.set(past);
        if (past) scheduleOnRN(buzz);
      }
    })
    .onEnd(() => {
      if (ready.get()) scheduleOnRN(attempt);
    })
    .onFinalize(() => {
      ready.set(false);
      drag.set(withSpring(0, springs.smooth));
    });
  const twice = Gesture.Tap().numberOfTaps(2).maxDuration(260).onEnd((event) => scheduleOnRN(onLove, { x: event.absoluteX, y: event.absoluteY }));
  const hold = Gesture.LongPress().minDuration(300).maxDistance(12).onStart((event) => scheduleOnRN(onRaise, { x: event.absoluteX, y: event.absoluteY }));
  return (
    <GestureDetector gesture={Gesture.Race(pan, hold, twice)} touchAction="pan-y">
      <View>
        <Animated.View style={[{ position: "absolute", right: 4, top: 0, bottom: 0, justifyContent: "center" }, hint]}>
          <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(theme.accent, 0.3) }}>
            <Icon name="reply" size={18} color={theme.ink} />
          </View>
        </Animated.View>
        <Animated.View style={content}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}
