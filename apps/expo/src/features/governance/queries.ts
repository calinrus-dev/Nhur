import { charterOf, deskItems, findMeasure, measuresOf, publicLog, type SocialState } from "@nhur/domain";
import { useContentQuery } from "@/features/content/derived";

const measureInputs = (s: SocialState) => [s.measureCases, s.moderationActions, s.spaces];
export const useMeasures = (spaceId: string) => useContentQuery(`measures:${spaceId}`, measureInputs, (s) => measuresOf(s, spaceId));
export const useMeasure = (id: string | null) => useContentQuery(`measure:${id}`, measureInputs, (s) => (id ? findMeasure(s, id) : undefined));
/** Measures about this account, in one Space or in all of them. */
export const useMyMeasures = (spaceId?: string) =>
  useContentQuery(`my-measures:${spaceId ?? ""}`, measureInputs, (s) => (spaceId ? [spaceId] : s.spaces.map((space) => space.id)).flatMap((id) => measuresOf(s, id).filter((item) => item.targetId === s.ownerId)));
export const useLog = (spaceId: string) => useContentQuery(`measure-log:${spaceId}`, (s) => [...measureInputs(s), s.measureLog], (s) => publicLog(s, spaceId));
export const useCharter = (spaceId: string) =>
  useContentQuery(`charter:${spaceId}`, (s) => [s.charters, s.spaces], (s) => {
    const space = s.spaces.find((item) => item.id === spaceId);
    return space && charterOf(s, space);
  });
export const useDesk = (spaceId: string, now: number) =>
  useContentQuery(
    `desk:${spaceId}:${now}`,
    (s) => [...measureInputs(s), s.memberReports, s.entryReports, s.reports, s.entries, s.wikiPages, s.heldMessages, s.memberships, s.installationOperators],
    (s) => deskItems(s, spaceId, now),
  );
