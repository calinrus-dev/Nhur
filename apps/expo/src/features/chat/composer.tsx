import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BackHandler, Platform, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { randomUUID } from "expo-crypto";
import Animated, { FadeIn, FadeInDown, FadeOut, useAnimatedStyle, ZoomIn } from "react-native-reanimated";
import { create } from "zustand";
import {
  encodeMedia,
  foldText,
  mentionQuery,
  mentionsIn,
  MESSAGE_LIMIT,
  messageLine,
  messageSpeaker,
  parseCommand,
  suggestCommands,
  type ChannelFeatures,
  type SocialMask,
  type StickerId,
} from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useSound } from "@/components/sound-provider";
import { useMember } from "@/data/social/selectors";
import { MaskPicker } from "@/features/profile/mask-picker";
import { useAreaReady } from "@/features/social/areas";
import { useSocialSelector } from "@/features/social/social-context";
import { useNow } from "@/hooks/use-now";
import { Avatar, Chip, durations, Glass, GlowEdge, haptics, Icon, IconButton, MemberAvatar, Press, ScrollRow, Sheet, T, toast, useFonts, useTextScale, useTheme, type IconName } from "@/ui";
import { pickFiles, pickImages, takePhoto } from "./attach";
import { useChat, useChatUi } from "./chat-context";
import { EmojiGrid, StickerGrid } from "./emoji-panel";
import { composerInputId, type KeyboardStageState } from "./keyboard-stage";
import { storeFile, type PendingFile } from "./media";
import { useParticipants } from "./people";
import { optionLabels, SendOptionsSheet, type MessageOptions } from "./send-options";
import { useDraft, useMessageActions, useSendMessage, type Sendable } from "./use-conversation";
import { VoiceRecorder, type Recording } from "./voice";
import { WritingMode } from "./writing-mode";

/** A long placeholder would wrap and make the empty field two lines tall. */
export const firstWord = (name: string) => name.trim().split(/\s+/)[0];

export type PanelKind = "attach" | "emoji" | "sticker";
/** Voice chosen in each Channel while the app is open. Before choosing, it is the one of the last message there. */
const useVoices = create<{ chosen: Record<string, string | null> }>(() => ({ chosen: {} }));
/** `null` speaks with the own name. */
export const chooseVoice = (id: string, maskId: string | null) => useVoices.setState((state) => ({ chosen: { ...state.chosen, [id]: maskId } }));
function useMask(features: ChannelFeatures | null) {
  const { id, spaceId, ownerId } = useChat();
  const chosen = useVoices((state) => state.chosen[id]);
  const mask = useSocialSelector((s) => {
    if (!spaceId || !features || features.masks === "off") return null;
    const wanted = chosen === undefined
      ? s.messages.findLast((message) => message.channelId === id && message.authorId === ownerId && message.kind !== "ooc" && !message.deletedAt)?.mask?.id
      : chosen;
    return (wanted && s.masks?.find((item) => item.id === wanted && item.ownerId === ownerId && item.spaceId === spaceId && !item.archived)) || null;
  });
  return [mask, (next: SocialMask | null) => chooseVoice(id, next?.id ?? null)] as const;
}

/** Everything the composer shows below: the panel that takes the place of the keyboard. */
export interface ComposerParts { bar: ReactNode; panel: ReactNode }

