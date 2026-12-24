import { sensitiveReasons, type ContentRating } from "./types";

export const isContentRating = (value: unknown): value is ContentRating => {
  if (typeof value !== "object" || value === null) return false;
  const { age, reasons, team } = value as Partial<ContentRating>;
  return [0, 16, 18].includes(age as number) && Array.isArray(reasons) && new Set(reasons).size === reasons.length &&
    reasons.every((reason) => sensitiveReasons.includes(reason)) && (team === undefined || team === true);
};
/** For everyone and with nothing to warn about: the same as not having one. */
export const isPlainRating = (rating: ContentRating | null | undefined) => !rating || (!rating.age && !rating.reasons.length);

/** The strictest of several: what is inside is at least what is outside. */
export function strictestRating(...ratings: (ContentRating | null | undefined)[]): ContentRating | undefined {
  const marked = ratings.filter((rating) => !isPlainRating(rating)) as ContentRating[];
  if (marked.length < 2) return marked[0];
  return {
    age: Math.max(...marked.map((rating) => rating.age)) as ContentRating["age"],
    reasons: sensitiveReasons.filter((reason) => marked.some((rating) => rating.reasons.includes(reason))),
  };
}
/** Whether `rating` asks at least as much as `floor`. */
export const coversRating = (rating: ContentRating | null | undefined, floor: ContentRating) =>
  (rating?.age ?? 0) >= floor.age && floor.reasons.every((reason) => rating?.reasons.includes(reason));
