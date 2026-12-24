import { err, ok, ValidationFailure } from "@nhur/core";
import { editFiltered } from "../governance/filters";
import { changeMessage } from "../social/message-lifecycle";
import type { ChatMutation, FeatureHandlers } from "../social/features";
import type { SocialMessage, SocialState } from "../social/model";
import { reportMessage } from "../social/reports";
import { moderateMessage } from "../social/roles";
import { canPin, contentProblem, messageRights } from "./access";
import { leaveGroup, saveGroup } from "./groups";

export const reactionKindLimit = 20;
export const pinLimit = 50;
const fail = (message: string) => err(new ValidationFailure(message));
const gone = "Este mensaje ya no está disponible.";
const find = (state: SocialState, id: string) => state.messages.find((message) => message.id === id);
const patch = (state: SocialState, id: string, change: (message: SocialMessage) => SocialMessage): SocialState => ({
  ...state,
  messages: state.messages.map((message) => (message.id === id ? change(message) : message)),
});
/** Same rule as the server: a short symbol, never a word. */
export const isReaction = (emoji: string) => !!emoji && [...emoji].length <= 16 && !/[a-z<>\s]/i.test(emoji);

export const chatHandlers: FeatureHandlers<ChatMutation> = {
  message_react: (state, { messageId, emoji, on }) => {
    const message = find(state, messageId);
    if (!message) return fail(gone);
    if (!isReaction(emoji)) return fail("Reacciona con un emoji.");
    if (!messageRights(state, message).react) return fail("Aquí no se puede reaccionar.");
    const people = message.reactions?.[emoji] ?? [];
    if (people.includes(state.ownerId) === on) return ok(state);
    if (on && !people.length && Object.keys(message.reactions ?? {}).length >= reactionKindLimit)
      return fail("Este mensaje ya tiene muchas reacciones distintas. Súmate a una de ellas.");
    const { [emoji]: _, ...others } = message.reactions ?? {};
    const next = on ? [...people, state.ownerId] : people.filter((id) => id !== state.ownerId);
    // An existing reaction keeps its place, so the row does not shuffle under the finger.
    const reactions = next.length ? { ...message.reactions, [emoji]: next } : others;
    return ok(patch(state, messageId, (current) => ({ ...current, reactions })));
  },

  message_edit: (state, { messageId, body, at }) => {
    const message = find(state, messageId);
    if (!message) return fail(gone);
    if (!messageRights(state, message, Date.parse(at)).edit) return fail("Este mensaje no se puede editar.");
    if (body.trimStart().toLowerCase().startsWith("[nhur:")) return fail("Escribe un mensaje de texto.");
    const problem = contentProblem(state, message.channelId, { kind: message.kind ?? "text", body, masked: !!message.mask, edited: true });
    const spaceId = state.channels.find((channel) => channel.id === message.channelId)?.spaceId;
    if (!problem && spaceId && editFiltered(state, spaceId, message, body)) return fail("El equipo tiene que ver antes ese texto. Mándalo en un mensaje nuevo.");
    return problem ? fail(problem) : changeMessage(state, messageId, { type: "edit", body }, at);
  },

  message_delete: (state, { messageId, at }) => {
    const message = find(state, messageId);
    if (!message) return fail(gone);
    if (message.deletedAt) return ok(state);
    const removed = message.authorId === state.ownerId
      ? changeMessage(state, messageId, { type: "delete" }, at)
      : moderateMessage(state, messageId, "Retirado por el equipo", at);
    if (!removed.ok) return removed;
    // Only its place in the conversation stays: what was said is not kept anywhere.
    const next = patch(removed.value, messageId, ({ mask: _m, roll: _r, replyTo: _q, mentions: _n, reactions: _e, deletedBody: _b, ...rest }) => rest);
    return ok({ ...next, pins: next.pins?.filter((pin) => pin.messageId !== messageId) });
  },

  message_report: reportMessage,
  group_save: saveGroup,
  group_leave: leaveGroup,

  message_pin: (state, { channelId, messageId, on, at }) => {
    const message = find(state, messageId);
    if (!message || message.channelId !== channelId || message.deletedAt) return fail(gone);
    if (!canPin(state, channelId)) return fail("No tienes permiso para fijar mensajes aquí.");
    const pins = state.pins ?? [];
    const pinned = pins.some((pin) => pin.messageId === messageId);
    if (pinned === on) return ok(state);
    if (!on) return ok({ ...state, pins: pins.filter((pin) => pin.messageId !== messageId) });
    if (pins.filter((pin) => pin.channelId === channelId).length >= pinLimit)
      return fail("Ya hay 50 mensajes fijados. Suelta alguno antes.");
    return ok({ ...state, pins: [...pins, { channelId, messageId, pinnedBy: state.ownerId, pinnedAt: at }] });
  },
};
