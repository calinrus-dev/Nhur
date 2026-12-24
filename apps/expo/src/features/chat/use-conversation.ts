import { useEffect, useRef, useState } from "react";
import { getRandomValues, randomUUID } from "expo-crypto";
import {
  canPin,
  canReadChannel,
  canReadConversation,
  canWriteConversation,
  coveredLine,
  contentProblem,
  conversationPlace,
  isChannelStaff,
  markMessagesRead,
  memberView,
  messageLine,
  messageSpeaker,
  pendingRoll,
  rollDice,
  rollText,
  sendsReceipt,
  writingResumesAt,
  type ContentRating,
  type ParsedMessage,
  type SocialMask,
  type SocialMessage,
  type SocialState,
} from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { toast } from "@/ui";

/** Place, access and title of a conversation. */
export const useConversationInfo = (id: string) =>
  useSocialSelector((s) => {
    const place = conversationPlace(s, id);
    const { channel, space, peerId, conversation, kind } = place;
    const writing = canWriteConversation(s, id);
    const member = !space || s.memberships.includes(space.id);
    return {
      ...place,
      name: conversation?.name ?? channel?.name ?? (peerId ? memberView(s, peerId, null).name : "Conversación"),
      member,
      // A public Channel can be read before joining, so the person knows where they are entering.
      readable: kind === "channel"
        ? canReadChannel(s, channel!) && (member || space?.visibility === "public")
        : kind !== "missing" && canReadConversation(s, id),
      blocker: writing.ok ? null : writing.error.message,
      staff: !!space && isChannelStaff(s, space),
      canPin: canPin(s, id),
      resumesAt: writingResumesAt(s, id),
    };
  });
export type ConversationInfo = ReturnType<typeof useConversationInfo>;

const random = () => getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export interface SendOptions {
  mask?: SocialMask | null;
  replyTo?: SocialMessage | null;
  mentions?: string[];
  expiresIn?: number;
  maxViews?: number;
  unlockPrice?: number;
  /** Who it is for. Missing is for everyone. */
  rating?: ContentRating;
}
export type Sendable = Exclude<ParsedMessage, { problem: string }>;

const nameIn = (state: SocialState, id: string) => {
  const { space, channel } = conversationPlace(state, id);
  return (channel && state.profile.identities[channel.id]) || memberView(state, state.ownerId, space?.id).name;
};
/** Sends one message. Answers with the reason when it could not be sent, or null. */
export function useSendMessage(id: string) {
  const store = useSocialStore(), { mutate, update } = useSocialActions(), { demo } = useSocialStatus();
  return async (content: Sendable, options: SendOptions = {}): Promise<string | null> => {
    const state = store.getState();
    const allowed = canWriteConversation(state, id);
    if (!allowed.ok) return allowed.error.message;
    const { mask, replyTo, mentions } = options;
    const roll = content.kind === "roll"
      // With an account the server throws the dice. Until it answers the card only shows the formula.
      ? demo ? rollDice(content.request, content.label, random) : pendingRoll(content.request, content.label)
      : undefined;
    const body = content.kind === "roll" ? rollText(roll!) : content.body;
    const problem = contentProblem(state, id, { kind: content.kind, body, masked: !!mask });
    if (problem) return problem;
    const now = Date.now(), resumesAt = writingResumesAt(state, id);
    if (resumesAt > now) return "El modo lento está activo. Espera un momento.";
    const createdAt = new Date(now).toISOString();
    const bubble = state.profile.card?.cosmetics?.bubble ?? state.economy?.equippedBubble;
    const extras = {
      // The other kinds are not drawn inside a bubble.
      ...(content.kind !== "text" ? { kind: content.kind } : bubble ? { bubble } : {}),
      ...(roll ? { roll } : {}),
      ...(replyTo ? { replyTo: { id: replyTo.id, authorName: messageSpeaker(replyTo), preview: (coveredLine(state, replyTo, true) ?? messageLine(state, replyTo, now)).slice(0, 160) } } : {}),
      ...(mentions?.length ? { mentions } : {}),
      ...(options.rating ? { rating: options.rating } : {}),
    };
    if (id.startsWith("dm:") && !demo) {
      if (options.expiresIn || options.maxViews || options.unlockPrice)
        return "Con tu cuenta aún no se pueden enviar mensajes temporales ni con LX.";
      const sent = await mutate({ type: "direct_message", peerId: id.slice(3), messageId: randomUUID(), body, createdAt, ...extras });
      return sent.ok ? null : sent.error.message;
    }
    const message: SocialMessage = {
      id: randomUUID(),
      channelId: id,
      authorId: state.ownerId,
      authorName: nameIn(state, id).slice(0, 40),
      body,
      createdAt,
      ...extras,
      ...(mask ? { mask: { id: mask.id, name: mask.name, avatar: mask.avatar, color: mask.color } } : {}),
      ...(options.expiresIn ? { expiresAt: new Date(now + options.expiresIn * 1000).toISOString() } : {}),
      ...(options.maxViews ? { maxViews: options.maxViews } : {}),
      ...(options.unlockPrice ? { unlockPrice: options.unlockPrice, creatorPlan: state.economy?.plan ?? "free" } : {}),
    };
    const result = id.startsWith("dm:")
      ? await update((s) => ({ ...s, messages: [...s.messages, message] }))
      : await mutate({ type: "message", message });
    if (store.getState().heldMessages?.some((held) => held.id === message.id && held.action !== "flag")) toast.info("El equipo lo leerá antes de publicarlo.");
    return result.ok ? null : result.error.message;
  };
}

