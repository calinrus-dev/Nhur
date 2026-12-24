import { checkInReward, checkInStatus, daysBetween, localDay, type SpaceProfile } from "@nhur/domain";

export interface FlameStage { from: number; name: string; colors: [string, string]; core: string; scale: number }
/** The flame of a streak changes shape and colour at each milestone. */
export const flameStages: FlameStage[] = [
  { from: 0, name: "Por encender", colors: ["#8D8AA8", "#5D5A78"], core: "#B3B1CB", scale: 0.66 },
  { from: 1, name: "Chispa", colors: ["#FDBA74", "#F97316"], core: "#FFF1C9", scale: 0.7 },
  { from: 3, name: "Llama", colors: ["#FBBF24", "#EA580C"], core: "#FFF1C9", scale: 0.78 },
  { from: 7, name: "Hoguera", colors: ["#FACC15", "#EF4444"], core: "#FFF7D6", scale: 0.86 },
  { from: 14, name: "Faro", colors: ["#FB7185", "#C026D3"], core: "#FFE4F1", scale: 0.92 },
  { from: 30, name: "Fénix", colors: ["#E879F9", "#6366F1"], core: "#F5E8FF", scale: 0.97 },
  { from: 100, name: "Estrella", colors: ["#A5F3FC", "#3B82F6"], core: "#FFFFFF", scale: 1 },
];
export const milestones = flameStages.filter((stage) => stage.from >= 3);
export const flameStage = (days: number) => flameStages.findLast((stage) => days >= stage.from) ?? flameStages[0];
export const nextMilestone = (days: number) => milestones.find((stage) => stage.from > days);

export const addDays = (day: string, amount: number) => new Date(Date.parse(`${day}T00:00:00Z`) + amount * 86_400_000).toISOString().slice(0, 10);

/** One missed day every seven. */
export const PROTECTOR_EVERY = 7;
export function protectorStatus(protectedDays: readonly string[], today: string) {
  const last = protectedDays.at(-1);
  const wait = last ? Math.max(0, PROTECTOR_EVERY - daysBetween(last, today)) : 0;
  return { ready: wait === 0, wait };
}
/** The server accepts visits up to one day away from its own date, which is UTC. */
export const yesterdayStillCounts = (now: Date) => daysBetween(addDays(localDay(now), -1), now.toISOString().slice(0, 10)) <= 1;

export interface Visit {
  spaceId: string;
  done: boolean;
  /** Days in a row that are still alive, counting on the protector. */
  streak: number;
  /** Reputation of checking in now. */
  reward: number;
  /** Yesterday was missed and the protector will cover it. */
  rescued: boolean;
}
export function visitIn(spaceId: string, profile: SpaceProfile | undefined, today: string, protector: boolean): Visit {
  const status = checkInStatus(profile, today);
  if (!protector || !profile?.lastCheckIn || profile.streak < 2 || daysBetween(profile.lastCheckIn, today) !== 2)
    return { spaceId, ...status, rescued: false };
  const { streak } = profile;
  return { spaceId, done: false, streak, reward: checkInReward(streak + 1) + checkInReward(streak + 2), rescued: true };
}
/** Days known to be visited: the ones each current streak implies and the ones noted on this device. */
export function visitedDays(profiles: readonly SpaceProfile[], noted: readonly string[]): Set<string> {
  const days = new Set(noted);
  for (const { lastCheckIn, streak } of profiles)
    if (lastCheckIn) for (let ago = 0; ago < streak; ago++) days.add(addDays(lastCheckIn, -ago));
  return days;
}
export const yesterdayOf = (today: string) => addDays(today, -1);
export const daysText = (days: number) => `${days.toLocaleString("es-ES")} ${days === 1 ? "día" : "días"}`;
