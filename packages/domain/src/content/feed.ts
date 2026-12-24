import type { EntryFormat } from "../social/features";
import type { SocialEntry, SocialSpace, SocialState } from "../social/model";
import { canReadEntry } from "../social/publishing";
import { documentBlocks, readQuestion } from "./questions";

export const entryFormatOf = (entry: Pick<SocialEntry, "format">): EntryFormat => entry.format ?? "blog";
/** Declared tags, or the hashtags of the text when there are none. */
export function entryTags(entry: Pick<SocialEntry, "tags" | "body">): string[] {
  if (entry.tags?.length) return entry.tags;
  const found = entry.body.startsWith("[nhur:document:") ? [] : (entry.body.match(/(?<=^|\s)#[\p{L}\p{N}_-]+/gu) ?? []);
  return [...new Set(found.map((tag) => tag.slice(1)))].slice(0, 6);
}
const folded = (tag: string) => tag.toLocaleLowerCase("es");

/** Published Entries this account can read. What waits for review or was removed stays out of the feeds. */
export const feedEntries = (state: SocialState): SocialEntry[] =>
  state.entries.filter((entry) =>
    entry.kind !== "template" && (entry.reviewStatus ?? "published") === "published" && canReadEntry(state, entry));
const newestFirst = (a: SocialEntry, b: SocialEntry) => b.createdAt.localeCompare(a.createdAt);
export const recentEntries = (state: SocialState) => feedEntries(state).sort(newestFirst);
export const followedEntries = (state: SocialState) => {
  const people = new Set(state.follows);
  return feedEntries(state).filter((entry) => people.has(entry.authorId)).sort(newestFirst);
};

export type FeedReason = "following" | "member" | "interest" | "active" | "popular" | "recent";
export interface RankedEntry { entry: SocialEntry; score: number; reasons: FeedReason[] }
/** How much each part can add. Read them together: besides these, only what the person asked to see less of changes the order. */
export const feedWeights = {
  /** Halves every three days. */
  recent: 4,
  following: 3,
  member: 2,
  /** Tags shared with what this account liked or saved. */
  interest: 2,
  /** Places where this account has commented, voted or liked. */
  active: 1.5,
  popular: 2,
} as const;
const HALF_LIFE = 3 * 24 * 3600_000;

/** What this person asked to see less of, on this device. Tags are kept folded. */
export interface FeedLess { tags: string[]; authors: string[] }
/** State of a device that may carry that choice. It never travels to the server. */
export type TunedState = SocialState & { feedLess?: FeedLess };
/** What is left of the score of an Entry that shares a tag or the author with that list. It goes down but never disappears. */
const LESS = 0.25;
export const isShownLess = ({ feedLess }: TunedState, entry: Pick<SocialEntry, "authorId" | "tags" | "body">) =>
  !!feedLess && (feedLess.authors.includes(entry.authorId) || entryTags(entry).some((tag) => feedLess.tags.includes(folded(tag))));
export const lessOfTag = ({ feedLess }: TunedState, tag: string) => !!feedLess?.tags.includes(folded(tag));
/** Asks for less of a tag or of an author, or takes it back. */
export function showLess(state: TunedState, what: { tag: string } | { authorId: string }, on: boolean): TunedState {
  const { tags, authors } = state.feedLess ?? { tags: [], authors: [] };
  const change = (list: string[], value: string) => [...list.filter((item) => item !== value), ...(on ? [value] : [])];
  return { ...state, feedLess: "tag" in what ? { authors, tags: change(tags, folded(what.tag)) } : { tags, authors: change(authors, what.authorId) } };
}

/** What the account has shown to care about. */
function tasteOf(state: SocialState) {
  const enjoyed = new Set([...state.likes, ...state.bookmarks]);
  const interests = new Set<string>(), activity = new Map<string, number>();
  const visit = (spaceId: string | null | undefined) => spaceId && activity.set(spaceId, (activity.get(spaceId) ?? 0) + 1);
  const placeOf = new Map(state.entries.map((entry) => [entry.id, entry.spaceId]));
  for (const entry of state.entries) {
    if (!enjoyed.has(entry.id)) continue;
    visit(entry.spaceId);
    for (const tag of entryTags(entry)) interests.add(folded(tag));
  }
  for (const comment of state.comments ?? []) if (comment.authorId === state.ownerId) visit(comment.spaceId);
  for (const vote of state.votes ?? []) if (vote.userId === state.ownerId) visit(placeOf.get(vote.entryId));
  return { follows: new Set(state.follows), members: new Set(state.memberships), interests, activity };
}
type Taste = ReturnType<typeof tasteOf>;
const sharedTags = ({ interests }: Taste, entry: SocialEntry) => entryTags(entry).filter((tag) => interests.has(folded(tag)));
function pointsOf(taste: Taste, entry: SocialEntry, now: number): Record<FeedReason, number> {
  const age = Math.max(0, now - Date.parse(entry.createdAt));
  return {
    recent: feedWeights.recent * 0.5 ** (age / HALF_LIFE),
    following: taste.follows.has(entry.authorId) ? feedWeights.following : 0,
    member: entry.spaceId && taste.members.has(entry.spaceId) ? feedWeights.member : 0,
    interest: feedWeights.interest * Math.min(1, sharedTags(taste, entry).length / 2),
    active: feedWeights.active * Math.min(1, (taste.activity.get(entry.spaceId ?? "") ?? 0) / 5),
    popular: feedWeights.popular * Math.min(1, Math.log2(1 + (entry.likeCount ?? 0) + 2 * (entry.commentCount ?? 0)) / 8),
  };
}
const reasonsOf = (points: Record<FeedReason, number>) =>
  (Object.keys(points) as FeedReason[]).filter((reason) => points[reason] >= 0.75).sort((a, b) => points[b] - points[a]);

/** A reason with what it is about: the person, the Space or the tag. */
export interface NamedReason { reason: FeedReason; about?: string }
/** Why "Para ti" would show this Entry, the strongest reason first. The same count that orders the feed. */
export function whyForYou(state: SocialState, entry: SocialEntry, now: number): NamedReason[] {
  const taste = tasteOf(state), place = state.spaces.find((space) => space.id === entry.spaceId)?.name;
  return reasonsOf(pointsOf(taste, entry, now)).map((reason) => ({
    reason,
    about: reason === "following" ? entry.authorName : reason === "interest" ? sharedTags(taste, entry)[0] : reason === "member" || reason === "active" ? place : undefined,
  }));
}

/** Order of "Para ti". Every point comes from a reason that can be shown, and what the person asked to see less of goes down. */
export function rankForYou(state: TunedState, now: number): RankedEntry[] {
  const taste = tasteOf(state);
  const ranked = feedEntries(state).map((entry): RankedEntry => {
    const points = pointsOf(taste, entry, now), score = Object.values(points).reduce((sum, part) => sum + part, 0);
    return { entry, score: isShownLess(state, entry) ? score * LESS : score, reasons: reasonsOf(points) };
  });
  const order = (a: RankedEntry, b: RankedEntry) => b.score - a.score || newestFirst(a.entry, b.entry);
  // Each further Entry of the same person weighs less, so nobody fills the screen.
  const seen = new Map<string, number>();
  return ranked
    .sort(order)
    .map((item) => {
      const before = seen.get(item.entry.authorId) ?? 0;
      seen.set(item.entry.authorId, before + 1);
      return { ...item, score: item.score / (1 + before * 0.2) };
    })
    .sort(order);
}

export function relatedEntries(state: SocialState, entry: SocialEntry, limit = 4): SocialEntry[] {
  const tags = new Set(entryTags(entry).map(folded));
  return feedEntries(state)
    .filter((other) => other.id !== entry.id)
    .map((other) => ({
      other,
      score: entryTags(other).filter((tag) => tags.has(folded(tag))).length * 3 +
        (entry.spaceId && other.spaceId === entry.spaceId ? 2 : 0) + (other.authorId === entry.authorId ? 1 : 0),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || newestFirst(a.other, b.other))
    .slice(0, limit)
    .map((item) => item.other);
}
/** Tags with the most recent Entries behind them. */
export function popularTags(state: SocialState, limit = 12): { tag: string; count: number }[] {
  const tags = new Map<string, { tag: string; count: number }>();
  for (const entry of recentEntries(state).slice(0, 200))
    for (const tag of entryTags(entry)) {
      const known = tags.get(folded(tag));
      if (known) known.count++;
      else tags.set(folded(tag), { tag, count: 1 });
    }
  return [...tags.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "es")).slice(0, limit);
}
/** Spaces by what has been published in them lately. */
export function activeSpaces(state: SocialState, now: number, limit = 6): SocialSpace[] {
  const heat = new Map<string, number>();
  for (const entry of feedEntries(state)) {
    if (!entry.spaceId) continue;
    const fresh = 0.5 ** (Math.max(0, now - Date.parse(entry.createdAt)) / (7 * 24 * 3600_000));
    heat.set(entry.spaceId, (heat.get(entry.spaceId) ?? 0) + fresh * (1 + Math.log2(1 + (entry.likeCount ?? 0) + (entry.commentCount ?? 0))));
  }
  return state.spaces
    .filter((space) => space.visibility === "public" || state.memberships.includes(space.id))
    .sort((a, b) => (heat.get(b.id) ?? 0) - (heat.get(a.id) ?? 0) || (b.memberCount ?? 0) - (a.memberCount ?? 0))
    .slice(0, limit);
}
/** Place shown at the top of Global: the liveliest one still to discover, or else one of yours. */
export function spotlightSpace(state: SocialState, now: number): SocialSpace | undefined {
  const spaces = activeSpaces(state, now, state.spaces.length);
  return spaces.find((space) => !state.memberships.includes(space.id)) ?? spaces[0];
}

/** Minutes to read a text at an easy pace. */
export const readingMinutes = (text: string) => Math.max(1, Math.round((text.match(/\S+/g)?.length ?? 0) / 210));
/** Questions of a poll or quiz Entry, with their block ids. */
export const entryQuestions = (body: string) =>
  documentBlocks(body).flatMap((block) => {
    const question = readQuestion(block);
    return question ? [{ blockId: block.id, question }] : [];
  });
