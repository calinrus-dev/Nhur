import type { Href } from "expo-router";

const to = (path: string, params: Record<string, string | null | undefined> = {}): Href => {
  const query = Object.entries(params)
    .filter((entry): entry is [string, string] => !!entry[1])
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return (query ? `${path}?${query}` : path) as Href;
};
/** Every internal destination. Shared links use the same addresses, so keep names and parameters. */
export const routes = {
  global: () => to("/global"),
  explore: () => to("/explore"),
  /** All your Spaces, with what is new in each. */
  spaces: () => to("/spaces"),
  /** All the ones that can be found. */
  discover: () => to("/explore"),
  newSpace: () => to("/space-new"),
  space: (space: string) => to("/space", { space }),
  spaceTeam: (space: string) => to("/space-team", { space }),
  spaceStudio: (space: string) => to("/space-studio", { space }),
  spaceMembers: (space: string) => to("/space-members", { space }),
  spaceRoles: (space: string) => to("/space-roles", { space }),
  spaceModeration: (space: string) => to("/space-moderation", { space }),
  channels: (space: string) => to("/channels", { space }),
  channelSettings: (space: string, channel?: string) => to("/channel-settings", { space, channel }),
  chats: () => to("/chats"),
  /** Channel id, `dm:<userId>` or conversation id. `mask` enters as that character. */
  chat: (id: string, mask?: string) => to("/chat", { id, mask }),
  /** The same, at one of its messages. */
  message: (conversation: string, message: string) => to("/chat", { id: conversation, message }),
  /** Voice room of a Channel. */
  call: (channel: string) => to("/call", { channel }),
  profile: (space?: string | null) => to("/profile", { space }),
  editProfile: (space?: string | null) => to("/profile-edit", { space }),
  member: (user: string, space?: string | null, tab?: string) => to("/member", { user, space, tab }),
  /** Characters of a Space, or without it the ones of this account. */
  masks: (space?: string | null) => (space ? to("/wiki", { space, view: "masks" }) : to("/masks")),
  mask: (id: string) => to("/mask", { id }),
  /** With `channel`, saving goes back to it wearing the new character. */
  editMask: (space: string, id?: string, channel?: string) => to("/mask-edit", { space, id, channel }),
  entry: (id: string) => to("/entry", { id }),
  /** An Entry, at one of its comments. */
  comment: (entry: string, comment: string) => to("/entry", { id: entry, focus: "comments", comment }),
  compose: (space?: string | null, format?: string) => to("/compose", { space, format }),
  editEntry: (entry: string) => to("/compose", { entry }),
  wiki: (space: string, category?: string | null) => to("/wiki", { space, category }),
  wikiPage: (id: string) => to("/wiki-page", { id }),
  editWikiPage: (space: string, id?: string) => to("/wiki-edit", { space, id }),
  search: (query?: string, space?: string | null) => to("/search", { q: query, space }),
  notifications: () => to("/notifications"),
  library: () => to("/library"),
  saved: () => to("/saved"),
  rewards: () => to("/rewards"),
  store: () => to("/store"),
  glow: () => to("/glow"),
  /** Copies of this account, or of one thing. */
  export: () => to("/export"),
  /** Starts from a copy. */
  import: () => to("/import"),
  settings: () => to("/settings"),
  licenses: () => to("/licenses"),
  lab: () => to("/lab"),
};
