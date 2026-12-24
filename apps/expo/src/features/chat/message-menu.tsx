import { useEffect, useState } from "react";
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withSpring, withTiming, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { setStringAsync } from "expo-clipboard";
import { messageRights, messageSpeaker, parseMedia, parseSticker, rollText, type SocialMessage } from "@nhur/domain";
import { openModeration } from "@/features/governance";
import { RateSheet, ReportSheet, useVeil } from "@/features/safety";
import { useAreaReady } from "@/features/social/areas";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { useSocialSelector } from "@/features/social/social-context";
import { confirm, Dim, durations, easeOut, Glass, Icon, IconButton, Portal, Press, Row, Sheet, springs, T, toast, useLetterScale, useTheme, type MenuAction } from "@/ui";
import { ChatContext, useChat, useChatUi, type RaisedMessage } from "./chat-context";
import { EmojiGrid } from "./emoji-panel";
import { MessageContent } from "./message-content";
import { quickReactions } from "./reactions";
import { useMessageActions } from "./use-conversation";

/** The message rises over the blurred conversation with its reactions and actions. Mounted once. */
export function MessageMenu() {
  const chat = useChat(), { ui } = chat;
  const raised = useChatUi((state) => state.raised);
  const [reporting, setReporting] = useState<{ id: string; open: boolean } | null>(null), [rating, setRating] = useState<{ id: string; open: boolean } | null>(null);
  const [selecting, setSelecting] = useState<SocialMessage | null>(null);
  const picking = useChatUi((state) => state.picking);
  return (
    <>
      {raised && (
        <Portal>
          <ChatContext.Provider value={chat}>
            <Raised
              key={raised.message.id}
              {...raised}
              onGone={() => ui.setState({ raised: null })}
              onReport={() => setReporting({ id: raised.message.id, open: true })}
              onRate={() => setRating({ id: raised.message.id, open: true })}
              onMoreEmojis={() => ui.setState({ picking: raised.message })}
              onSelect={() => setSelecting(raised.message)}
            />
          </ChatContext.Provider>
        </Portal>
      )}
      <Sheet open={!!picking} onClose={() => ui.setState({ picking: null })} title="Reaccionar" size="tall" scroll={false}>
        <EmojiGrid
          onPick={(emoji) => {
            if (picking) chat.react(picking, emoji);
            ui.setState({ picking: null });
          }}
        />
      </Sheet>
      <Sheet open={!!selecting} onClose={() => setSelecting(null)} title="Seleccionar texto" subtitle="Mantén pulsada una palabra y arrastra">
        {selecting && <T selectable variant="body" style={{ fontSize: 17, lineHeight: 27 }}>{selecting.body}</T>}
      </Sheet>
      {reporting && <ReportSheet key={reporting.id} target={{ kind: "message", id: reporting.id }} open={reporting.open} onClose={() => setReporting({ ...reporting, open: false })} />}
      {rating && <RateSheet target={{ kind: "message", id: rating.id }} open={rating.open} onClose={() => setRating({ ...rating, open: false })} />}
    </>
  );
}

