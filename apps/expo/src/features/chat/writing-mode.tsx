import { useEffect, useRef, useState } from "react";
import { BackHandler, Platform, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import Animated, { SlideInDown, SlideOutDown, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MESSAGE_LIMIT, parseCommand, type MessageKind, type SocialMask, type SocialMessage } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { Button, IconButton, Portal, Segmented, T, useFonts, useKeyboard, useTheme } from "@/ui";
import { ChatContext, useChat } from "./chat-context";
import { MessageContent } from "./message-content";

type Voice = Extract<MessageKind, "text" | "action" | "narration" | "ooc">;
const prefixes: Record<Voice, string> = { text: "", action: "/yo ", narration: "/narrar ", ooc: "/ooc " };
const voices = [
  { value: "text", label: "Hablar" },
  { value: "action", label: "Actuar" },
  { value: "narration", label: "Narrar" },
  { value: "ooc", label: "Fuera" },
] as const;
/** Room for the longest command, so the draft never passes the limit. */
const limit = MESSAGE_LIMIT - 8;
const marks = [
  { icon: "bold", label: "Negrita", mark: "**" },
  { icon: "italic", label: "Cursiva", mark: "*" },
  { icon: "eyeOff", label: "Texto oculto", mark: "||" },
] as const;

/** Full-screen editor for a long turn. It shares its draft with the composer. */
export function WritingMode({ text, mask, onChange, onClose, onSend }: {
  text: string;
  mask: SocialMask | null;
  onChange: (text: string) => void;
  onClose: () => void;
  /** Answers whether it was sent. */
  onSend: (text: string) => Promise<boolean>;
}) {
  const chat = useChat();
  return (
    <Portal>
      <ChatContext.Provider value={chat}>
        <Editor text={text} mask={mask} onChange={onChange} onClose={onClose} onSend={onSend} />
      </ChatContext.Provider>
    </Portal>
  );
}
function Editor({ text, mask, onChange, onClose, onSend }: Parameters<typeof WritingMode>[0]) {
  const theme = useTheme(), fonts = useFonts(), insets = useSafeAreaInsets(), { height: windowHeight } = useWindowDimensions();
  const { id, ownerId } = useChat();
  const { height } = useKeyboard();
  const [start] = useState(() => {
    const parsed = parseCommand(text);
    return "body" in parsed ? { voice: parsed.kind, body: parsed.body } : { voice: "text" as const, body: text };
  });
  const [voice, setVoice] = useState<Voice>(start.voice), [body, setBody] = useState(start.body);
  const [preview, setPreview] = useState(false), [busy, setBusy] = useState(false);
  const [now] = useState(() => new Date().toISOString());
  const selection = useRef({ start: start.body.length, end: start.body.length });
  const input = useRef<TextInput>(null);
  const full = prefixes[voice] + body;
  const write = (nextBody: string, nextVoice = voice) => {
    setBody(nextBody);
    setVoice(nextVoice);
    onChange(nextBody ? prefixes[nextVoice] + nextBody : "");
  };
  const wrap = (mark: string) => {
    const { start: from, end: to } = selection.current;
    const next = body.slice(0, from) + mark + body.slice(from, to) + mark + body.slice(to);
    if (next.length <= limit) write(next);
    input.current?.focus();
  };
  useEffect(() => {
    if (Platform.OS === "web") {
      const cancel = (event: KeyboardEvent) => event.key === "Escape" && onClose();
      window.addEventListener("keydown", cancel);
      return () => window.removeEventListener("keydown", cancel);
    }
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);
  const room = useAnimatedStyle(() => ({ paddingBottom: Math.max(-height.get(), insets.bottom) + 8 }));
  const sample: SocialMessage = {
    id: "preview", channelId: id, authorId: ownerId, authorName: "", body: body.trim() || "Tu texto aparecerá aquí.", createdAt: now,
    ...(voice === "text" ? {} : { kind: voice }),
    ...(mask ? { mask } : {}),
  };
  return (
    <Animated.View
      accessibilityViewIsModal
      entering={theme.motion ? SlideInDown.springify().damping(26).stiffness(260) : undefined}
      exiting={theme.motion ? SlideOutDown.duration(200) : undefined}
      style={[StyleSheet.absoluteFill, { backgroundColor: theme.canvas, paddingTop: insets.top + 6 }, room]}
    >
      <View style={{ flex: 1, width: "100%", maxWidth: 780, alignSelf: "center", paddingHorizontal: 16, gap: 12, minHeight: Math.min(300, windowHeight * 0.4) }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: -6 }}>
          <IconButton icon="minimize" label="Volver al chat y guardar el borrador" onPress={onClose} />
          <View style={{ flex: 1 }}>
            <T variant="subheading" numberOfLines={1}>{mask ? mask.name : "Tu turno"}</T>
            <T variant="caption" tone="faint">El borrador se guarda solo</T>
          </View>
          <Button
            size="sm"
            icon="send"
            loading={busy}
            disabled={!body.trim()}
            onPress={async () => {
              setBusy(true);
              const sent = await onSend(full);
              setBusy(false);
              if (sent) onClose();
            }}
          >
            Enviar
          </Button>
        </View>
        <Segmented label="Forma de contar" options={voices} value={voice} onChange={(next) => write(body, next)} />
        {preview ? (
          <ScrollView contentContainerStyle={{ paddingVertical: 12, alignItems: voice === "narration" ? "stretch" : "flex-end" }} style={{ flex: 1 }}>
            <MessageContent message={sample} first last />
          </ScrollView>
        ) : (
          <TextInput
            ref={input}
            autoFocus
            multiline
            accessibilityLabel="Texto del turno"
            placeholder={voice === "narration" ? "La niebla baja hasta la puerta…" : "Escribe sin prisa…"}
            placeholderTextColor={theme.inkFaint}
            selectionColor={theme.accent}
            keyboardAppearance="dark"
            maxLength={limit}
            value={body}
            onChangeText={(next) => write(next)}
            onSelectionChange={(event) => {
              selection.current = event.nativeEvent.selection;
            }}
            style={[
              { flex: 1, color: theme.ink, fontFamily: fonts.regular, fontSize: 17, lineHeight: 27, textAlignVertical: "top", paddingVertical: 10 },
              Platform.OS === "web" && ({ outlineStyle: "none" } as object),
            ]}
          />
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderTopWidth: 1, borderTopColor: withAlpha(theme.ink, 0.1), paddingTop: 6 }}>
          {marks.map((item) => (
            <IconButton key={item.mark} icon={item.icon} label={item.label} disabled={preview} onPress={() => wrap(item.mark)} />
          ))}
          <View style={{ flex: 1 }} />
          <T variant="caption" tone={body.length > limit * 0.95 ? "warning" : "faint"} style={{ fontVariant: ["tabular-nums"] }}>
            {body.length.toLocaleString("es-ES")} / {limit.toLocaleString("es-ES")}
          </T>
          <IconButton icon={preview ? "edit" : "eye"} label={preview ? "Seguir escribiendo" : "Vista previa"} selected={preview} onPress={() => setPreview(!preview)} />
        </View>
      </View>
    </Animated.View>
  );
}
