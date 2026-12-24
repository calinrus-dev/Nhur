import type { RefKind } from "@nhur/blocks";
import { canReadEntry, canReadWikiPage, type PictureRef } from "@nhur/domain";
import { visibleMask } from "@/features/profile/mask-parts";
import { useSocialSelector } from "@/features/social/social-context";
import type { IconName } from "@/ui";
import { plain } from "./block-kinds";

export interface Reference { ref: string; title: string; detail: string; icon: IconName; picture: PictureRef | null; person: boolean; color?: string }

/** What can be linked from a page, the things of its Space first. */
export function useReferences(query: string, kinds: readonly RefKind[], spaceId: string | null, limit: number): Reference[] {
  const wants = (kind: RefKind) => kinds.includes(kind);
  const entries = useSocialSelector((s) => (wants("entry") ? s.entries.filter((entry) => entry.reviewStatus !== "hidden" && canReadEntry(s, entry)) : []));
  const pages = useSocialSelector((s) => (wants("wiki") ? (s.wikiPages ?? []).filter((page) => page.status === "approved" && canReadWikiPage(s, page)) : []));
  const masks = useSocialSelector((s) => (wants("mask") ? (s.masks ?? []).filter((mask) => visibleMask(s, mask)) : []));
  const profiles = useSocialSelector((s) => (wants("member") ? (s.spaceProfiles ?? []).filter((profile) => profile.name && !s.blocked.includes(profile.userId)) : []));
  const spaces = useSocialSelector((s) => s.spaces);
  const place = (id: string | null) => spaces.find((space) => space.id === id)?.name ?? "Global";
  const people = new Map(
    [...profiles].sort((a, b) => Number(a.spaceId === spaceId) - Number(b.spaceId === spaceId)).map((profile) => [profile.userId, profile] as const),
  );
  const near = (id: string | null) => (id === spaceId ? 0 : 1);
  const wanted = plain(query.trim());
  const all: (Reference & { near: number })[] = [
    ...[...people.values()].map((item) => ({ ref: `member:${item.userId}`, title: item.name, detail: "Miembro", icon: "user" as const, picture: item.avatar, person: true, near: near(item.spaceId) })),
    ...masks.map((item) => ({ ref: `mask:${item.id}`, title: item.name, detail: `Máscara · ${place(item.spaceId)}`, icon: "mask" as const, picture: item.avatar, person: true, color: item.color, near: near(item.spaceId) })),
    ...pages.map((item) => ({ ref: `wiki:${item.id}`, title: item.title, detail: `Wiki de ${place(item.spaceId)}`, icon: "book" as const, picture: item.cover, person: false, near: near(item.spaceId) })),
    ...entries.map((item) => ({ ref: `entry:${item.id}`, title: item.title, detail: `${item.authorName} · ${place(item.spaceId)}`, icon: "feather" as const, picture: item.cover ?? (item.art ? `asset:${item.art}` : null), person: false, near: near(item.spaceId) })),
  ];
  const score = (title: string) => {
    const name = plain(title);
    return name.startsWith(wanted) ? 0 : name.split(/\s+/).some((word) => word.startsWith(wanted)) ? 1 : name.includes(wanted) ? 2 : 3;
  };
  return all
    .map((item) => ({ item, score: score(item.title) }))
    .filter((found) => found.score < 3)
    .sort((a, b) => a.score - b.score || a.item.near - b.item.near)
    .slice(0, limit)
    .map((found) => found.item);
}
