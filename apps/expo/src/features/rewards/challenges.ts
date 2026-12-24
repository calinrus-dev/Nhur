import type { Href } from "expo-router";
import { localDay, type SocialState } from "@nhur/domain";
import { routes, type IconName } from "@/ui";

export interface Challenge { id: string; icon: IconName; title: string; reward: number; done: boolean; href: Href }
/** Reputation that the server gives for taking part, up to this much a day in each Space. Visits go apart. */
export const DAILY_LIMIT = 40;
/** What can be done today. Each reward is the one the server applies. */
export function challengesFor(state: SocialState, today: string): Challenge[] {
  const mine = (row: { authorId: string; createdAt: string }) => row.authorId === state.ownerId && localDay(new Date(row.createdAt)) === today;
  const channels = new Map(state.channels.filter((channel) => state.memberships.includes(channel.spaceId)).map((channel) => [channel.id, channel]));
  const lively = state.messages.findLast((message) => message.authorId !== state.ownerId && channels.has(message.channelId));
  const theirs = state.entries.findLast((entry) => entry.authorId !== state.ownerId && entry.spaceId && state.memberships.includes(entry.spaceId) && (entry.reviewStatus ?? "published") === "published");
  return [
    { id: "talk", icon: "chat", title: "Di algo en un Canal", reward: 1, done: state.messages.some((message) => mine(message) && channels.has(message.channelId)), href: lively ? routes.chat(lively.channelId) : routes.chats() },
    { id: "comment", icon: "quoteBubble", title: "Comenta una Entrada", reward: 2, done: (state.comments ?? []).some((comment) => mine(comment) && !!comment.spaceId && !comment.deletedAt), href: theirs ? { pathname: "/entry", params: { id: theirs.id, focus: "comments" } } : routes.global() },
    { id: "publish", icon: "feather", title: "Publica algo tuyo en un Entorno", reward: 5, done: state.entries.some((entry) => mine(entry) && !!entry.spaceId), href: routes.compose() },
  ];
}
