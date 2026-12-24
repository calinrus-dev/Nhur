import { useState } from "react";
import { create } from "zustand";
import { View } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import * as Clipboard from "expo-clipboard";
import { canRemoveComment, commentError, commentThreads, type CommentBranch, type CommentOrder, type Mentionable, type SocialComment } from "@nhur/domain";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { RoleBadge, RoleName, topRole } from "@/features/channels/role-crest";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { ActionSheet, Badge, Button, confirm, FlashLight, Icon, IconButton, MemberAvatar, Press, Segmented, T, toast, useFonts, useTheme } from "@/ui";
import { InlineComposer, placeKey, startWriting, useWriting, type CommentPlace } from "./comment-composer";
import { useContentQuery } from "./derived";
import { shortTime } from "./formats";
import { LikeButton } from "./like-button";
import { CommentText, usePeopleHere } from "./mentions";

const orders = [
  { value: "top", label: "Destacados" },
  { value: "recent", label: "Recientes" },
  { value: "oldest", label: "Antiguos" },
] as const satisfies { value: CommentOrder; label: string }[];
/** The order someone prefers goes with them from one conversation to the next. */
const useOrder = create<{ order: CommentOrder }>(() => ({ order: "top" }));
const PAGE = 15, SHOWN_REPLIES = 2;

