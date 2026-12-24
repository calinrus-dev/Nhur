import {
  err,
  ok,
  ValidationFailure,
  type Result,
  type Failure,
} from "@nhur/core";
import { findQuestion } from "../content/questions";
import type { SocialState, EntryDraft, SocialEntry } from "./model";
import { canReadEntry, publicationError } from "./publishing";
import { hasSpacePermission, membershipRestriction } from "./roles";
export function canEditEntry(state: SocialState, entry: SocialEntry) {
  return (
    canReadEntry(state, entry) &&
    (entry.authorId === state.ownerId ||
      (!!entry.collaborators?.some(
        (c) => c.userId === state.ownerId && c.role === "editor",
      ) &&
        (!entry.spaceId || state.memberships.includes(entry.spaceId)))) &&
    (!entry.spaceId || !membershipRestriction(state, entry.spaceId))
  );
}
/** Votes are kept by position, so a question that already has some must keep meaning the same. */
const changesVotedQuestion = (state: SocialState, entry: SocialEntry, body: string) =>
  !!state.votes?.some((vote) => {
    if (vote.entryId !== entry.id) return false;
    const next = findQuestion(body, vote.blockId);
    return !!next && JSON.stringify({ ...next, explanation: "" }) !== JSON.stringify({ ...findQuestion(entry.body, vote.blockId), explanation: "" });
  });
export function updateCollaborativeEntry(
  state: SocialState,
  draft: EntryDraft,
  now: string,
): Result<SocialState, Failure> {
  const entry = state.entries.find((e) => e.id === draft.editingEntryId);
  if (!entry || !canEditEntry(state, entry))
    return err(
      new ValidationFailure("No tienes permiso para editar esta Entrada."),
    );
  if ((draft.sourceRevision ?? 1) !== (entry.revision ?? 1))
    return err(
      new ValidationFailure(
        "Hay una revisión más reciente. Abre de nuevo la Entrada antes de guardar.",
      ),
    );
  if (
    !draft.title.trim() ||
    draft.title.length > 120 ||
    !draft.body.trim() ||
    draft.body.length > 12000
  )
    return err(new ValidationFailure("Revisa el título y el contenido."));
  if (changesVotedQuestion(state, entry, draft.body))
    return err(new ValidationFailure("Una encuesta con votos no puede cambiar. Añade otra nueva."));
  const space = state.spaces.find((s) => s.id === entry.spaceId);
  const owner = entry.authorId === state.ownerId,
    revision = (entry.revision ?? 1) + 1;
  const next: SocialEntry = {
    ...entry,
    title: draft.title.trim(),
    body: draft.body,
    art: draft.art,
    category: draft.category,
    tags: draft.tags,
    coverStyle: draft.coverStyle,
    format: draft.format,
    cover: draft.cover,
    rating: draft.rating,
    // Otherwise an approved Entry could become anything afterwards.
    ...(space?.presentation?.requireReview && entry.reviewStatus !== "hidden" && !hasSpacePermission(state, space, "review_entries")
      ? { reviewStatus: "pending" as const }
      : {}),
    revision,
    editedAt: now,
    revisions: [
      ...(entry.revisions ?? []),
      { revision, editorId: state.ownerId, editedAt: now },
    ],
    ...(owner
      ? {
          collaborators: draft.collaborators,
          audience: draft.audience,
          unlockPrice: draft.unlockPrice,
          kind: draft.kind,
          channelId: draft.channelId,
          spaceId: draft.spaceId,
        }
      : {}),
  };
  if (owner) {
    const issue = publicationError(state, next);
    if (issue) return err(new ValidationFailure(issue));
  }
  return ok({
    ...state,
    entries: state.entries.map((e) => (e.id === entry.id ? next : e)),
    drafts: state.drafts.filter((d) => d.id !== draft.id),
  });
}
