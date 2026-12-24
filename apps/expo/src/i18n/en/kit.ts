import type { Catalog } from "../es";

export const time: Catalog["time"] = {
  now: "Just now",
  minutes: (count) => `${count} min ago`,
  hours: (count) => `${count} h ago`,
  days: (count) => `${count} d ago`,
};
export const kit: Catalog["kit"] = {
  back: "Back",
  close: "Close",
  cancel: "Cancel",
  remove: "Remove",
  search: "Search",
  clearSearch: "Clear search",
  panel: "Panel",
  online: "Online",
  away: "Away",
  level: (level, name) => `Lv ${level}${name ? ` · ${name}` : ""}`,
  color: {
    hue: "Hue",
    code: (color) => `${color} as a hex code`,
    use: (hex) => `Use ${hex}`,
    shade: (color) => `${color}: saturation and brightness`,
    shadeValue: (saturation, light) => `Saturation ${saturation}%, brightness ${light}%`,
    vivid: "More saturation",
    pale: "Less saturation",
  },
};
