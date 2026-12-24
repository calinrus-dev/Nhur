import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { canReadEntry, publicCard, viewerState, type MemberTitle, type ProfileViewer, type SocialMask, type SocialSpace, type SpaceProfile } from "@nhur/domain";
import { useContentQuery } from "@/features/content/derived";
import { useSocialSelector } from "@/features/social/social-context";
import { visibleMask } from "./mask-parts";
import { viewerKey } from "./pins";

export const profileTabs = [
  { value: "featured", label: "Destacado" },
  { value: "entries", label: "Entradas" },
  { value: "masks", label: "Máscaras" },
  { value: "wall", label: "Muro" },
  { value: "places", label: "Comunidades" },
] as const;
export type ProfileTab = (typeof profileTabs)[number]["value"];

/** A profile opens on what its owner chose to show, unless the link asks for another part. */
export function useProfileTab() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return useState<ProfileTab>(() => profileTabs.find((item) => item.value === tab)?.value ?? "featured");
}

export interface Place { space: SocialSpace; profile: SpaceProfile | undefined }
/** Spaces where this person is, as far as whoever looks can know, the most lived first. */
export const usePlaces = (userId: string, viewer: ProfileViewer | null = null) =>
  useContentQuery<Place[]>(`places:${userId}:${viewerKey(viewer)}`, (s) => [s.spaces, s.memberships, s.spaceProfiles], (s) => {
    const { memberships } = viewerState(s, viewer);
    const rows = (s.spaceProfiles ?? []).filter((row) => row.userId === userId);
    return s.spaces
      .map((space) => ({ space, profile: rows.find((row) => row.spaceId === space.id) }))
      .filter(({ space, profile }) =>
        (userId === s.ownerId ? s.memberships.includes(space.id) : !!profile) && (space.visibility === "public" || memberships.includes(space.id)))
      .sort((a, b) => (b.profile?.reputation ?? 0) - (a.profile?.reputation ?? 0));
  });

export const useEntriesOf = (userId: string, spaceId: string | null, viewer: ProfileViewer | null) =>
  useContentQuery<string[]>(
    `entries-of:${userId}:${spaceId}:${viewerKey(viewer)}`,
    (s) => [s.entries, s.spaces, s.channels, s.memberships, s.blocked],
    (s) => {
      const seen = viewerState(s, viewer);
      return s.entries
        .filter((entry) => entry.authorId === userId && (!spaceId || entry.spaceId === spaceId) && canReadEntry(seen, entry))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((entry) => entry.id);
    },
  );
export const useMasksOf = (userId: string, spaceId: string | null, viewer: ProfileViewer | null) =>
  useContentQuery<SocialMask[]>(
    `masks-of:${userId}:${spaceId}:${viewerKey(viewer)}`,
    (s) => [s.masks, s.spaces, s.memberships, s.blocked],
    (s) => {
      const seen = viewerState(s, viewer);
      return (s.masks ?? []).filter((mask) => mask.ownerId === userId && (!spaceId || mask.spaceId === spaceId) && visibleMask(seen, mask));
    },
  );

/** Written part of a profile. In Global, other people are known by what they say of themselves in some Space. */
export function useAbout(userId: string, spaceId: string | null) {
  return useSocialSelector((s) => {
    const own = userId === s.ownerId, card = publicCard(s, userId);
    const rows = (s.spaceProfiles ?? []).filter((row) => row.userId === userId);
    const local = spaceId ? rows.find((row) => row.spaceId === spaceId) : undefined;
    return {
      card,
      local,
      bio: spaceId ? (local?.bio ?? "") : own ? s.profile.bio : (rows.find((row) => row.bio)?.bio ?? ""),
      interests: own ? s.profile.interests : "",
      theme: spaceId ? local?.theme : card?.theme,
    };
  });
}
/** Titles earned anywhere, each one once. */
export const titlesOf = (places: readonly Place[]): MemberTitle[] => {
  const all = places.flatMap(({ profile }) => profile?.titles ?? []);
  return all.filter((title, index) => all.findIndex((other) => other.text === title.text) === index);
};
