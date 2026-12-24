import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, TextInput, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { randomUUID } from "expo-crypto";
import { create } from "zustand";
import { COMMENT_LIMIT, foldText, mentionQuery, type SocialComment } from "@nhur/domain";
import { useIsMember, useMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { useMessageDraft } from "@/hooks/use-message-draft";
import { Button, Glass, Icon, IconButton, KeyboardGlow, MemberAvatar, Press, ScrollRow, Sheet, T, toast, useFonts, useTheme } from "@/ui";
import { usePeopleHere } from "./mentions";

export interface CommentPlace { target: SocialComment["target"]; targetId: string; spaceId: string | null }
/** What is being written: a comment, a reply, or a change to one already sent. */
export type CommentTask =
  | { mode: "new" }
  /** `parentId` is the start of the thread and `to` the comment being answered, which can be another reply. */
  | { mode: "reply"; parentId: string; to: string; name: string; quote: string }
  | { mode: "edit"; comment: SocialComment };
interface Writing { place: string; task: CommentTask; turn: number }

export const placeKey = (place: CommentPlace) => `${place.target}:${place.targetId}:${place.spaceId ?? ""}`;
/** The thread and its composer can be in different parts of the screen, so they meet here. */
export const useWriting = create<{ writing: Writing | null }>(() => ({ writing: null }));
export const startWriting = (place: CommentPlace, task: CommentTask) =>
  useWriting.setState(({ writing }) => ({ writing: { place: placeKey(place), task, turn: (writing?.turn ?? 0) + 1 } }));
export const stopWriting = () => useWriting.setState({ writing: null });

const newComment: CommentTask = { mode: "new" };
function Composer({ place, task, autoFocus, onDone, bare = false }: { place: CommentPlace; task: CommentTask; autoFocus: boolean; onDone: () => void; bare?: boolean }) {
  return task.mode === "edit" ? (
    <EditComposer key={task.comment.id} place={place} comment={task.comment} onDone={onDone} bare={bare} />
  ) : (
    <DraftComposer key={task.mode === "reply" ? task.parentId : "root"} place={place} task={task} autoFocus={autoFocus} onDone={onDone} bare={bare} />
  );
}
function DraftComposer({ place, task, ...box }: { place: CommentPlace; task: Exclude<CommentTask, { mode: "edit" }>; autoFocus: boolean; onDone: () => void; bare: boolean }) {
  const parentId = task.mode === "reply" ? task.parentId : null;
  const ownerId = useOwnerId(), author = useMember(ownerId, place.spaceId), { mutate, update } = useSocialActions();
  const draftKey = `comment:${placeKey(place)}:${parentId ?? ""}`;
  const [draft, setDraft, draftError] = useMessageDraft(draftKey);
  const [touched, setTouched] = useState(false);
  // Threads have one level, so answering a reply starts by naming its author.
  const text = !touched && !draft && task.mode === "reply" && task.to !== task.parentId ? `@${task.name} ` : draft;
  const setText = (next: string) => {
    setTouched(true);
    setDraft(next);
  };
  return (
    <ComposerBox
      {...box}
      place={place}
      text={text}
      onChange={setText}
      quote={task.mode === "reply" ? task.quote : undefined}
      note={task.mode === "reply" ? `Respondes a ${task.name}` : box.autoFocus && !box.bare ? "Nuevo comentario" : undefined}
      placeholder={task.mode === "reply" ? "Escribe tu respuesta" : place.target === "profile" ? "Deja algo en su muro" : "Escribe un comentario"}
      problem={draftError}
      onSend={async () => {
        const result = await mutate({
          type: "comment_save",
          comment: { id: randomUUID(), ...place, parentId, authorId: ownerId, authorName: author.name.slice(0, 40), body: text.trim(), createdAt: new Date().toISOString(), likes: [] },
        });
        if (!result.ok) return result.error.message;
        setText("");
        // Now and not after the usual delay: the next composer reads it as soon as this one closes.
        await update((s) => {
          const { [draftKey]: _sent, ...messageDrafts } = s.messageDrafts ?? {};
          return { ...s, messageDrafts };
        });
        return null;
      }}
    />
  );
}
function EditComposer({ place, comment, onDone, bare }: { place: CommentPlace; comment: SocialComment; onDone: () => void; bare: boolean }) {
  const { mutate } = useSocialActions();
  const [text, setText] = useState(comment.body);
  return (
    <ComposerBox
      autoFocus
      place={place}
      bare={bare}
      onDone={onDone}
      text={text}
      onChange={setText}
      note="Editas tu comentario"
      placeholder="Escribe un comentario"
      onSend={async () => {
        const result = await mutate({ type: "comment_save", comment: { ...comment, body: text.trim(), editedAt: new Date().toISOString() } });
        return result.ok ? null : result.error.message;
      }}
    />
  );
}

function ComposerBox({ place, text, onChange, onSend, onDone, note, quote, placeholder, problem, autoFocus, bare }: {
  place: CommentPlace;
  text: string;
  onChange: (text: string) => void;
  /** Resolves to an error to show, or null when it was sent. */
  onSend: () => Promise<string | null>;
  onDone: () => void;
  note?: string;
  /** What is being answered, so nobody has to scroll back to it. */
  quote?: string;
  placeholder: string;
  problem?: string;
  autoFocus: boolean;
  bare: boolean;
}) {
  const theme = useTheme(), fonts = useFonts(), ownerId = useOwnerId();
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const input = useRef<TextInput>(null);
  useEffect(() => {
    if (!autoFocus) return;
    // The panel has to be on screen before Android agrees to open the keyboard.
    const timer = setTimeout(() => input.current?.focus(), 120);
    return () => clearTimeout(timer);
  }, [autoFocus]);
  const [cursor, setCursor] = useState(text.length);
  const here = usePeopleHere(place), query = mentionQuery(text, cursor);
  const people = query ? here.filter((person) => person.userId !== ownerId && foldText(person.name).split(/\s+/).some((word) => word.startsWith(foldText(query.query)))).slice(0, 8) : [];
  const mention = (name: string) => {
    const before = `${text.slice(0, query!.from)}@${name} `;
    onChange(before + text.slice(cursor).replace(/^ /, ""));
    setCursor(before.length);
    input.current?.focus();
  };
  const left = COMMENT_LIMIT - text.length, shown = error || problem;
  async function send() {
    if (busy || !text.trim()) return;
    setBusy(true);
    const failure = await onSend();
    setBusy(false);
    setError(failure ?? "");
    if (!failure) onDone();
  }
  return (
    <View style={{ gap: 6 }}>
      {(!!note || !!shown) && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 9, paddingLeft: 6 }}>
          {!!quote && !shown && <Icon name="reply" size={16} color={theme.accentInk} />}
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="caption" weight="semibold" tone={shown ? "danger" : "accent"} numberOfLines={shown ? 2 : 1} accessibilityLiveRegion="polite">{shown || note}</T>
            {!!quote && !shown && <T variant="caption" tone="muted" numberOfLines={bare ? 3 : 1}>{quote}</T>}
          </View>
          {!!note && <IconButton icon="close" label="Cancelar" size="sm" color={theme.inkMuted} onPress={onDone} />}
        </View>
      )}
      {people.length > 0 && (
        <ScrollRow label="Personas a las que mencionar" bleed={0}>
          {people.map((person) => (
            <Press key={person.userId} label={`Mencionar a ${person.name}`} haptic="select" onPress={() => mention(person.name)} style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, paddingLeft: 7, paddingRight: 13, borderRadius: theme.radius.pill, backgroundColor: theme.fill }}>
              <MemberAvatar userId={person.userId} spaceId={place.spaceId} size={28} />
              <T variant="label" numberOfLines={1}>{person.name}</T>
            </Press>
          ))}
        </ScrollRow>
      )}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 9 }}>
        {!bare && <MemberAvatar userId={ownerId} spaceId={place.spaceId} size={36} style={{ marginBottom: 4 }} />}
        <View style={{ flex: 1, minHeight: 44, maxHeight: 160, justifyContent: "center", borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.fill }}>
          <TextInput
            ref={input}
            accessibilityLabel={placeholder}
            placeholder={placeholder}
            placeholderTextColor={theme.inkFaint}
            selectionColor={theme.accent}
            keyboardAppearance={theme.scheme}
            multiline
            maxLength={COMMENT_LIMIT}
            value={text}
            onChangeText={(next) => {
              setError("");
              onChange(next);
            }}
            onSelectionChange={(event) => setCursor(event.nativeEvent.selection.end)}
            onKeyPress={(event) => {
              const key = event.nativeEvent as { key: string; shiftKey?: boolean };
              if (Platform.OS !== "web" || key.key !== "Enter" || key.shiftKey) return;
              event.preventDefault();
              void send();
            }}
            style={[
              { paddingHorizontal: 14, paddingVertical: 11, color: theme.ink, fontSize: 15.5, lineHeight: 21, fontFamily: fonts.regular, maxHeight: 158 },
              Platform.OS === "web" && ({ outlineStyle: "none", fieldSizing: "content" } as object),
            ]}
          />
        </View>
        <IconButton icon="send" label="Enviar" variant="primary" disabled={!text.trim() || busy} busy={busy} onPress={() => void send()} style={{ marginBottom: 1 }} />
      </View>
      {left < 200 && <T variant="caption" tone={left < 20 ? "danger" : "faint"} align="right">{left}</T>}
    </View>
  );
}

