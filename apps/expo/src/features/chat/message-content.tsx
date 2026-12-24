import { View, type ViewStyle } from "react-native";
import {
  clockLabel,
  isPlainRating,
  looseEmojis,
  messagePreview,
  messageSpeaker,
  parseMedia,
  parseSticker,
  ratingText,
  type ContentRating,
  type SocialMessage,
  type VeilState,
} from "@nhur/domain";
import { accentPalette, legible, withAlpha } from "@nhur/ui";
import { StickerArt } from "@/components/sticker-art";
import { useMember } from "@/data/social/selectors";
import { useMessageMark, useVeil } from "@/features/safety";
import { useSocialSelector } from "@/features/social/social-context";
import { gradient, Icon, Press, T, useTheme } from "@/ui";
import { Bubble, bubbleLook } from "./bubble";
import { useChat } from "./chat-context";
import { skinOf } from "./bubble-skins";
import { LinkCard } from "./link-card";
import { FileMessage, ImageMessage, Mosaic } from "./media";
import { MessageGate } from "./message-gate";
import { isLong, LongText, RichText } from "./rich-text";
import { RollCard } from "./roll-card";
import { SampleVoice, VoiceMessage } from "./voice";

/** State of an own message on its way to the server. */
const useDelivery = (id: string) =>
  useSocialSelector((s) =>
    s.outbox.find(
      ({ payload }) => (payload.type === "message" && payload.message.id === id) || (payload.type === "direct_message" && "dmmsg:" + payload.messageId === id),
    )?.status ?? "sent",
  );
interface Stamp { text: string; icon: "alert" | "clock" | "check" | "checkAll" | null; status: string }
/** Hour and state. In the middle of a turn there is nothing to say unless something happened. */
function useStamp(message: SocialMessage, mine: boolean, last: boolean): Stamp | null {
  const { kind } = useChat(), status = useDelivery(message.id);
  if (!last && !message.editedAt && status === "sent") return null;
  const read = kind === "direct" && !!message.readBy?.length;
  return {
    text: `${message.editedAt ? "Editado " : ""}${clockLabel(message.createdAt)}`,
    icon: !mine ? null : status === "failed" ? "alert" : status === "pending" ? "clock" : read ? "checkAll" : "check",
    status: status === "failed" ? "No enviado" : status === "pending" ? "Enviando" : read ? "Leído" : "Enviado",
  };
}
function StampLine({ stamp, color, style }: { stamp: Stamp | null; color: string; style?: ViewStyle }) {
  const theme = useTheme();
  if (!stamp) return null;
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", alignSelf: "flex-end", gap: 3 }, style]}>
      <T variant="micro" weight="regular" color={color}>{stamp.text}</T>
      {stamp.icon && (
        <View accessible accessibilityLabel={stamp.status}>
          <Icon name={stamp.icon} size={13} strokeWidth={2.4} color={stamp.icon === "alert" ? theme.danger : color} />
        </View>
      )}
    </View>
  );
}
function Quote({ message, ink, soft }: { message: SocialMessage; ink: string; soft: string }) {
  const { jumpTo } = useChat(), reply = message.replyTo!;
  // The copy that the answer carries may be from before the original was marked.
  const rating = useMessageMark(reply.id)?.rating;
  const preview = rating ? `Mensaje tapado · ${ratingText(rating)}` : reply.preview;
  return (
    <Press
      label={`En respuesta a ${reply.authorName}: ${preview}`}
      hint="Va al mensaje original"
      pressScale={0.98}
      onPress={() => jumpTo(reply.id)}
      style={{ flexDirection: "row", gap: 9, marginBottom: 5, paddingVertical: 6, paddingRight: 11, borderRadius: 9, overflow: "hidden", backgroundColor: withAlpha(ink, 0.11) }}
    >
      <View style={{ width: 3, marginVertical: -6, backgroundColor: ink, opacity: 0.8 }} />
      <View style={{ flexShrink: 1 }}>
        <T variant="caption" weight="semibold" color={ink} numberOfLines={1}>{reply.authorName}</T>
        <T variant="caption" color={soft} numberOfLines={2}>{preview}</T>
      </View>
    </Press>
  );
}

export function useSpeaker(message: SocialMessage) {
  const { spaceId } = useChat(), theme = useTheme();
  const member = useMember(message.authorId, spaceId, message.authorName);
  const role = member.role;
  return {
    member,
    name: message.mask?.name ?? member.name,
    color: message.mask ? legible(message.mask.color, [theme.canvas], 4.5) : role ? legible(role.customColor ?? accentPalette[role.color].ink, [theme.canvas], 4.5) : theme.accentInk,
  };
}

