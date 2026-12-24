import type { Catalog } from "../es";

export const channels: Catalog["channels"] = {
  search: "Search Channels",
  filter: "Filter Channels",
  all: "All",
  unread: "Unread",
  unreadCount: (count) => `Unread · ${count}`,
  voice: "Voice",
  arrange: "Arrange Channels",
  done: "Done",
  newChannel: "New Channel",
  newGroup: "New group",
  renameGroup: "Rename group",
  bring: "Bring in",
  name: "Name",
  save: "Save",
};