/** Comments with one level of replies and their composer. Used by Entries, wiki pages and profile walls. */
export function CommentThread({ target, targetId, spaceId, title = "Comentarios", docked = false, authorId, pointed }: {
  target: SocialComment["target"];
  targetId: string;
  spaceId: string | null;
  title?: string;
  /** The screen shows a `CommentDock`, so the thread does not repeat the composer. */
  docked?: boolean;
  /** Marks the replies of whoever made the thing commented on. */
  authorId?: string;
  /** Comment that a link points to. Its thread goes first, open and with light. */
  pointed?: string;
}) {
  const place: CommentPlace = { target, targetId, spaceId };
  const order = useOrder((state) => state.order), people = usePeopleHere(place);
  const [limit, setLimit] = useState(PAGE);
  const branches = useContentQuery(
    `comments:${target}:${targetId}:${spaceId}:${order}`,
    (s) => [s.comments, s.blocked],
    (s) => commentThreads(s, target, targetId, order, spaceId),
  );
  const holds = ({ comment, replies }: CommentBranch) => comment.id === pointed || replies.some((reply) => reply.id === pointed);
  const shown = pointed ? [...branches].sort((a, b) => Number(holds(b)) - Number(holds(a))) : branches;
  const count = branches.reduce((sum, branch) => sum + branch.replies.length + (branch.comment.deletedAt ? 0 : 1), 0);
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <T variant="heading">{title}</T>
        {count > 0 && <T variant="callout" tone="muted">{count.toLocaleString("es-ES")}</T>}
      </View>
      {!docked && <InlineComposer place={place} />}
      {branches.length > 1 && <Segmented label="Orden de los comentarios" options={orders} value={order} onChange={(next) => useOrder.setState({ order: next })} />}
      {branches.length === 0 ? (
        <View style={{ alignItems: "center", gap: 6, paddingVertical: 22 }}>
          <Icon name="quoteBubble" size={26} />
          <T variant="callout" tone="muted" align="center">Todavía no hay comentarios. Empieza tú la conversación.</T>
        </View>
      ) : (
        <View style={{ gap: 20 }}>
          {shown.slice(0, limit).map((branch) => <Branch key={branch.comment.id} branch={branch} place={place} people={people} authorId={authorId} pointed={pointed} />)}
        </View>
      )}
      {branches.length > limit && (
        <Button full variant="glass" onPress={() => setLimit(limit + PAGE)}>{`Ver ${Math.min(PAGE, branches.length - limit)} más`}</Button>
      )}
    </View>
  );
}
interface RowContext { place: CommentPlace; people: Mentionable[]; authorId?: string; pointed?: string }
function Branch({ branch: { comment, replies }, ...context }: { branch: CommentBranch } & RowContext) {
  const theme = useTheme(), key = placeKey(context.place);
  const [open, setOpen] = useState(false);
  // The answer lands at the end of the thread, so it has to be open to see it arrive.
  const answering = useWriting(({ writing }) => writing?.place === key && writing.task.mode === "reply" && writing.task.parentId === comment.id);
  if (answering && !open) setOpen(true);
  // Folded, a reply that a link points to is the one to show.
  const sought = replies.filter((reply) => reply.id === context.pointed);
  const folded = sought.length ? sought : replies.slice(0, SHOWN_REPLIES);
  const shown = open ? replies : folded;
  return (
    <Animated.View layout={theme.motion ? LinearTransition.springify().damping(26).stiffness(260) : undefined} style={{ gap: 12 }}>
      <CommentRow comment={comment} {...context} />
      {replies.length > 0 && (
        <View style={{ gap: 12, marginLeft: 19, paddingLeft: 18, borderLeftWidth: 1.5, borderLeftColor: theme.line }}>
          {shown.map((reply) => <CommentRow key={reply.id} comment={reply} {...context} />)}
          {replies.length > folded.length && (
            <Press haptic="select" hitSlop={8} expanded={open} onPress={() => setOpen(!open)} style={{ flexDirection: "row", alignItems: "center", gap: 5, minHeight: 32, alignSelf: "flex-start" }}>
              <T variant="caption" weight="semibold" tone="accent">{open ? "Mostrar menos" : `Ver ${replies.length - folded.length} más`}</T>
              <Icon name={open ? "chevronUp" : "chevronDown"} size={14} color={theme.accentInk} />
            </Press>
          )}
        </View>
      )}
    </Animated.View>
  );
}
function CommentRow({ comment, place, people, authorId, pointed }: { comment: SocialComment } & RowContext) {
  const theme = useTheme(), fonts = useFonts(), ownerId = useOwnerId(), { mutate } = useSocialActions();
  const member = useMember(comment.authorId, comment.spaceId, comment.authorName), role = topRole(member);
  const { removable, writable } = useSocialSelector((s) => ({ removable: canRemoveComment(s, comment), writable: !commentError(s, place) }));
  const [menu, setMenu] = useState(false);
  const answered = useWriting(({ writing }) => writing?.task.mode === "reply" && writing.task.to === comment.id);
  const isReply = !!comment.parentId, own = comment.authorId === ownerId;
  if (comment.deletedAt)
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 34 }}>
        <View style={{ width: 38, alignItems: "center" }}><Icon name="trash" size={16} color={theme.inkFaint} /></View>
        <T variant="callout" tone="faint">Comentario eliminado</T>
      </View>
    );
  async function remove() {
    if (!(await confirm({ title: "¿Eliminar el comentario?", body: "Las respuestas se conservan. No se puede deshacer.", action: "Eliminar", danger: true }))) return;
    const result = await mutate({ type: "comment_remove", commentId: comment.id, at: new Date().toISOString() });
    if (!result.ok) toast.error(result.error.message);
  }
  async function like(on: boolean) {
    const result = await mutate({ type: "comment_like", commentId: comment.id, on });
    if (!result.ok) toast.error(result.error.message);
  }
  const face = () => openMemberSheet(comment.authorId, comment.spaceId);
  return (
    <Animated.View entering={theme.motion ? FadeInDown.duration(220) : undefined} exiting={FadeOut.duration(140)} style={{ flexDirection: "row", gap: 11, margin: -8, padding: 8, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: answered ? theme.wash : "transparent" }}>
      {comment.id === pointed && <FlashLight />}
      <Press label={`Ver a ${member.name}`} onPress={face} style={{ alignSelf: "flex-start" }}>
        <MemberAvatar userId={comment.authorId} spaceId={comment.spaceId} name={comment.authorName} size={isReply ? 30 : 38} />
      </Press>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <RoleName name={member.name} role={role} look={member.cosmetics?.name} onPress={face} style={{ flexShrink: 1 }} />
          {comment.authorId === authorId ? <Badge icon="feather">Autor</Badge> : role && <RoleBadge role={role} />}
          <T variant="caption" tone="faint" numberOfLines={1}>{shortTime(comment.createdAt)}{comment.editedAt ? " · editado" : ""}</T>
        </View>
        <CommentText selectable people={people} spaceId={comment.spaceId} style={{ color: theme.ink, fontSize: 16, lineHeight: 25, fontFamily: fonts.regular }}>{comment.body}</CommentText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginLeft: -2 }}>
          <LikeButton size="sm" liked={comment.likes.includes(ownerId)} count={comment.likes.length} what="este comentario" onToggle={(on) => void like(on)} />
          {writable && (
            <Press label={`Responder a ${member.name}`} haptic="select" hitSlop={10} onPress={() => startWriting(place, { mode: "reply", parentId: comment.parentId ?? comment.id, to: comment.id, name: member.name, quote: comment.body.replace(/\s+/g, " ").slice(0, 160) })} style={{ minHeight: 28, justifyContent: "center" }}>
              <T variant="caption" weight="semibold" tone="muted">Responder</T>
            </Press>
          )}
          <IconButton icon="more" label="Opciones del comentario" size="sm" color={theme.inkFaint} onPress={() => setMenu(true)} />
        </View>
      </View>
      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={`Comentario de ${member.name}`}
        actions={[
          { label: "Copiar texto", icon: "copy", onPress: () => void Clipboard.setStringAsync(comment.body).then(() => toast.success("Texto copiado.")) },
          own && { label: "Editar", icon: "edit", onPress: () => startWriting(place, { mode: "edit", comment }) },
          removable && { label: "Eliminar", icon: "trash", danger: true, onPress: () => void remove() },
        ]}
      />
    </Animated.View>
  );
}
