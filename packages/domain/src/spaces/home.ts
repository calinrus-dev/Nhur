import type { HomeSection, HomeSectionKind } from "../social/features";
import type { SocialSpace, SpacePresentation } from "../social/model";

export const defaultSpacePresentation: SpacePresentation = {
  icon: "◈",
  layout: "list",
  welcome: "",
  slowMode: 0,
  requireReview: false,
  allowLinks: true,
  roles: [],
};
export const spacePresentation = (space: SocialSpace): SpacePresentation => space.presentation ?? defaultSpacePresentation;

export const homeSectionNames: Record<HomeSectionKind, string> = {
  announcement: "Anuncio",
  featured: "Destacado",
  latest: "Lo último",
  channels: "Canales",
  wiki: "Wiki",
  members: "Quién anda por aquí",
  checkin: "Visita diaria",
  links: "Enlaces",
  text: "Texto",
  gallery: "Galería",
};
/** Sections with their own content can appear several times; the rest reflect the Space once. */
export const repeatableSections: readonly HomeSectionKind[] = ["announcement", "featured", "links", "text", "gallery"];

/** Home of a Space that has not arranged its own. */
export function defaultHome(space: SocialSpace): HomeSection[] {
  const { welcome, featuredEntryIds } = spacePresentation(space);
  return [
    ...(welcome.trim() ? [{ id: "home-welcome", kind: "announcement", title: "Te damos la bienvenida", text: welcome } as const] : []),
    { id: "home-checkin", kind: "checkin" },
    ...(featuredEntryIds?.length ? [{ id: "home-featured", kind: "featured", entryIds: featuredEntryIds.slice(0, 24), layout: "carousel" } as const] : []),
    { id: "home-channels", kind: "channels" },
    { id: "home-latest", kind: "latest", layout: "list" },
    { id: "home-wiki", kind: "wiki" },
    { id: "home-members", kind: "members" },
  ];
}
export const spaceHome = (space: SocialSpace): HomeSection[] => space.presentation?.home ?? defaultHome(space);

export const levelsEnabled = (space: SocialSpace) => space.presentation?.levels?.enabled ?? true;