/** Actions over a message. Each one explains itself when it fails. */
export function useMessageActions() {
  const { mutate } = useSocialActions(), store = useSocialStore();
  const run = async (task: ReturnType<typeof mutate>) => {
    const result = await task;
    if (!result.ok) toast.error(result.error.message);
    return result.ok;
  };
  const now = () => new Date().toISOString();
  return {
    react: (message: SocialMessage, emoji: string, on?: boolean) => {
      const { ownerId, messages } = store.getState();
      const people = messages.find((item) => item.id === message.id)?.reactions?.[emoji];
      return run(mutate({ type: "message_react", messageId: message.id, emoji, on: on ?? !people?.includes(ownerId) }));
    },
    edit: (messageId: string, body: string) => mutate({ type: "message_edit", messageId, body, at: now() }),
    remove: (messageId: string) => run(mutate({ type: "message_delete", messageId, at: now() })),
    pin: (message: SocialMessage, on: boolean) =>
      run(mutate({ type: "message_pin", channelId: message.channelId, messageId: message.id, on, at: now() })),
  };
}

/** While the person looks at the end of the conversation, what arrives counts as read. */
export function useReadMark(id: string, messages: readonly SocialMessage[], looking: boolean, isPrivate: boolean) {
  const { markConversationRead, update } = useSocialActions();
  const last = messages.at(-1)?.id;
  useEffect(() => {
    if (!looking || !last) return;
    void markConversationRead(id);
    // Receipts for others follow the privacy choice and never include what has not been opened.
    void update((s) => {
      if (!sendsReceipt(s, id, isPrivate)) return s;
      const seen = s.messages.filter(
        (message) => message.channelId === id && message.authorId !== s.ownerId && !message.maxViews && !message.readBy?.some((reader) => reader.userId === s.ownerId),
      );
      return seen.length ? markMessagesRead(s, seen.map((message) => message.id), new Date().toISOString(), isPrivate) : s;
    });
  }, [id, last, looking, isPrivate, markConversationRead, update]);
}

/** Text being written, kept on this device for each conversation. */
export function useDraft(id: string) {
  const store = useSocialStore(), { update } = useSocialActions();
  const [text, setText] = useState(() => store.getState().messageDrafts?.[id] ?? "");
  const latest = useRef(text);
  useEffect(() => {
    latest.current = text;
  }, [text]);
  const [save] = useState(() => (next: string) => {
    if ((store.getState().messageDrafts?.[id] ?? "") === next) return;
    void update((s) => {
      const { [id]: _, ...others } = s.messageDrafts ?? {};
      return { ...s, messageDrafts: next ? { ...others, [id]: next } : others };
    });
  });
  useEffect(() => {
    const timer = setTimeout(() => save(text), 500);
    return () => clearTimeout(timer);
  }, [save, text]);
  // Going back right after the last letter must not lose it.
  useEffect(() => () => save(latest.current), [save]);
  return [text, setText] as const;
}
