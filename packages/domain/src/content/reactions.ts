import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import type { ContentMutation } from "../social/features";
import type { SocialState } from "../social/model";
import { membershipRestriction } from "../social/roles";
import { participationError, readableEntry, validDate } from "./access";
import { findQuestion } from "./questions";

type Of<K extends ContentMutation["type"]> = Extract<ContentMutation, { type: K }>;
const fail = (message: string) => err(new ValidationFailure(message));

export function likeEntry(state: SocialState, { entryId, on }: Of<"entry_like">): Result<SocialState, Failure> {
  const entry = readableEntry(state, entryId);
  if (!entry) return fail("Esta Entrada ya no está disponible.");
  if (entry.spaceId && membershipRestriction(state, entry.spaceId))
    return fail("Tienes una restricción activa en este Entorno.");
  const liked = state.likes.includes(entryId);
  if (liked === on) return ok(state);
  // Likes given before the counter existed are not in it.
  const count = entry.likeCount ?? (liked ? 1 : 0);
  return ok({
    ...state,
    likes: on ? [...state.likes, entryId] : state.likes.filter((id) => id !== entryId),
    entries: state.entries.map((item) =>
      item.id === entryId ? { ...item, likeCount: Math.max(0, count + (on ? 1 : -1)) } : item,
    ),
  });
}

/** One vote per person and block. A poll lets you change it, a quiz question is answered once. */
export function castVote(state: SocialState, { entryId, blockId, choices, at }: Of<"vote">): Result<SocialState, Failure> {
  const entry = readableEntry(state, entryId);
  if (!entry) return fail("Esta Entrada ya no está disponible.");
  const blocked = participationError(state, entry.spaceId, "votar");
  if (blocked) return fail(blocked);
  const question = findQuestion(entry.body, blockId);
  if (!question) return fail("Esta pregunta ya no está en la Entrada.");
  if (!validDate(at)) return fail("La fecha del voto no es válida.");
  const valid = choices.length > 0 && new Set(choices).size === choices.length &&
    choices.every((choice) => Number.isInteger(choice) && choice >= 0 && choice < question.options.length);
  if (!valid || (!question.multiple && choices.length !== 1)) return fail("Elige una opción de la lista.");
  const mine = (vote: { entryId: string; blockId: string; userId: string }) =>
    vote.entryId === entryId && vote.blockId === blockId && vote.userId === state.ownerId;
  if (question.kind === "quiz" && state.votes?.some(mine)) return fail("Ya has respondido a esta pregunta.");
  return ok({
    ...state,
    votes: [
      ...(state.votes ?? []).filter((vote) => !mine(vote)),
      { entryId, blockId, userId: state.ownerId, choices: [...choices].sort((a, b) => a - b), votedAt: at },
    ],
  });
}