function JoinToComment({ spaceId }: { spaceId: string }) {
  const space = useSpace(spaceId), { mutate } = useSocialActions();
  const [busy, setBusy] = useState(false);
  async function join() {
    setBusy(true);
    const result = await mutate({ type: "join", spaceId });
    setBusy(false);
    if (result.ok) toast.success(`Ya formas parte de ${space?.name}.`);
    else toast.error(result.error.message);
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46 }}>
      <T variant="callout" tone="muted" style={{ flex: 1 }}>Únete a {space?.name} para comentar.</T>
      <Button size="sm" loading={busy} onPress={() => void join()}>Unirme</Button>
    </View>
  );
}

/** Field that opens the composer over the keyboard. For threads that share the page with other content. */
export function InlineComposer({ place }: { place: CommentPlace }) {
  const theme = useTheme(), ownerId = useOwnerId(), member = useIsMember(place.spaceId);
  const key = placeKey(place);
  const writing = useWriting((state) => (state.writing?.place === key ? state.writing : null));
  const pending = useSocialSelector((s) => s.messageDrafts?.[`comment:${key}:`]);
  // The panel keeps its content while it slides away.
  const [last, setLast] = useState<Writing | null>(writing);
  if (writing && writing !== last) setLast(writing);
  if (place.spaceId && !member) return <JoinToComment spaceId={place.spaceId} />;
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <MemberAvatar userId={ownerId} spaceId={place.spaceId} size={36} />
        <Glass radius={theme.radius.lg} style={{ flex: 1 }}>
          <T
            variant="callout"
            tone={pending ? "ink" : "faint"}
            numberOfLines={1}
            accessibilityRole="button"
            onPress={() => startWriting(place, newComment)}
            style={{ paddingHorizontal: 15, paddingVertical: 12 }}
          >
            {pending || "Escribe un comentario"}
          </T>
        </Glass>
      </View>
      <Sheet open={!!writing} onClose={stopWriting} title={last?.task.mode === "reply" ? "Responder" : last?.task.mode === "edit" ? "Editar comentario" : "Comentar"}>
        {last && <Composer key={last.turn} bare place={place} task={last.task} autoFocus onDone={stopWriting} />}
      </Sheet>
    </>
  );
}
/** Composer stuck to the keyboard, for the footer of a screen where the conversation is the main part. */
export function CommentDock({ place }: { place: CommentPlace }) {
  const insets = useSafeAreaInsets(), member = useIsMember(place.spaceId);
  const key = placeKey(place);
  const writing = useWriting((state) => (state.writing?.place === key ? state.writing : null));
  return (
    <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
      <KeyboardGlow />
      <Glass overlay radius={0} border={false} style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: insets.bottom + 10 }}>
        <View style={s.dock}>
          {place.spaceId && !member ? (
            <JoinToComment spaceId={place.spaceId} />
          ) : (
            <Composer key={writing?.turn ?? 0} place={place} task={writing?.task ?? newComment} autoFocus={!!writing} onDone={stopWriting} />
          )}
        </View>
      </Glass>
    </KeyboardStickyView>
  );
}
const s = StyleSheet.create({ dock: { width: "100%", maxWidth: 760, alignSelf: "center" } });
