import { coveredLine } from "../safety/access";
import { messageExpired, messageUnlocked } from "../social/message-lifecycle";
import { messagePreview, parseMedia } from "../social/message-content";
import type { SocialMessage, SocialState } from "../social/model";
import { rollText } from "./dice";
import { foldText, plainText } from "./rich-text";

/** One line that describes a message without opening what is covered, hidden, sold or expired. */
export function messageLine(state: SocialState, message: SocialMessage, now = Date.now()): string {
  if (message.deletedAt) return "Mensaje eliminado";
  if (messageExpired(message, now)) return "Mensaje caducado";
  const covered = coveredLine(state, message);
  if (covered) return covered;
  if (message.maxViews && message.authorId !== state.ownerId) return "Contenido para revelar";
  if (!messageUnlocked(state, message)) return `Contenido de ${message.unlockPrice} LX`;
  const media = parseMedia(message.body);
  if (media?.kind === "audio") return "Nota de voz";
  if (media) return messagePreview(message.body);
  if (message.roll) return `🎲 ${rollText(message.roll)}`;
  return plainText(messagePreview(message.body)).replace(/\s+/g, " ").trim();
}
export const messageSpeaker = (message: SocialMessage) => message.mask?.name ?? message.authorName;

/** Newest first. Covered, hidden, sold and expired messages never match. */
export function searchMessages(state: SocialState, messages: readonly SocialMessage[], query: string): SocialMessage[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return messages
    .filter((message) => {
      const text = foldText(`${messageSpeaker(message)} ${messageLine(state, message)}`);
      return !message.deletedAt && words.every((word) => text.includes(word));
    })
    .reverse();
}
