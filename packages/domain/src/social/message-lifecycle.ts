import { canReadConversation } from "./conversations";
import {
  err,
  ok,
  ValidationFailure,
  type Result,
  type Failure,
} from "@nhur/core";
import type { SocialMessage, SocialState } from "./model";
import { messagePreview } from "./message-content";
import { MESSAGE_LIMIT } from "./features";
import { coveredLine } from "../safety/access";
export function messageExpired(message: SocialMessage, now: number) {
  return !!message.expiresAt && Date.parse(message.expiresAt) <= now;
}
export function messageUnlocked(state: SocialState, message: SocialMessage) {
  return (
    !message.unlockPrice ||
    message.authorId === state.ownerId ||
    !!state.economy?.unlockedMessages?.includes(message.id)
  );
}
export function socialMessagePreview(
  state: SocialState,
  message: SocialMessage,
  now = Date.now(),
) {
  if (
    state.blocked.includes(message.authorId) ||
    !canReadConversation(state, message.channelId)
  )
    return "Mensaje no disponible";
  if (message.deletedAt) return "Mensaje eliminado";
  if (messageExpired(message, now)) return "Mensaje caducado";
  const covered = coveredLine(state, message);
  if (covered) return covered;
  if (message.maxViews && message.authorId !== state.ownerId)
    return "Contenido para revelar";
  if (!messageUnlocked(state, message))
    return "Contenido desbloqueable · " + message.unlockPrice + " LX";
  return messagePreview(message.body);
}
export function changeMessage(
  state: SocialState,
  id: string,
  change:
    | { type: "edit"; body: string }
    | { type: "delete" }
    | { type: "restore" },
  now: string,
): Result<SocialState, Failure> {
  const message = state.messages.find((m) => m.id === id);
  if (!message || message.authorId !== state.ownerId)
    return err(new ValidationFailure("Solo puedes modificar tus mensajes."));
  if (messageExpired(message, Date.parse(now)))
    return err(new ValidationFailure("Este mensaje ha caducado."));
  if (!canReadConversation(state, message.channelId))
    return err(new ValidationFailure("Ya no tienes acceso al Canal."));
  let patch: Partial<SocialMessage>;
  if (change.type === "edit") {
    if (message.deletedAt || !change.body.trim() || change.body.length > MESSAGE_LIMIT)
      return err(
        new ValidationFailure("Escribe un mensaje de hasta 4.000 caracteres."),
      );
    patch = { body: change.body, editedAt: now };
  } else if (change.type === "delete")
    patch = {
      body: "",
      deletedBy: state.ownerId,
      deletedBody: message.deletedBody ?? message.body,
      deletedAt: now,
    };
  else {
    if (
      (message.deletedBy && message.deletedBy !== state.ownerId) ||
      !message.deletedAt ||
      message.deletedBody === undefined
    )
      return err(new ValidationFailure("No hay un mensaje para restaurar."));
    patch = {
      body: message.deletedBody,
      deletedBody: undefined,
      deletedAt: undefined,
      deletedBy: undefined,
    };
  }
  return ok({
    ...state,
    messages: state.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
  });
}
export function expireMessages(state: SocialState, now: number): SocialState {
  if (
    !state.messages.some(
      (m) => messageExpired(m, now) && (m.body || m.deletedBody),
    )
  )
    return state;
  return {
    ...state,
    messages: state.messages.map((m) =>
      messageExpired(m, now) ? { ...m, body: "", deletedBody: undefined } : m,
    ),
  };
}

export function revealMessage(
  state: SocialState,
  id: string,
  now: string,
): Result<SocialState, Failure> {
  const message = state.messages.find((m) => m.id === id);
  if (
    !message ||
    state.blocked.includes(message.authorId) ||
    !canReadConversation(state, message.channelId) ||
    message.deletedAt ||
    messageExpired(message, Date.parse(now)) ||
    !messageUnlocked(state, message)
  )
    return err(
      new ValidationFailure("Este mensaje no está disponible para revelar."),
    );
  if (message.authorId === state.ownerId || !message.maxViews) return ok(state);
  const previous = message.revealedBy?.find((v) => v.userId === state.ownerId);
  if ((previous?.count ?? 0) >= message.maxViews)
    return err(
      new ValidationFailure("Has consumido las aperturas de este mensaje."),
    );
  return ok({
    ...state,
    messages: state.messages.map((m) =>
      m.id === id
        ? {
            ...m,
            revealedBy: [
              ...(m.revealedBy ?? []).filter((v) => v.userId !== state.ownerId),
              {
                userId: state.ownerId,
                count: (previous?.count ?? 0) + 1,
                lastAt: now,
              },
            ],
          }
        : m,
    ),
  });
}
export function reactToMessage(
  state: SocialState,
  id: string,
  emoji: string,
): Result<SocialState, Failure> {
  const message = state.messages.find((m) => m.id === id);
  if (
    !message ||
    message.deletedAt ||
    messageExpired(message, Date.now()) ||
    !canReadConversation(state, message.channelId) ||
    !["❤️", "🔥", "😂", "✨", "👀", "✅"].includes(emoji)
  )
    return err(new ValidationFailure("Reacción no disponible."));
  const old = message.reactions?.[emoji] ?? [];
  return ok({
    ...state,
    messages: state.messages.map((m) =>
      m.id === id
        ? {
            ...m,
            reactions: {
              ...m.reactions,
              [emoji]: old.includes(state.ownerId)
                ? old.filter((v) => v !== state.ownerId)
                : [...old, state.ownerId],
            },
          }
        : m,
    ),
  });
}
export function markMessagesRead(
  state: SocialState,
  ids: string[],
  now: string,
  isPrivate: boolean,
): SocialState {
  const mode = state.privacy?.receipts ?? "all";
  if (mode === "none" || (mode === "private" && !isPrivate)) return state;
  return {
    ...state,
    messages: state.messages.map((m) =>
      ids.includes(m.id) &&
      m.authorId !== state.ownerId &&
      !state.blocked.includes(m.authorId) &&
      canReadConversation(state, m.channelId) &&
      !m.deletedAt &&
      !messageExpired(m, Date.parse(now)) &&
      messageUnlocked(state, m) &&
      !m.readBy?.some((r) => r.userId === state.ownerId)
        ? {
            ...m,
            readBy: [
              ...(m.readBy ?? []),
              { userId: state.ownerId, readAt: now },
            ],
          }
        : m,
    ),
  };
}
