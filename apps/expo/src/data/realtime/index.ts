import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { SocialMutation } from "@nhur/domain";
import { demoPresence } from "@/data/social/demo/realtime";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { nobody, realtimeEnabled, topic, type SpacePresence } from "./hub";
import { enterConversation, onArrival, openConversations } from "./open-conversations";

export { RealtimeBridge } from "./bridge";
export type { PresenceStatus, SpacePresence } from "./hub";

/**
 * Live signals. They are ephemeral: nothing here is stored.
 * Messages and other rows arrive through the social store instead.
 */
export interface TypingPerson { userId: string; name: string }
export interface ConversationSignals {
  typing: TypingPerson[];
  /** Call while composing. Stops by itself a few seconds after the last call. */
  notifyTyping: (name: string) => void;
}

/** Whether what happens in every conversation on screen is arriving live. */
export function conversationsLive(): boolean {
  const topics = openConversations.topics();
  return realtimeEnabled && topics.length > 0 && topics.every((name) => topic(name).live);
}
const conversationOperations: readonly SocialMutation["type"][] = [
  "message", "direct_message", "message_react", "message_edit", "message_delete", "message_pin",
];
/** The server announces these to everyone in the conversation, also to whoever sent them. */
export const comesBackLive = ({ type }: SocialMutation) => conversationOperations.includes(type) && conversationsLive();

const REPEAT_MS = 2500;
const EXPIRE_MS = 5000;
const silence: TypingPerson[] = [];
const isTypingPerson = (value: unknown): value is TypingPerson => {
  const person = value as TypingPerson | null;
  return typeof person?.userId === "string" && typeof person.name === "string" && !!person.name.trim() &&
    person.name.length <= 80;
};

/** Mount it in the open conversation: it also makes its messages arrive live. */
export function useConversationSignals(conversationId: string): ConversationSignals {
  const { demo, ready } = useSocialStatus();
  const ownerId = useSocialSelector((s) => s.ownerId);
  const blocked = useSocialSelector((s) => s.blocked);
  const direct = conversationId.startsWith("dm:");
  const isChannel = useSocialSelector((s) => s.channels.some((channel) => channel.id === conversationId));
  // The server refuses the topic of a direct conversation until its first message, and each refusal delays the next try.
  const exists = useSocialSelector((s) => isChannel || (direct
    ? s.messages.some((message) => message.channelId === conversationId)
    : !!s.conversations?.some((group) => group.id === conversationId && !group.spaceId)));
  const place = !exists ? null : direct
    ? "dm:" + [ownerId, conversationId.slice(3)].sort().join(":")
    : conversationId;
  const name = realtimeEnabled && ready && !demo && place ? "typing:" + place : null;
  const [heard, setHeard] = useState<{ name: string; people: TypingPerson[] } | null>(null);
  const lastSent = useRef({ name: "", at: 0 });

  // Directs and groups come by the topic of the account, with only what this person may read.
  useEffect(() => enterConversation(conversationId, isChannel ? "channel:" + conversationId : "user:" + ownerId), [conversationId, isChannel, ownerId]);
  useEffect(() => {
    if (!name) return;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const others = (people: TypingPerson[], userId: string) => people.filter((person) => person.userId !== userId);
    const forget = (userId: string) => {
      if (!timers.has(userId)) return;
      clearTimeout(timers.get(userId));
      timers.delete(userId);
      setHeard((now) => (now?.name === name ? { name, people: others(now.people, userId) } : now));
    };
    const stopWatching = topic(name).watch({
      onEvent: (event, payload) => {
        if (event !== "typing" || !isTypingPerson(payload) || payload.userId === ownerId) return;
        const person = { userId: payload.userId, name: payload.name };
        clearTimeout(timers.get(person.userId));
        timers.set(person.userId, setTimeout(() => forget(person.userId), EXPIRE_MS));
        setHeard((now) => ({ name, people: [...others(now?.name === name ? now.people : [], person.userId), person] }));
      },
    });
    const stopArrivals = onArrival((conversation, authorId) => {
      if (conversation === conversationId) forget(authorId);
    });
    return () => {
      stopWatching();
      stopArrivals();
      timers.forEach((timer) => clearTimeout(timer));
      setHeard(null);
    };
  }, [name, conversationId, ownerId]);

  return {
    typing: heard?.name === name ? heard.people.filter((person) => !blocked.includes(person.userId)) : silence,
    notifyTyping: (displayName) => {
      if (!name) return;
      const now = Date.now();
      if (lastSent.current.name === name && now - lastSent.current.at < REPEAT_MS) return;
      lastSent.current = { name, at: now };
      topic(name).send("typing", { userId: ownerId, name: displayName.slice(0, 80) });
    },
  };
}

const noPlace = () => () => {};
/** People connected to a Space this account belongs to. */
export function useSpacePresence(spaceId?: string | null): SpacePresence {
  const { demo, ready } = useSocialStatus();
  const sample = useSocialSelector((s) => (demo && spaceId ? demoPresence(s, spaceId) : nobody));
  const isMember = useSocialSelector((s) => !!spaceId && s.memberships.includes(spaceId));
  const name = realtimeEnabled && ready && !demo && isMember ? "space:" + spaceId : null;
  const live = useSyncExternalStore(
    name ? (changed) => topic(name).watch({ onPresence: changed }) : noPlace,
    () => (name ? topic(name).presence : nobody),
    () => nobody,
  );
  return demo ? sample : live;
}
