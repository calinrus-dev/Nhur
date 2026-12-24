import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import type { ContentMutation, SocialComment } from "../social/features";
import type { SocialState } from "../social/model";
import { hasSpacePermission, membershipRestriction, memberRank } from "../social/roles";
import { participationError, readableEntry, validDate } from "./access";
import { canReadWikiPage } from "./wiki";

type Of<K extends ContentMutation["type"]> = Extract<ContentMutation, { type: K }>;
const fail = (message: string) => err(new ValidationFailure(message));
export const COMMENT_LIMIT = 2000;

/** Place a comment belongs to, or undefined when this account cannot see its target. */
function commentPlace(state: SocialState, { target, targetId, spaceId }: Pick<SocialComment, "target" | "targetId" | "spaceId">) {
  if (target === "entry") return readableEntry(state, targetId)?.spaceId;
  if (target === "wiki") {
    const page = state.wikiPages?.find((item) => item.id === targetId);
    return page && canReadWikiPage(state, page) ? page.spaceId : undefined;
  }
  return state.blocked.includes(targetId) || (spaceId && !state.spaces.some((space) => space.id === spaceId)) ? undefined : spaceId;
}
/** Why this account cannot write here, or null. */
export function commentError(state: SocialState, place: Pick<SocialComment, "target" | "targetId" | "spaceId">): string | null {
  const spaceId = commentPlace(state, place);
  if (spaceId === undefined || spaceId !== place.spaceId) return "Ya no se puede comentar aquí.";
  return participationError(state, spaceId, "comentar");
}

const countInEntry = (state: SocialState, comment: SocialComment, change: 1 | -1) =>
  comment.target === "entry"
    ? state.entries.map((entry) =>
        entry.id === comment.targetId ? { ...entry, commentCount: Math.max(0, (entry.commentCount ?? 0) + change) } : entry,
      )
    : state.entries;

export function saveComment(state: SocialState, { comment }: Of<"comment_save">): Result<SocialState, Failure> {
  const body = comment.body.trim();
  if (comment.authorId !== state.ownerId) return fail("Solo puedes escribir con tu cuenta.");
  if (!body || body.length > COMMENT_LIMIT) return fail("Escribe un comentario de hasta 2.000 caracteres.");
  const comments = state.comments ?? [];
  const existing = comments.find((item) => item.id === comment.id);
  if (existing) {
    if (existing.authorId !== state.ownerId) return fail("Solo puedes editar tus comentarios.");
    if (existing.deletedAt) return fail("Este comentario ya se ha eliminado.");
    if (existing.spaceId && membershipRestriction(state, existing.spaceId)) return fail("Tienes una restricción activa en este Entorno.");
    if (existing.body === body) return ok(state);
    const edited = { ...existing, body, editedAt: comment.editedAt ?? comment.createdAt };
    return ok({ ...state, comments: comments.map((item) => (item.id === comment.id ? edited : item)) });
  }
  const problem = commentError(state, comment);
  if (problem) return fail(problem);
  if (!comment.authorName.trim() || comment.authorName.length > 40 || !validDate(comment.createdAt)) return fail("Revisa los datos del comentario.");
  if (comment.parentId) {
    const parent = comments.find((item) => item.id === comment.parentId);
    if (!parent || parent.deletedAt || parent.target !== comment.target || parent.targetId !== comment.targetId || parent.spaceId !== comment.spaceId)
      return fail("El comentario al que respondes ya no está.");
    if (parent.parentId) return fail("Responde al comentario principal del hilo.");
  }
  return ok({
    ...state,
    entries: countInEntry(state, comment, 1),
    comments: [
      ...comments,
      {
        id: comment.id,
        target: comment.target,
        targetId: comment.targetId,
        spaceId: comment.spaceId,
        parentId: comment.parentId,
        authorId: comment.authorId,
        authorName: comment.authorName.trim(),
        body,
        createdAt: comment.createdAt,
        likes: [],
      },
    ],
  });
}

export function canRemoveComment(state: SocialState, comment: SocialComment) {
  if (comment.authorId === state.ownerId) return true;
  if (comment.target === "profile" && comment.targetId === state.ownerId) return true;
  const space = state.spaces.find((item) => item.id === comment.spaceId);
  return !!space && hasSpacePermission(state, space, "hide_entries") &&
    memberRank(space, state.ownerId) > memberRank(space, comment.authorId);
}
/** Leaves an empty mark so the replies keep their place. */
export function removeComment(state: SocialState, { commentId, at }: Of<"comment_remove">): Result<SocialState, Failure> {
  const comment = state.comments?.find((item) => item.id === commentId);
  if (!comment) return fail("Este comentario ya no está.");
  if (comment.deletedAt) return ok(state);
  if (!canRemoveComment(state, comment)) return fail("No tienes permiso para eliminar este comentario.");
  return ok({
    ...state,
    entries: countInEntry(state, comment, -1),
    comments: state.comments!.map((item) => (item.id === commentId ? { ...item, body: "", likes: [], deletedAt: at } : item)),
  });
}
export function likeComment(state: SocialState, { commentId, on }: Of<"comment_like">): Result<SocialState, Failure> {
  const comment = state.comments?.find((item) => item.id === commentId);
  if (!comment || comment.deletedAt || commentPlace(state, comment) === undefined) return fail("Este comentario ya no está.");
  if (comment.spaceId && membershipRestriction(state, comment.spaceId)) return fail("Tienes una restricción activa en este Entorno.");
  if (comment.likes.includes(state.ownerId) === on) return ok(state);
  const likes = on ? [...comment.likes, state.ownerId] : comment.likes.filter((id) => id !== state.ownerId);
  return ok({ ...state, comments: state.comments!.map((item) => (item.id === commentId ? { ...item, likes } : item)) });
}

export type CommentOrder = "top" | "recent" | "oldest";
export interface CommentBranch { comment: SocialComment; replies: SocialComment[] }
/** Threads of one target. Deleted comments only appear while someone has replied to them. */
export function commentThreads(state: SocialState, target: SocialComment["target"], targetId: string, order: CommentOrder, spaceId?: string | null): CommentBranch[] {
  const replies = new Map<string, SocialComment[]>(), roots: SocialComment[] = [];
  const visible = (state.comments ?? []).filter((comment) =>
    comment.target === target && comment.targetId === targetId && (spaceId === undefined || comment.spaceId === spaceId) &&
    !state.blocked.includes(comment.authorId));
  const known = new Set(visible.map((comment) => comment.id));
  for (const comment of visible) {
    if (comment.parentId && known.has(comment.parentId)) {
      if (!comment.deletedAt) replies.set(comment.parentId, [...(replies.get(comment.parentId) ?? []), comment]);
    } else roots.push(comment);
  }
  const byDate = (a: SocialComment, b: SocialComment) => a.createdAt.localeCompare(b.createdAt);
  const weight = ({ comment, replies: answers }: CommentBranch) => comment.likes.length * 2 + answers.length;
  return roots
    .map((comment) => ({ comment, replies: (replies.get(comment.id) ?? []).sort(byDate) }))
    .filter((branch) => !branch.comment.deletedAt || branch.replies.length > 0)
    .sort((a, b) =>
      order === "oldest"
        ? byDate(a.comment, b.comment)
        : (order === "top" ? weight(b) - weight(a) : 0) || byDate(b.comment, a.comment),
    );
}