/** A marked text, voice or file before it is opened. It does not say even how long it is. */
function CoveredMessage({ rating, state, onOpen }: { rating: ContentRating; state: VeilState; onOpen: () => void }) {
  const theme = useTheme();
  const title = state === "closed" ? "No está disponible para tu cuenta" : state === "hide" ? "Oculto por tus ajustes" : `Tapado · ${ratingText(rating)}`;
  const box: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: theme.lineStrong, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.raised };
  const body = (
    <>
      <Icon name={state === "closed" ? "lock" : "eyeOff"} size={18} color={theme.accentInk} />
      <View style={{ flexShrink: 1 }}>
        <T variant="label">{title}</T>
        {state === "cover" && <T variant="caption" tone="muted">Toca para verlo</T>}
      </View>
    </>
  );
  return state === "cover"
    ? <Press label={`Mensaje tapado: ${ratingText(rating)}`} hint="Lo enseña" haptic="select" pressScale={0.98} onPress={onOpen} style={box}>{body}</Press>
    : <View accessible accessibilityLabel={title} style={box}>{body}</View>;
}
interface MessageContentProps { message: SocialMessage; first: boolean; last: boolean; joined?: boolean; /** Pictures shown together with this one. */ album?: SocialMessage[]; fresh?: boolean }
/** What a message looks like, without its place in the list. Also drawn when it is raised. */
export function MessageContent(props: MessageContentProps) {
  const { message, album } = props, { ownerId } = useChat();
  const veil = useVeil(`message:${message.id}`, message.rating, message.authorId === ownerId);
  if (message.authorId === ownerId && !isPlainRating(message.rating))
    return (
      <>
        <Spoken {...props} />
        <T variant="caption" tone="faint" style={{ alignSelf: "flex-end", marginTop: 3 }}>Tapado para los demás · {ratingText(message.rating!)}</T>
      </>
    );
  // Each picture has its own cover, so a mosaic can be half open.
  if (parseMedia(message.body)?.kind === "image" && (album || veil.state !== "hide")) return <Spoken {...props} />;
  if (veil.covered) return <CoveredMessage rating={message.rating!} state={veil.state} onOpen={veil.toggle} />;
  if (!veil.lifted) return <Spoken {...props} />;
  return (
    <>
      <Spoken {...props} />
      <Press label="Volver a tapar" haptic="select" hitSlop={8} onPress={veil.toggle} style={{ minHeight: 28, justifyContent: "center", paddingHorizontal: 6 }}>
        <T variant="caption" weight="medium" tone="accent">Volver a tapar</T>
      </Press>
    </>
  );
}
function Spoken({ message, first, last, joined = false, album, fresh = false }: MessageContentProps) {
  const theme = useTheme(), { ownerId, demo } = useChat();
  const { name, color, member } = useSpeaker(message);
  const mine = message.authorId === ownerId;
  const stamp = useStamp(album?.at(-1) ?? message, mine, last);
  const media = parseMedia(message.body), sticker = parseSticker(message.body);
  const quote = (ink: string, soft: string) => message.replyTo && <Quote message={message} ink={ink} soft={soft} />;

  if (message.kind === "narration")
    return (
      <View
        style={[
          { width: "100%", paddingHorizontal: 20, paddingVertical: 18, gap: 10, borderRadius: theme.radius.md, backgroundColor: withAlpha(theme.canvas, 0.66) },
          gradient(`linear-gradient(90deg, ${withAlpha(theme.accent, 0)} 0%, ${withAlpha(theme.accent, 0.17)} 50%, ${withAlpha(theme.accent, 0)} 100%)`),
        ]}
      >
        <Ornament color={theme.accentInk} />
        {quote(theme.ink, theme.inkMuted)}
        <MessageGate message={message} soft={theme.inkMuted}>
          <LongText message={message} ink={theme.ink} linkInk={theme.accentInk} style={{ fontSize: 17, lineHeight: 27, fontStyle: "italic", textAlign: message.body.length > 220 ? "left" : "center" }} />
        </MessageGate>
        <T variant="micro" tone="faint" align="center">Narra {name} · {message.editedAt ? "editado · " : ""}{clockLabel(message.createdAt)}</T>
        <Ornament color={theme.accentInk} />
      </View>
    );
  if (message.kind === "roll" && message.roll)
    return (
      <View style={{ gap: 5 }}>
        {quote(theme.ink, theme.inkMuted)}
        <RollCard roll={message.roll} tint={message.mask?.color} fresh={fresh} speaker={name} />
        <StampLine stamp={stamp} color={theme.inkFaint} style={{ marginTop: 2 }} />
      </View>
    );
  if (message.kind === "action")
    return (
      <View style={{ paddingHorizontal: 13, paddingVertical: 8, borderLeftWidth: 3, borderLeftColor: color, borderRadius: theme.radius.xs, backgroundColor: withAlpha(theme.canvas, 0.62) }}>
        {quote(theme.ink, theme.inkMuted)}
        <MessageGate message={message} soft={theme.inkMuted}>
          <LongText message={message} ink={theme.ink} linkInk={theme.accentInk} style={{ fontStyle: "italic" }} prefix={{ text: name, color }} />
        </MessageGate>
        <StampLine stamp={stamp} color={theme.inkFaint} style={{ marginTop: 2 }} />
      </View>
    );
  if (message.kind === "ooc")
    return (
      <View style={{ paddingHorizontal: 13, paddingVertical: 8, borderWidth: 1, borderStyle: "dashed", borderColor: theme.lineStrong, borderRadius: theme.radius.sm, backgroundColor: withAlpha(theme.canvas, 0.5) }}>
        <T variant="micro" tone="faint">Fuera de personaje</T>
        {quote(theme.inkMuted, theme.inkFaint)}
        <MessageGate message={message} soft={theme.inkFaint}>
          <RichText message={message} ink={theme.inkMuted} linkInk={theme.accentInk} variant="callout" />
        </MessageGate>
        <StampLine stamp={stamp} color={theme.inkFaint} style={{ marginTop: 2 }} />
      </View>
    );

  const guarded = !!message.expiresAt || !!message.maxViews || !!message.unlockPrice;
  const emojis = looseEmojis(message);
  if (!guarded && (sticker || emojis > 0))
    return (
      <View style={{ alignItems: mine ? "flex-end" : "flex-start" }}>
        {quote(theme.ink, theme.inkMuted)}
        {sticker
          ? <View accessible accessibilityLabel={messagePreview(message.body)}><StickerArt id={sticker} size={132} /></View>
          : <T style={{ fontSize: emojis === 1 ? 64 : emojis <= 3 ? 48 : 36, lineHeight: emojis === 1 ? 78 : emojis <= 3 ? 60 : 46 }}>{message.body.trim()}</T>}
        <StampLine stamp={stamp} color={theme.inkFaint} />
      </View>
    );
  const worn = message.bubble ?? member.cosmetics?.bubble;
  const look = bubbleLook(theme, mine, { tint: message.mask?.color, skinId: skinOf(worn) && worn, plan: member.plan });
  const line = <StampLine stamp={stamp} color={look.soft} />;
  if (media?.kind === "image" && !guarded)
    return (
      <Bubble mine={mine} first={first} last={last} joined={joined} look={look} bare>
        {message.replyTo && <View style={{ padding: 8, paddingBottom: 4 }}>{quote(look.ink, look.soft)}</View>}
        {album ? <Mosaic album={album.map((item) => parseMedia(item.body)!)} ink={look.ink} /> : <ImageMessage media={media} ink={look.ink} />}
        {stamp && (
          <View style={{ position: "absolute", right: 7, bottom: 7, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 11, backgroundColor: "rgba(0, 0, 0, 0.58)", pointerEvents: "none" }}>
            <StampLine stamp={stamp} color="#FFFFFF" />
          </View>
        )}
      </Bubble>
    );
  const words = !media && !sticker && !message.body.startsWith("[nhur:");
  // The hour sits at the end of the last line, and the text leaves its exact room.
  const inline = words && !guarded && !isLong(message) && !/nhur:|https?:/i.test(message.body);
  const sample = demo && message.body === "[nhur:audio-demo]";
  // A voice note already shows it beside its duration, unless the note is still closed.
  const beside = !guarded && (sample || media?.kind === "audio");
  return (
    <Bubble mine={mine} first={first} last={last} joined={joined} look={look}>
      {quote(look.ink, look.soft)}
      <MessageGate message={message} soft={look.soft}>
        {media?.kind === "image" ? <ImageMessage media={media} ink={look.ink} radius={12} />
          : media?.kind === "audio" ? <VoiceMessage messageId={message.id} media={media} ink={look.ink} foot={beside && line} />
            : media ? <FileMessage media={media} ink={look.ink} soft={look.soft} />
              : sticker ? <StickerArt id={sticker} size={112} />
                : sample ? <SampleVoice messageId={message.id} ink={look.ink} foot={beside && line} />
                  : !words ? <T variant="callout" color={look.ink}>{messagePreview(message.body)}</T>
                    : inline ? <RichText message={message} ink={look.ink} linkInk={look.link} reserve={stamp ? `${stamp.text}${stamp.icon ? " 000" : ""}` : undefined} />
                      : <LongText message={message} ink={look.ink} linkInk={look.link} />}
        {words && !inline && <LinkCard message={message} ink={look.ink} soft={look.soft} />}
      </MessageGate>
      {!beside && <StampLine stamp={stamp} color={look.soft} style={inline ? { position: "absolute", right: look.skinId ? 14 : 12, bottom: look.skinId ? 10 : 7 } : { marginTop: 2 }} />}
    </Bubble>
  );
}
function Ornament({ color }: { color: string }) {
  const fade = (angle: number) => gradient(`linear-gradient(${angle}deg, ${withAlpha(color, 0)}, ${withAlpha(color, 0.7)})`);
  return (
    <View aria-hidden style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
      <View style={[{ flex: 1, height: 1 }, fade(90)]} />
      <View style={{ width: 6, height: 6, transform: [{ rotate: "45deg" }], backgroundColor: color }} />
      <View style={[{ flex: 1, height: 1 }, fade(270)]} />
    </View>
  );
}
export const messageLabel = (message: SocialMessage) => `${messageSpeaker(message)}, ${clockLabel(message.createdAt)}`;
