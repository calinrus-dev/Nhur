import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { canEditEntry, updateCollaborativeEntry } from "../social/collaboration";
import type { ContentRating } from "../safety/types";
import type { ContentMutation, EntryPatch } from "../social/features";
import type { EntryDraft, SocialState } from "../social/model";
import { moderateContent } from "../social/roles";
import { removeOwnEntry } from "./removal";

type Of<K extends ContentMutation["type"]> = Extract<ContentMutation, { type: K }>;
const fail = (message: string) => err(new ValidationFailure(message));
const gone = "Esta Entrada ya no está disponible.";
const plainRating: ContentRating = { age: 0, reasons: [] };
const authorFields = ["audience", "channelId", "collaborators", "kind", "unlockPrice"] as const;

/** Operation that takes a published Entry to what `draft` says, with only what changed. */
export function entryEdit(state: SocialState, draft: EntryDraft, at: string): Result<Of<"entry_edit">, Failure> {
  const entry = state.entries.find((item) => item.id === draft.editingEntryId);
  if (!entry) return fail(gone);
  if (draft.spaceId !== entry.spaceId) return fail("Una Entrada publicada no puede cambiar de Entorno.");
  // JSON drops what is undefined, so an emptied field says so with a value.
  const wanted: EntryPatch = {
    title: draft.title.trim(),
    body: draft.body,
    art: draft.art,
    cover: draft.cover ?? null,
    category: draft.category ?? "",
    tags: draft.tags ?? [],
    rating: draft.rating ?? plainRating,
    ...(draft.format && { format: draft.format }),
    ...(draft.coverStyle && { coverStyle: draft.coverStyle }),
    ...(entry.authorId === state.ownerId && {
      channelId: draft.channelId,
      collaborators: draft.collaborators ?? [],
      unlockPrice: draft.unlockPrice ?? 0,
      kind: draft.kind ?? "entry",
      ...(draft.audience && { audience: draft.audience }),
    }),
  };
  const before: EntryPatch = {
    ...entry,
    cover: entry.cover ?? null,
    category: entry.category ?? "",
    tags: entry.tags ?? [],
    rating: entry.rating ?? plainRating,
    collaborators: entry.collaborators ?? [],
    unlockPrice: entry.unlockPrice ?? 0,
    kind: entry.kind ?? "entry",
  };
  const patch = Object.fromEntries(
    Object.entries(wanted).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key as keyof EntryPatch])),
  ) as EntryPatch;
  return ok({ type: "entry_edit", entryId: entry.id, revision: draft.sourceRevision ?? 1, patch, at });
}

export function editEntry(state: SocialState, { entryId, revision, patch, at }: Of<"entry_edit">): Result<SocialState, Failure> {
  const entry = state.entries.find((item) => item.id === entryId);
  if (!entry) return fail(gone);
  if (!canEditEntry(state, entry) || (entry.authorId !== state.ownerId && authorFields.some((key) => key in patch)))
    return fail("No tienes permiso para editar esta Entrada.");
  const merged = { ...entry, ...patch };
  const result = updateCollaborativeEntry(
    state,
    { ...merged, category: merged.category || undefined, id: "", editingEntryId: entryId, sourceRevision: revision, updatedAt: at },
    at,
  );
  if (!result.ok) return result;
  // Whatever was being written over that revision has just been published or can no longer be.
  return ok({
    ...result.value,
    drafts: result.value.drafts.filter((draft) => draft.editingEntryId !== entryId || (draft.sourceRevision ?? 1) !== revision),
  });
}

export function removeEntry(state: SocialState, { entryId, reason, at }: Of<"entry_remove">): Result<SocialState, Failure> {
  const entry = state.entries.find((item) => item.id === entryId);
  if (!entry) return fail(gone);
  return entry.authorId === state.ownerId ? removeOwnEntry(state, entryId) : moderateContent(state, entryId, "delete", reason, null, at);
}

export function moderateEntryContent(
  state: SocialState,
  { entryId, action, reason, expiresAt, at }: Of<"entry_moderate">,
): Result<SocialState, Failure> {
  const entry = state.entries.find((item) => item.id === entryId);
  if (!entry) return fail(gone);
  if (action === "restore" && entry.reviewStatus !== "hidden") return fail("Esta Entrada no está oculta.");
  if (reason.length > 500) return fail("El motivo admite 500 caracteres.");
  if (action === "hide" && expiresAt !== null && !(Date.parse(expiresAt) > Date.parse(at))) return fail("Elige una duración válida.");
  return moderateContent(state, entryId, action, reason.trim(), expiresAt, at);
}
