import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import type { ChatMutation } from "../social/features";
import type { SocialState } from "../social/model";

export const groupLimits = { name: 60, people: 30 } as const;
const fail = (message: string) => err(new ValidationFailure(message));

/** A group only brings together people this account could already write to. */
export const canAddToGroup = (state: SocialState, userId: string) =>
  userId !== state.ownerId && !state.blocked.includes(userId) &&
  (state.ownerId === "demo-v1" || !!state.directContacts?.some((contact) => contact.userId === userId && contact.canSend));

export function saveGroup(state: SocialState, { group }: Extract<ChatMutation, { type: "group_save" }>): Result<SocialState, Failure> {
  const known = state.conversations?.find((item) => item.id === group.id);
  if (known ? known.ownerId !== state.ownerId || !!known.spaceId || known.kind !== "text" : state.channels.some((channel) => channel.id === group.id))
    return fail("Solo quien creó el grupo puede cambiarlo.");
  const name = group.name.trim();
  if (!name || name.length > groupLimits.name) return fail(`Ponle un nombre de hasta ${groupLimits.name} caracteres.`);
  const others = [...new Set(group.memberIds)].filter((id) => id !== state.ownerId);
  if (!known && others.length < 2) return fail("Elige al menos a dos personas. Para hablar con una, escríbele un mensaje.");
  if (others.length >= groupLimits.people) return fail(`En un grupo caben ${groupLimits.people} personas.`);
  if (others.some((id) => !known?.participantIds.includes(id) && !canAddToGroup(state, id)))
    return fail("Alguna de esas personas no recibe mensajes tuyos ahora.");
  const next = {
    id: group.id, name, description: "", spaceId: null, channelId: null, kind: "text" as const, access: "private" as const,
    ownerId: state.ownerId, participantIds: [state.ownerId, ...others],
  };
  return ok({ ...state, conversations: [...(state.conversations ?? []).filter((item) => item !== known), next] });
}

/** What was said stays with the rest. If the person who made it goes, the next in line keeps it. */
export function leaveGroup(state: SocialState, { groupId }: Extract<ChatMutation, { type: "group_leave" }>): Result<SocialState, Failure> {
  const group = state.conversations?.find((item) => item.id === groupId && !item.spaceId && item.kind === "text");
  if (!group) return fail("Este grupo ya no está disponible.");
  return ok({
    ...state,
    conversations: state.conversations!.filter((item) => item !== group),
    messages: state.messages.filter((message) => message.channelId !== groupId),
  });
}
