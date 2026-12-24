import type { Href } from "expo-router";

/** Parts of a Space, in the order of its row. */
export const spaceParts = ["home", "channels", "entries", "wiki", "members"] as const;
export type SpacePart = (typeof spaceParts)[number];
export const isPart = (value: unknown): value is SpacePart => spaceParts.some((part) => part === value);

/** Addresses that already existed for each part. Links, notices and copies keep using them. */
const partOf: Partial<Record<string, SpacePart>> = { "/space": "home", "/channels": "channels", "/space-entries": "entries", "/wiki": "wiki", "/space-members": "members" };
const destinations = new Set(["/global", "/explore", "/chats", "/notifications", "/profile"]);

type Params = Record<string, string>;
function read(href: Href): { path: string; params: Params } {
  if (typeof href !== "string") return { path: href.pathname as string, params: Object.fromEntries(Object.entries(href.params ?? {}).flatMap(([key, value]) => (value === undefined || value === null ? [] : [[key, String(value)]]))) };
  const [path, query = ""] = href.split("?");
  return { path, params: Object.fromEntries(new URLSearchParams(query)) };
}
const write = (path: string, params: Params) => {
  const query = new URLSearchParams(params).toString();
  return (query ? `${path}?${query}` : path) as Href;
};
export const homeHref = (space: string, part: SpacePart = "home", view?: string) =>
  write("/global", { space, ...(part === "home" ? {} : { part }), ...(view ? { view } : {}) });

/**
 * Where an address really is, when it is one of the five destinations or a Space of this person, which lives in Home.
 * Null for everything that opens on top.
 */
export function mainHref(href: Href, isMine: (space: string) => boolean): Href | null {
  const { path, params } = read(href);
  if (path === "/spaces" && params.view === "discover") return "/explore" as Href;
  if (path === "/chats" && params.open) return null;
  if (destinations.has(path)) return write(path, params);
  const part = partOf[path];
  // A category of the wiki is deeper than the part itself.
  if (!part || !params.space || params.category || !isMine(params.space)) return null;
  return homeHref(params.space, part, params.view);
}
