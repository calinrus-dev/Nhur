import type { SpaceProfile } from "../social/features";

/** Local calendar day of a date, `YYYY-MM-DD`. */
export const localDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
export const isDay = (day: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(dayNumber(day)) && new Date(dayNumber(day) * 86_400_000).toISOString().startsWith(day);
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);
/** Reputation earned by the visit that reaches `streak` days in a row. */
export const checkInReward = (streak: number) => 5 + Math.min(streak - 1, 10);
/** What today looks like for a local profile: whether it is done and the streak still alive. */
export function checkInStatus(profile: Pick<SpaceProfile, "streak" | "lastCheckIn"> | undefined, today: string) {
  const gap = profile?.lastCheckIn ? daysBetween(profile.lastCheckIn, today) : null;
  const done = gap !== null && gap <= 0;
  const streak = gap !== null && gap <= 1 ? profile!.streak : 0;
  return { done, streak, reward: checkInReward(done ? streak : streak + 1) };
}