export function useComposer({ stage, features, resumesAt, placeholder, notifyTyping, onSent }: {
  stage: KeyboardStageState;
  /** Rules of the Channel. Null in directs and groups. */
  features: ChannelFeatures | null;
  resumesAt: number;
  placeholder: string;
  notifyTyping: (name: string) => void;
  onSent: () => void;
}): ComposerParts & { closePanel: () => void } {
  const theme = useTheme(), fonts = useFonts(), textScale = useTextScale(), { fontScale } = useWindowDimensions(), playSound = useSound();
  const { id, kind, spaceId, channelId, ownerId, demo, ui } = useChat(), rated = useAreaReady("age");
  const replyTo = useChatUi((state) => state.replyTo), editing = useChatUi((state) => state.editing);
  const me = useMember(ownerId, spaceId);
  const send = useSendMessage(id), actions = useMessageActions();
  const participants = useParticipants(id, spaceId, channelId);
  const [draft, setDraft] = useDraft(id);
  const [edit, setEdit] = useState<{ id: string; text: string } | null>(null);
  if ((editing?.id ?? null) !== (edit?.id ?? null)) setEdit(editing && { id: editing.id, text: editing.body });
  const text = edit ? edit.text : draft;
  const [cursor, setCursor] = useState(text.length);
  const [files, setFiles] = useState<PendingFile[]>([]), [options, setOptions] = useState<MessageOptions>({});
  const [panel, setPanel] = useState<PanelKind | null>(null);
  // The last panel stays drawn while the keyboard covers it or it slides away.
  const [drawn, setDrawn] = useState<PanelKind | null>(null);
  if (panel && panel !== drawn) setDrawn(panel);
  const [busy, setBusy] = useState(false), [recording, setRecording] = useState(false);
  const [writing, setWriting] = useState(false), [choosing, setChoosing] = useState(false), [tuning, setTuning] = useState(false), [searching, setSearching] = useState(false);
  const [mask, setMask] = useMask(features);
  const input = useRef<TextInput>(null);
  const roleplay = kind === "channel" && !!features && features.masks !== "off";
  const mediaAllowed = features?.media ?? true;
  const place = demo ? null : kind === "direct" ? { userId: id.slice(3) } : { channelId: channelId! };
  const replyLine = useSocialSelector((s) => (replyTo ? messageLine(s, replyTo) : ""));

  const change = (next: string) => {
    if (edit) setEdit({ ...edit, text: next });
    else setDraft(next);
  };
  const insert = (piece: string, from = cursor, to = cursor) => {
    const next = (text.slice(0, from) + piece + text.slice(to)).slice(0, MESSAGE_LIMIT);
    change(next);
    setCursor(from + piece.length);
  };
  const { closePanel: fold } = stage;
  const closePanel = useCallback(() => {
    if (!panel) return;
    setPanel(null);
    fold();
  }, [fold, panel]);
  const togglePanel = (next: PanelKind) => {
    if (panel === next) {
      input.current?.focus();
      return;
    }
    setPanel(next);
    stage.openPanel();
  };
  useEffect(() => {
    if (!panel || Platform.OS === "web") return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setPanel(null);
      stage.closePanel();
      return true;
    });
    return () => back.remove();
  }, [panel, stage]);
  // Answering or editing starts at the keyboard, wherever it was asked from.
  const target = replyTo?.id ?? editing?.id;
  useEffect(() => {
    if (!target) return;
    const timer = setTimeout(() => input.current?.focus(), 260);
    return () => clearTimeout(timer);
  }, [target]);

  const deliver = async (content: Sendable, extra: MessageOptions = options) => {
    const problem = await send(content, {
      ...extra,
      // Stepping out of the character is done with one's own name.
      mask: content.kind === "ooc" ? null : mask,
      replyTo,
      mentions: content.kind === "roll" ? [] : mentionsIn(content.body, participants).filter((person) => person !== ownerId),
    });
    if (problem) {
      toast.error(problem);
      return false;
    }
    ui.setState({ replyTo: null });
    setOptions({});
    haptics.tap();
    playSound("send");
    onSent();
    return true;
  };
  const sendText = async (value: string) => {
    const parsed = parseCommand(value);
    if ("problem" in parsed) {
      toast.error(parsed.problem);
      return false;
    }
    return deliver(parsed);
  };
  const submit = async () => {
    if (busy) return;
    if (editing) {
      if (text.trim() !== editing.body) {
        const result = await actions.edit(editing.id, text.trim());
        if (!result.ok) return toast.error(result.error.message);
      }
      return ui.setState({ editing: null });
    }
    if (files.length) {
      setBusy(true);
      for (const file of files) {
        try {
          const media = await storeFile(file, ownerId, place);
          if (!(await deliver({ kind: "text", body: encodeMedia(media) }))) return setBusy(false);
          setFiles((current) => current.filter((item) => item.id !== file.id));
        } catch (reason) {
          toast.error(reason instanceof Error ? reason.message : "No se ha podido enviar el archivo.");
          return setBusy(false);
        }
      }
      setBusy(false);
      // Already used: what was sent has to be in sight.
      if (panel === "attach") closePanel();
    }
    const value = text.trim();
    if (!value) return;
    // The field empties at once and only gets the text back when it could not be sent.
    setDraft("");
    setCursor(0);
    if (!(await sendText(value))) setDraft((current) => current || value);
  };
  const sendRecording = async ({ uri, duration, wave, mime }: Recording) => {
    const file: PendingFile = { id: randomUUID(), uri, kind: "audio", name: "Nota de voz", mime, duration };
    const media = { ...(await storeFile(file, ownerId, place)), wave };
    await deliver({ kind: "text", body: encodeMedia(media) });
    setRecording(false);
  };
  const addFiles = (pick: () => Promise<PendingFile[]>) => {
    const open = () => void pick().then(
      (added) => added.length && setFiles((current) => [...current, ...added].slice(0, 6)),
      () => toast.error("No se ha podido abrir. Vuelve a intentarlo."),
    );
    closePanel();
    // On phones the picker is another app, and what is still moving when this one pauses comes back half drawn.
    // Browsers only open it inside the click.
    if (Platform.OS === "web") open();
    else setTimeout(open, durations.slow);
  };

  const query = mentionQuery(text, cursor);
  const people = query
    ? participants.filter((person) => person.userId !== ownerId && foldText(person.name).split(/\s+/).some((word) => word.startsWith(foldText(query.query)))).slice(0, 5)
    : [];
  const commands = edit ? [] : suggestCommands(text).filter((command) => command.needs !== "dice" || !features || features.dice);
  const suggestions = [
    ...commands.map((command) => ({ key: command.name, title: command.usage, hint: command.hint, userId: null, pick: () => insert(`/${command.name} `, 0, text.length) })),
    ...people.map((person) => ({ key: person.userId, title: person.name, hint: "", userId: person.userId, pick: () => insert(`@${person.name} `, query!.from, cursor) })),
  ];
  // From here on the field offers the whole screen by itself, so the same entry leaves the "+".
  const longDraft = text.length > 140 && !editing;
  const sendable = !!text.trim() || files.length > 0;
  const light = useAnimatedStyle(() => ({ opacity: stage.light.get() }));
  const radius = theme.corners === "sharp" ? theme.radius.lg : 26;

  const context = editing
    ? { icon: "edit" as IconName, title: "Editando", line: editing.body, close: () => ui.setState({ editing: null }) }
    : replyTo && { icon: "reply" as IconName, title: `Respondes a ${messageSpeaker(replyTo)}`, line: replyLine, close: () => ui.setState({ replyTo: null }) };

  const bar = (
    <View style={{ width: "100%", maxWidth: 860, alignSelf: "center", paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8 + stage.inset, gap: 6 }}>
      {suggestions.length > 0 && (
        <Animated.View entering={theme.motion ? FadeInDown.duration(140) : undefined} exiting={theme.motion ? FadeOut.duration(90) : undefined}>
          <Glass solid radius={theme.radius.md} style={{ padding: 5 }}>
            {suggestions.map((item, index) => (
              <Press
                key={item.key}
                label={item.hint ? `${item.title}. ${item.hint}` : item.title}
                haptic="select"
                pressScale={0.99}
                onPress={item.pick}
                hoverStyle={{ backgroundColor: theme.wash }}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, borderRadius: theme.radius.sm, backgroundColor: Platform.OS === "web" && index === 0 ? theme.wash : "transparent" }}
              >
                {item.userId && <MemberAvatar userId={item.userId} spaceId={spaceId} size={28} />}
                <T variant="label" tone={item.userId ? "ink" : "accent"}>{item.title}</T>
                {!!item.hint && <T variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>{item.hint}</T>}
              </Press>
            ))}
          </Glass>
        </Animated.View>
      )}
      {optionLabels(options).length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {optionLabels(options).map((option) => (
            <Chip key={option.key} icon={option.icon} selected onRemove={() => setOptions({ ...options, [option.key]: undefined })}>{option.text}</Chip>
          ))}
        </View>
      )}
      <View>
        <Glass solid radius={radius} style={{ paddingHorizontal: 5, paddingVertical: 4 }}>
          <Animated.View pointerEvents="none" style={[{ position: "absolute", inset: 0, borderRadius: radius, boxShadow: theme.glow ? `0 0 ${Math.round(26 * theme.glow)}px ${withAlpha(theme.accent, 0.5 * theme.glow)}` : undefined }, light]}>
            <GlowEdge radius={radius} />
          </Animated.View>
          {context && (
            <Animated.View key={context.title} entering={theme.motion ? FadeIn.duration(140) : undefined} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 11, paddingTop: 3, paddingBottom: 4 }}>
              <Icon name={context.icon} size={17} color={theme.accentInk} />
              <View style={{ flex: 1 }}>
                <T variant="caption" weight="semibold" tone="accent" numberOfLines={1}>{context.title}</T>
                <T variant="caption" tone="muted" numberOfLines={1}>{context.line}</T>
              </View>
              <IconButton icon="close" label={editing ? "Dejar de editar" : "Quitar la respuesta"} size="sm" onPress={context.close} />
            </Animated.View>
          )}
          {files.length > 0 && (
            <View style={{ padding: 7 }}>
              <ScrollRow label="Archivos por enviar" bleed={7}>
                {files.map((file) => (
                  <PendingPreview key={file.id} file={file} busy={busy} onRemove={() => setFiles(files.filter((item) => item !== file))} />
                ))}
              </ScrollRow>
            </View>
          )}
          {recording ? (
            <VoiceRecorder onSend={sendRecording} onCancel={() => setRecording(false)} />
          ) : (
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 1 }}>
              {!editing && (
                <IconButton icon={panel === "attach" ? "close" : "plus"} label={panel === "attach" ? "Cerrar opciones" : "Adjuntar y más"} selected={panel === "attach"} onPress={() => (panel === "attach" ? closePanel() : togglePanel("attach"))} style={{ width: 44, height: 44 }} />
              )}
              {roleplay && !editing && <VoiceFace mask={mask} missing={features.masks === "required" && !mask} onPress={() => setChoosing(true)} />}
              <TextInput
                ref={input}
                nativeID={composerInputId}
                multiline
                accessibilityLabel="Mensaje"
                placeholder={editing ? "Cambia el mensaje" : mask ? `Como ${firstWord(mask.name)}…` : roleplay && features.masks === "required" ? "Elige tu Máscara" : placeholder}
                placeholderTextColor={theme.inkFaint}
                selectionColor={theme.accent}
                keyboardAppearance="dark"
                underlineColorAndroid="transparent"
                maxLength={MESSAGE_LIMIT}
                value={text}
                onChangeText={(next) => {
                  // The selection event arrives later on some platforms, and suggestions need the new place now.
                  setCursor(Math.max(0, cursor + next.length - text.length));
                  change(next);
                  if (next) notifyTyping(mask?.name ?? me.name);
                }}
                onSelectionChange={(event) => setCursor(event.nativeEvent.selection.end)}
                onFocus={() => {
                  setPanel(null);
                  stage.onFocus(true);
                }}
                onBlur={() => stage.onFocus(false)}
                onKeyPress={(event) => {
                  if (Platform.OS !== "web") return;
                  const key = event.nativeEvent as unknown as KeyboardEvent;
                  if (key.isComposing) return;
                  if (suggestions.length && (key.key === "Tab" || (key.key === "Enter" && !key.shiftKey))) {
                    event.preventDefault();
                    suggestions[0].pick();
                  } else if (key.key === "Enter" && !key.shiftKey) {
                    event.preventDefault();
                    void submit();
                  } else if (key.key === "Escape" && context) context.close();
                }}
                style={[
                  { flex: 1, minWidth: 0, minHeight: 44, maxHeight: 148, paddingHorizontal: 7, paddingTop: 11, paddingBottom: 10, color: theme.ink, fontFamily: fonts.regular, fontSize: 16 * textScale, lineHeight: 22 * textScale },
                  // Browsers do not grow a text area by themselves.
                  Platform.OS === "web" && ({ outlineStyle: "none", fieldSizing: "content" } as object),
                ]}
              />
              {longDraft && (
                <IconButton icon="maximize" label="Escribir a pantalla completa" onPress={() => setWriting(true)} style={{ height: 44, width: 36 }} />
              )}
              <IconButton
                icon={panel === "emoji" || panel === "sticker" ? "type" : "smile"}
                label={panel === "emoji" || panel === "sticker" ? "Volver al teclado" : "Emojis y stickers"}
                onPress={() => togglePanel(panel === "sticker" ? "sticker" : "emoji")}
                style={{ width: 40, height: 44 }}
              />
              <SendButton
                key={resumesAt}
                resumesAt={editing ? 0 : resumesAt}
                busy={busy}
                mode={editing ? "save" : sendable || !mediaAllowed ? "send" : "record"}
                disabled={!sendable && (!!editing || !mediaAllowed)}
                onPress={() => {
                  if (sendable) return void submit();
                  closePanel();
                  setRecording(true);
                }}
              />
            </View>
          )}
        </Glass>
      </View>
      {spaceId && roleplay && (
        <MaskPicker open={choosing} onClose={() => setChoosing(false)} spaceId={spaceId} channelId={id} selectedId={mask?.id ?? null} required={features.masks === "required"} onPick={setMask} />
      )}
      <Sheet open={searching} onClose={() => setSearching(false)} title="Emojis" size="tall" scroll={false}>
        <EmojiGrid
          autoFocus
          onPick={(emoji) => {
            insert(emoji);
            setSearching(false);
          }}
        />
      </Sheet>
      <SendOptionsSheet open={tuning} value={options} onChange={setOptions} onClose={() => setTuning(false)} />
      {writing && <WritingMode text={text} mask={mask} onChange={change} onClose={() => setWriting(false)} onSend={async (value) => {
        const sent = await sendText(value);
        if (sent) setDraft("");
        return sent;
      }} />}
    </View>
  );

  const tools: { icon: IconName; label: string; onPress: () => void; hidden?: boolean }[] = [
    { icon: "images", label: "Imágenes", onPress: () => addFiles(pickImages), hidden: !mediaAllowed },
    { icon: "camera", label: "Cámara", onPress: () => addFiles(takePhoto), hidden: !mediaAllowed },
    { icon: "file", label: "Archivo", onPress: () => addFiles(pickFiles), hidden: !mediaAllowed },
    { icon: "dice", label: "Tirar dados", onPress: () => { insert("/dado 1d20 ", 0, text.length); input.current?.focus(); }, hidden: !!features && !features.dice },
    { icon: "feather", label: "Escritura larga", onPress: () => { closePanel(); setWriting(true); }, hidden: longDraft },
    { icon: "timer", label: "Opciones de envío", onPress: () => setTuning(true), hidden: !demo && !rated },
  ];
  const sendSticker = (sticker: StickerId) => void deliver({ kind: "text", body: `[nhur:sticker]${sticker}` });
  // The longest word takes 62 points at the normal size, and no word may break in two.
  const toolWidth = Math.max(102, 18 + 62 * fontScale * textScale);
  const panelNode = drawn && (
    <View aria-hidden={!panel} pointerEvents={panel ? "auto" : "none"} style={{ flex: 1, width: "100%", maxWidth: 860, alignSelf: "center", paddingBottom: stage.inset }}>
      {drawn === "attach" ? (
        <ScrollView contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10, padding: 14 }}>
          {/* eslint-disable-next-line react-hooks/refs -- the refs are read on press */}
          {tools.filter((tool) => !tool.hidden).map((tool, index) => (
            <Animated.View key={tool.label} entering={theme.motion ? FadeInDown.delay(index * 22).springify().damping(19).stiffness(320) : undefined}>
              <Press label={tool.label} onPress={tool.onPress} style={{ width: toolWidth, minHeight: 88, alignItems: "center", justifyContent: "center", gap: 7, padding: 8, borderRadius: theme.radius.md, backgroundColor: theme.glassFill, borderWidth: 1, borderColor: theme.line }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}>
                  <Icon name={tool.icon} size={20} color={theme.accentInk} />
                </View>
                <T variant="caption" align="center">{tool.label}</T>
              </Press>
            </Animated.View>
          ))}
        </ScrollView>
      ) : (
        <>
          {drawn === "emoji" ? (
            <EmojiGrid
              onPick={(emoji) => insert(emoji)}
              onSearch={() => setSearching(true)}
              extra={<IconButton icon="sticker" label="Stickers" onPress={() => setPanel("sticker")} />}
            />
          ) : (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6 }}>
                <IconButton icon="smile" label="Volver a los emojis" onPress={() => setPanel("emoji")} />
                <T variant="label" tone="muted">Stickers</T>
              </View>
              <ScrollView><StickerGrid onPick={sendSticker} onPickEmote={(emote) => void deliver({ kind: "text", body: emote })} /></ScrollView>
            </>
          )}
        </>
      )}
    </View>
  );
  return { bar, panel: panelNode, closePanel };
}

