import type { SocialSpace, SocialState } from "../social/model";
import type { AgeBand, AgeProof, AgeRecord, ContentRating } from "./types";

/** Below this, an account cannot be used: in Spain nobody younger can agree to the use of their data. */
export const MINIMUM_AGE = 14;

/** `YYYY-MM-DD` of a day that exists, has passed and someone alive could have been born on; or null. */
export function birthDateOf(day: number, month: number, year: number, now = Date.now()): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.getTime() <= now && year >= new Date(now).getUTCFullYear() - 120 ? date.toISOString().slice(0, 10) : null;
}
export const isBirthDate = (value: unknown, now = Date.now()): value is string => {
  const parts = typeof value === "string" && /^(\d{4})-(\d\d)-(\d\d)$/.exec(value);
  return !!parts && birthDateOf(Number(parts[3]), Number(parts[2]), Number(parts[1]), now) === value;
};
/** Whole years. Who is born on 29 February has their birthday on 1 March. */
export function yearsSince(birthDate: string, now = Date.now()) {
  const [year, month, day] = birthDate.split("-").map(Number), today = new Date(now);
  const early = today.getUTCMonth() + 1 < month || (today.getUTCMonth() + 1 === month && today.getUTCDate() < day);
  return today.getUTCFullYear() - year - (early ? 1 : 0);
}
export function ageBand(age: AgeRecord | undefined, now = Date.now()): AgeBand {
  if (!age?.birthDate) return "unknown";
  const years = yearsSince(age.birthDate, now);
  return years < 16 ? "under16" : years < 18 ? "teen" : "adult";
}
type WithAge = Pick<SocialState, "age">;
/** Someone who said to be under 18. It turns the protective settings on. */
export const isMinor = ({ age }: WithAge, now = Date.now()) => ["under16", "teen"].includes(ageBand(age, now));

/**
 * Whether this account can open something for that age. A declared date opens +16, but +18 needs a check on top of it:
 * saying one's age closes doors, it does not open them.
 */
export function reachesAge({ age }: WithAge, minimum: ContentRating["age"], now = Date.now()) {
  if (age?.refused) return false;
  if (!minimum) return true;
  const band = ageBand(age, now), proven = age?.proof?.threshold ?? 0;
  if (minimum === 16) return band === "teen" || band === "adult" || (band === "unknown" && proven >= 16);
  return proven >= 18 && (band === "adult" || band === "unknown");
}
/** Buying, selling and supporting. */
export const canTrade = (state: WithAge) => !isMinor(state);
/** Whoever opens a Space for adults can look after it before there is a way of checking their age. */
export const reachesSpace = (state: SocialState, space: SocialSpace | undefined, rating: ContentRating | null | undefined) =>
  reachesAge(state, rating?.age ?? 0) || (space?.ownerId === state.ownerId && ageBand(state.age) === "adult");

/**
 * Something that can check an age: the European wallet, a provider or the signal of the system. It answers with the least
 * possible. With an account, whatever it returns only counts once the server has written it.
 */
export interface AgeVerifier {
  method: AgeProof["method"];
  title: string;
  detail: string;
  /** Null when the person gives up or the check does not reach. */
  verify: (threshold: AgeProof["threshold"]) => Promise<AgeProof | null>;
}
