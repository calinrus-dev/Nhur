import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import type { SocialEntry, SocialState } from "../social/model";
import { hasSpacePermission, memberRank } from "../social/roles";

/** Whether this account can hide or delete an Entry written by someone else. */
export function canModerateEntry(state: SocialState, entry: SocialEntry, permission: "hide_entries" | "delete_entries") {
  const space = state.spaces.find((item) => item.id === entry.spaceId);
  return !!space && hasSpacePermission(state, space, permission) &&
    (entry.authorId === state.ownerId || memberRank(space, state.ownerId) > memberRank(space, entry.authorId));
}
/** Takes back an own Entry with everything that hangs from it. */
export function removeOwnEntry(state: SocialState, entryId: string): Result<SocialState, Failure> {
  if (!state.entries.some((entry) => entry.id === entryId && entry.authorId === state.ownerId))
    return err(new ValidationFailure("Solo puedes eliminar tus Entradas."));
  const others = (ids: string[]) => ids.filter((id) => id !== entryId);
  return ok({
    ...state,
    entries: state.entries.filter((entry) => entry.id !== entryId),
    comments: state.comments?.filter((comment) => comment.target !== "entry" || comment.targetId !== entryId),
    votes: state.votes?.filter((vote) => vote.entryId !== entryId),
    likes: others(state.likes),
    bookmarks: others(state.bookmarks),
  });
}