/** Own face of this moment. It says who is going to speak, and a touch changes it. */
function VoiceFace({ mask, missing, onPress }: { mask: SocialMask | null; missing: boolean; onPress: () => void }) {
  const theme = useTheme(), { ownerId, spaceId } = useChat();
  const me = useMember(ownerId, spaceId);
  return (
    <Press
      label={missing ? "Elegir la Máscara con la que hablas" : `Hablas como ${mask?.name ?? me.name}. Cambiar`}
      onPress={onPress}
      pressScale={0.88}
      style={{ width: 42, height: 44, alignItems: "center", justifyContent: "center" }}
    >
      <Animated.View key={mask?.id ?? "me"} entering={theme.motion ? ZoomIn.springify().damping(14).stiffness(320) : undefined}>
        {missing ? (
          <View style={{ width: 32, height: 32, borderRadius: 11, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderStyle: "dashed", borderColor: theme.accentInk }}>
            <Icon name="mask" size={18} color={theme.accentInk} />
          </View>
        ) : mask ? <Avatar name={mask.name} picture={mask.avatar} color={mask.color} size={32} /> : <Avatar name={me.name} picture={me.avatar} size={32} />}
      </Animated.View>
      <View style={{ position: "absolute", right: 0, bottom: 3, width: 17, height: 17, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.lineStrong }}>
        <Icon name={missing ? "plus" : "chevronsUpDown"} size={11} color={theme.ink} strokeWidth={2.6} />
      </View>
    </Press>
  );
}
function SendButton({ resumesAt, busy, mode, disabled, onPress }: { resumesAt: number; busy: boolean; mode: "send" | "save" | "record"; disabled: boolean; onPress: () => void }) {
  const theme = useTheme();
  const now = useNow(resumesAt > 0, resumesAt);
  const wait = Math.ceil((resumesAt - now) / 1000);
  if (wait > 0)
    return (
      <View accessible accessibilityLabel={`Modo lento. Podrás escribir en ${wait} segundos`} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <T variant="label" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>{wait > 99 ? `${Math.ceil(wait / 60)}m` : wait}</T>
      </View>
    );
  const active = mode !== "record" && !disabled;
  return (
    <Animated.View key={mode} entering={theme.motion ? ZoomIn.springify().damping(15).stiffness(380) : undefined}>
      <IconButton
        icon={mode === "record" ? "mic" : mode === "save" ? "check" : "send"}
        label={mode === "record" ? "Grabar nota de voz" : mode === "save" ? "Guardar cambios" : "Enviar mensaje"}
        variant={active ? "primary" : "plain"}
        busy={busy}
        disabled={disabled || busy}
        onPress={onPress}
        style={{ width: 44, height: 44 }}
      />
    </Animated.View>
  );
}
function PendingPreview({ file, busy, onRemove }: { file: PendingFile; busy: boolean; onRemove: () => void }) {
  const theme = useTheme();
  return (
    <Animated.View entering={theme.motion ? ZoomIn.duration(160) : undefined} style={{ height: 76, width: file.kind === "image" ? 76 : 170, borderRadius: theme.radius.sm, overflow: "hidden", backgroundColor: theme.wash, opacity: busy ? 0.55 : 1 }}>
      {file.kind === "image" ? <Image source={{ uri: file.uri }} contentFit="cover" accessibilityLabel={file.name} style={{ flex: 1 }} /> : (
        <View style={{ flex: 1, justifyContent: "center", gap: 3, paddingHorizontal: 11, paddingRight: 34 }}>
          <Icon name="file" size={18} color={theme.accentInk} />
          <T variant="caption" numberOfLines={2}>{file.name}</T>
        </View>
      )}
      <IconButton icon="close" label={`Quitar ${file.name}`} size="sm" color="#FFFFFF" disabled={busy} onPress={onRemove} style={{ position: "absolute", top: 4, right: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(0, 0, 0, 0.6)" }} />
    </Animated.View>
  );
}
