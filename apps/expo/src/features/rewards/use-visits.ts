import { useState } from "react";
import { levelFor, levelName, levelsEnabled, membershipRestriction } from "@nhur/domain";
import { useMySpaces } from "@/data/social/selectors";
import { useSocialActions, useSocialSelector, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { changeDevicePrefs, useDevicePrefs, useDevicePrefsReady } from "@/hooks/use-device-prefs";
import { useFromClock, useToday } from "@/hooks/use-today";
import { celebrate, toast } from "@/ui";
import { daysText, flameStage, milestones, protectorStatus, visitedDays, visitIn, yesterdayOf, yesterdayStillCounts } from "./streaks";

/** Daily visit to one Space, or to all of them when `spaceId` is missing. */
export function useVisits(spaceId?: string) {
  const store = useSocialStore(), { mutate } = useSocialActions(), { demo, online } = useSocialStatus();
  const today = useToday(), spaces = useMySpaces(), loaded = useDevicePrefsReady();
  const noted = useDevicePrefs((prefs) => prefs.visitedDays), protectedDays = useDevicePrefs((prefs) => prefs.protectedDays);
  const profiles = useSocialSelector((s) => (s.spaceProfiles ?? []).filter((row) => row.userId === s.ownerId && s.memberships.includes(row.spaceId) && (!spaceId || row.spaceId === spaceId)));
  // A Space that has restricted this account does not take visits.
  const closed = useSocialSelector((s) => s.memberships.filter((id) => membershipRestriction(s, id)));
  const reachable = useFromClock(yesterdayStillCounts);
  const [busy, setBusy] = useState(false);
  const protector = protectorStatus(protectedDays, today);
  // Waiting in the queue, the visit of yesterday would arrive too late.
  const covers = loaded && protector.ready && reachable && (demo || online);
  const visits = spaces
    .filter((space) => (!spaceId || space.id === spaceId) && !closed.includes(space.id))
    .map((space) => visitIn(space.id, profiles.find((row) => row.spaceId === space.id), today, covers));
  const pending = visits.filter((visit) => !visit.done);
  const streak = Math.max(0, ...visits.map((visit) => visit.streak));

  async function checkIn(only?: string) {
    const targets = pending.filter((visit) => !only || visit.spaceId === only);
    if (busy || !targets.length) return;
    setBusy(true);
    const own = (id: string) => {
      const { spaceProfiles, ownerId } = store.getState();
      return spaceProfiles?.find((row) => row.userId === ownerId && row.spaceId === id);
    };
    let gained = 0, best = 0, visited = 0, rescued = false, problem = "";
    const risen: string[] = [];
    for (const target of targets) {
      const before = own(target.spaceId)?.reputation ?? 0;
      if (target.rescued) {
        const covered = await mutate({ type: "check_in", spaceId: target.spaceId, day: yesterdayOf(today) });
        rescued ||= covered.ok;
      }
      const result = await mutate({ type: "check_in", spaceId: target.spaceId, day: today });
      if (!result.ok) {
        problem = result.error.message;
        continue;
      }
      const after = own(target.spaceId), space = spaces.find((item) => item.id === target.spaceId);
      visited++;
      gained += (after?.reputation ?? 0) - before;
      best = Math.max(best, after?.streak ?? 0);
      const level = levelFor(after?.reputation ?? 0);
      if (space && levelsEnabled(space) && level > levelFor(before)) risen.push(`Nivel ${level} en ${space.name}${levelName(space, level) ? `: ${levelName(space, level)}` : ""}`);
    }
    setBusy(false);
    if (!visited) return toast.error(problem);
    changeDevicePrefs((prefs) => ({
      visitedDays: [...new Set([...prefs.visitedDays, today])].slice(-400),
      ...(rescued ? { protectedDays: [...prefs.protectedDays, yesterdayOf(today)].slice(-60) } : {}),
    }));
    const reached = milestones.some((stage) => stage.from === best && best > streak);
    if (reached || risen.length) celebrate();
    const news = reached ? `${daysText(best)} seguidos. Tu llama ahora es ${flameStage(best).name}` : risen[0] ?? (rescued ? `Racha a salvo: ${daysText(best)}` : `Racha de ${daysText(best)}`);
    toast.success(`${news} · +${gained} de reputación`);
    if (problem) toast.error(`En algún Entorno no se ha podido: ${problem}`);
  }

  return {
    today,
    visits,
    pending,
    /** Longest streak alive. */
    streak,
    reward: pending.reduce((sum, visit) => sum + visit.reward, 0),
    rescued: pending.some((visit) => visit.rescued),
    done: visits.length > 0 && !pending.length,
    days: visitedDays(profiles, spaceId ? [] : noted),
    protectedDays,
    protector,
    busy,
    checkIn,
  };
}