const bar = 60, gap = 10;
/** From this size of letter the daily actions no longer fit side by side, and join the list. */
const ROOMY = 1.15;
function Raised({ message, frame, first, last, onGone, onReport, onRate, onMoreEmojis, onSelect }: RaisedMessage & { onGone: () => void; onReport: () => void; onRate: () => void; onMoreEmojis: () => void; onSelect: () => void }) {
  const theme = useTheme(), insets = useSafeAreaInsets(), screen = useWindowDimensions();
  const { ownerId, spaceId, ui, react } = useChat();
  const actions = useMessageActions(), letters = useLetterScale();
  const rowHeight = Math.max(54, Math.round(20 * letters + 34)), quickHeight = 70, together = letters <= ROOMY;
  const rights = useSocialSelector((s) => messageRights(s, message));
  const pinned = useSocialSelector((s) => !!s.pins?.some((pin) => pin.messageId === message.id));
  const mine = message.authorId === ownerId, canRate = useAreaReady("age"), governed = useAreaReady("governance");
  const { covered } = useVeil(`message:${message.id}`, message.rating, mine);
  const open = useSharedValue(0);
  useEffect(() => {
    open.set(theme.motion ? withSpring(1, springs.smooth) : withTiming(1, { duration: durations.fast }));
  }, [open, theme.motion]);
  const leave = (then?: () => void) => {
    then?.();
    open.set(withTiming(0, { duration: durations.base, easing: easeOut }, (finished) => finished && scheduleOnRN(onGone)));
  };
  useEffect(() => {
    if (Platform.OS === "web") {
      const cancel = (event: KeyboardEvent) => event.key === "Escape" && onGone();
      window.addEventListener("keydown", cancel);
      return () => window.removeEventListener("keydown", cancel);
    }
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onGone();
      return true;
    });
    return () => back.remove();
  }, [onGone]);

  const media = parseMedia(message.body);
  const copyable = rights.open && !covered && !media && !parseSticker(message.body);
  const pin: MenuAction | false = rights.pin && { label: pinned ? "Soltar" : "Fijar", icon: pinned ? "pinOff" : "pin", onPress: () => void actions.pin(message, !pinned).then((done) => done && toast.success(pinned ? "Ya no está fijado" : "Mensaje fijado")) };
  // What is done every day, in one row under the thumb.
  const everyday = ([
    rights.reply && { label: "Responder", icon: "reply", onPress: () => ui.setState({ replyTo: message, editing: null }) },
    copyable && {
      label: "Copiar",
      icon: "copy",
      onPress: () => void setStringAsync(message.roll ? rollText(message.roll) : message.body).then(() => toast.success("Texto copiado"), () => toast.error("No se ha podido copiar.")),
    },
    rights.edit && { label: "Editar", icon: "edit", onPress: () => ui.setState({ editing: message, replyTo: null }) },
    pin,
  ] satisfies (MenuAction | false)[]).filter((item) => !!item);
  const list: (MenuAction | false)[] = [
    copyable && !message.roll && { label: "Seleccionar texto", icon: "type", onPress: onSelect },
    !mine && { label: `Ver a ${messageSpeaker(message)}`, icon: "user", onPress: () => openMemberSheet(message.authorId, spaceId) },
    rights.rate && canRate && { label: message.rating ? "Cambiar el aviso" : "Poner un aviso", icon: "shield", onPress: onRate },
    rights.report && { label: "Denunciar", icon: "flag", danger: true, onPress: onReport },
    rights.remove && {
      label: rights.moderates ? (governed ? "Tomar una medida" : "Retirar mensaje") : "Borrar",
      icon: rights.moderates && governed ? "gavel" : "trash",
      danger: true,
      onPress: () =>
        rights.moderates && governed && spaceId ? openModeration({ spaceId, userId: message.authorId, messageId: message.id }) : void confirm({
          title: rights.moderates ? "Retirar este mensaje" : "Borrar este mensaje",
          body: "Desaparece para todo el mundo y no se puede recuperar.",
          action: rights.moderates ? "Retirar" : "Borrar",
          danger: true,
        }).then((yes) => {
          if (!yes) return;
          ui.setState({ leaving: message.id });
          setTimeout(() => void actions.remove(message.id).then(() => ui.setState({ leaving: null })), theme.motion ? durations.base : 0);
        }),
    },
  ];
  const daily = together ? everyday : [];
  const items = [...(together ? [] : everyday), ...list.filter((item) => !!item)];

  const top = insets.top + 12, bottom = screen.height - insets.bottom - 12;
  const menuHeight = items.length * rowHeight + (daily.length ? quickHeight : 0) + 12;
  const reactionBar = rights.react ? bar + gap : 0;
  const room = bottom - top - reactionBar - menuHeight - gap;
  const height = Math.min(frame.height, Math.max(90, room));
  const y = Math.max(top + reactionBar, Math.min(frame.y, bottom - menuHeight - gap - height));
  const side = (width: number) => (mine ? { right: Math.max(10, Math.min(screen.width - frame.x - frame.width, screen.width - width - 10)) } : { left: Math.min(Math.max(10, frame.x), screen.width - width - 10) });
  const scrim = useAnimatedStyle(() => ({ opacity: open.get() }));
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - open.get()) * (frame.y - y) }, { scale: 1 + open.get() * 0.02 }] }));
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, scrim]}>
        <Dim />
        <Pressable accessibilityLabel="Cerrar" style={StyleSheet.absoluteFill} onPress={() => leave()} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: frame.x, top: y, width: frame.width, height, overflow: height < frame.height ? "hidden" : "visible" }, lifted]}>
        <MessageContent message={message} first={first} last={last} />
      </Animated.View>
      {rights.react && (
        <Animated.View entering={theme.motion ? FadeInDown.springify().damping(18).stiffness(320) : undefined} style={[{ position: "absolute", top: y - bar - gap }, side(344)]}>
          <Animated.View style={scrim}>
            <Glass overlay radius={bar / 2} style={{ height: bar, flexDirection: "row", alignItems: "center", paddingHorizontal: 7 }}>
              {quickReactions.map((emoji, index) => {
                const chosen = !!message.reactions?.[emoji]?.includes(ownerId);
                return (
                  <Animated.View key={emoji} entering={theme.motion ? ZoomIn.delay(40 + index * 28).springify().damping(12).stiffness(340) : undefined}>
                    <Press
                      label={`Reaccionar con ${emoji}`}
                      selected={chosen}
                      haptic="press"
                      pressScale={0.7}
                      onPress={() => leave(() => react(message, emoji))}
                      style={{ width: 47, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: chosen ? theme.washStrong : "transparent" }}
                    >
                      <T allowFontScaling={false} style={{ fontSize: 29, lineHeight: 38 }}>{emoji}</T>
                    </Press>
                  </Animated.View>
                );
              })}
              <IconButton icon="plus" label="Más emojis" onPress={() => leave(onMoreEmojis)} />
            </Glass>
          </Animated.View>
        </Animated.View>
      )}
      <Animated.View entering={theme.motion ? FadeInUp.springify().damping(20).stiffness(300) : undefined} style={[{ position: "absolute", top: y + height + gap, width: 304, maxHeight: bottom - y - height - gap }, side(304)]}>
        <Animated.View style={[{ flexShrink: 1 }, scrim]}>
          <Glass overlay style={{ flexShrink: 1, overflow: "hidden" }}>
            <ScrollView bounces={false} contentContainerStyle={{ padding: 6 }}>
              {daily.length > 0 && (
                <View style={{ flexDirection: "row", height: quickHeight, paddingBottom: 6, marginBottom: items.length ? 4 : 0, borderBottomWidth: items.length ? 1 : 0, borderBottomColor: theme.line }}>
                  {daily.map((item) => (
                    <Press key={item.label} label={item.label} onPress={() => leave(item.onPress)} hoverStyle={{ backgroundColor: theme.wash }} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 5, borderRadius: theme.radius.sm }}>
                      <Icon name={item.icon} size={21} color={theme.ink} />
                      <T variant="caption" weight="medium" align="center">{item.label}</T>
                    </Press>
                  ))}
                </View>
              )}
              {items.map((item) => (
                <Row
                  key={item.label}
                  title={item.label}
                  icon={item.icon}
                  danger={item.danger}
                  right={null}
                  onPress={() => {
                    leave(item.onPress);
                  }}
                />
              ))}
            </ScrollView>
          </Glass>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
