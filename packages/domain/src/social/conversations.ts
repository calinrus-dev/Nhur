import {
  err,
  ok,
  ValidationFailure,
  type Failure,
  type Result,
} from "@nhur/core";
import type {
  BotConfiguration,
  SocialConversation,
  SocialChannel,
  SocialState,
} from "./model";
import { canAccessChannel } from "./publishing";
import { hasSpacePermission, membershipRestriction } from "./roles";
import { canOpenSpace } from "../safety/access";
export function canReadChannelMessages(
  state: SocialState,
  channel: SocialChannel,
) {
  return (
    state.memberships.includes(channel.spaceId) &&
    canAccessChannel(state, channel)
  );
}
export function canReadConversation(state: SocialState, id: string): boolean {
  const conversation = state.conversations?.find((c) => c.id === id);
  if (!conversation && id.startsWith("dm:")) {
    const peer = id.slice(3);
    return !!peer && peer !== state.ownerId && !state.blocked.includes(peer) && (
      state.ownerId === "demo-v1" || !!state.directContacts?.some((contact) => contact.userId === peer)
    );
  }
  if (!conversation) {
    const channel = state.channels.find((c) => c.id === id);
    return !!channel && canReadChannelMessages(state, channel);
  }
  if (
    conversation.access === "private" &&
    !conversation.participantIds.includes(state.ownerId) &&
    conversation.ownerId !== state.ownerId
  )
    return false;
  if (conversation.spaceId) {
    const space = state.spaces.find((s) => s.id === conversation.spaceId);
    if (
      !state.memberships.includes(conversation.spaceId) ||
      membershipRestriction(state, conversation.spaceId)?.kind === "ban" ||
      (space && !canOpenSpace(state, space))
    )
      return false;
  }
  if (conversation.channelId) {
    const channel = state.channels.find((c) => c.id === conversation.channelId);
    if (
      !channel ||
      channel.spaceId !== conversation.spaceId ||
      !canAccessChannel(state, channel)
    )
      return false;
  }
  return true;
}
export function createConversation(
  state: SocialState,
  conversation: SocialConversation,
): Result<SocialState, Failure> {
  const fail = (s: string) => err(new ValidationFailure(s));
  if (
    conversation.ownerId !== state.ownerId ||
    !conversation.name.trim() ||
    conversation.name.length > 80
  )
    return fail("Añade un nombre de hasta 80 caracteres.");
  if (conversation.kind === "bot")
    return fail("Los chats de bots se activarán al conectar el servicio.");
  if (
    state.channels.some((c) => c.id === conversation.id) ||
    state.conversations?.some((c) => c.id === conversation.id)
  )
    return fail("Esta conversación ya existe.");
  if (conversation.spaceId) {
    const space = state.spaces.find((s) => s.id === conversation.spaceId);
    if (
      !space ||
      !state.memberships.includes(space.id) ||
      membershipRestriction(state, space.id)
    )
      return fail("No puedes crear conversaciones en este Entorno.");
    if (
      conversation.kind === "voice" &&
      !hasSpacePermission(state, space, "manage_channels")
    )
      return fail("Necesitas permiso para crear llamadas en este Entorno.");
  }
  const next = {
    ...state,
    conversations: [
      ...(state.conversations ?? []),
      {
        ...conversation,
        name: conversation.name.trim(),
        participantIds: [
          ...new Set([state.ownerId, ...conversation.participantIds]),
        ],
      },
    ],
  };
  return canReadConversation(next, conversation.id)
    ? ok(next)
    : fail("Revisa el Canal y la privacidad de la conversación.");
}
export function saveBotConfiguration(
  state: SocialState,
  bot: BotConfiguration,
  maintainerId: string,
): Result<SocialState, Failure> {
  if (
    !maintainerId ||
    state.ownerId !== maintainerId ||
    bot.ownerId !== maintainerId
  )
    return err(
      new ValidationFailure(
        "La creación de bots está reservada al propietario de Nhur.",
      ),
    );
  if (
    !bot.name.trim() ||
    bot.name.length > 80 ||
    !bot.model.trim() ||
    bot.systemPrompt.length > 8000 ||
    bot.enabled
  )
    return err(
      new ValidationFailure(
        "Revisa el nombre, modelo e instrucciones. El servicio de bots todavía no está activo.",
      ),
    );
  if (bot.spaceId) {
    const space = state.spaces.find((s) => s.id === bot.spaceId);
    if (!space || !hasSpacePermission(state, space, "manage_space"))
      return err(new ValidationFailure("Necesitas administrar este Entorno."));
    if (
      bot.tools.includes("moderate_content") &&
      !hasSpacePermission(state, space, "hide_entries")
    )
      return err(
        new ValidationFailure("El bot no puede superar tus permisos."),
      );
  }
  // Secrets are deliberately absent from the serializable configuration contract.
  return ok({
    ...state,
    bots: [...(state.bots ?? []).filter((b) => b.id !== bot.id), bot],
  });
}
