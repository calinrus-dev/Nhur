import type { ExportOptions, ExportTarget } from "./types";

export type ExportPreset = "all" | "mine" | "light";
const everything: ExportOptions = {
  scope: "all", media: true, names: "full", dates: true, reactions: true, masks: true, drafts: true, from: null, until: null,
};
export const exportPresets: Record<ExportPreset, ExportOptions> = {
  all: everything,
  mine: { ...everything, scope: "mine" },
  light: { ...everything, media: false, reactions: false, drafts: false },
};
export const presetOf = (options: ExportOptions): ExportPreset | null =>
  (Object.keys(exportPresets) as ExportPreset[]).find((key) =>
    (Object.keys(everything) as (keyof ExportOptions)[]).every((field) => exportPresets[key][field] === options[field])) ?? null;

/** Choices that change something in a copy of this. The rest are not shown. */
export function optionsFor(target: ExportTarget["kind"]): Set<keyof ExportOptions> {
  const always = ["media", "names", "dates"] as const;
  switch (target) {
    case "account":
    case "space": return new Set([...always, "scope", "reactions", "masks", "drafts", "from", "until"]);
    case "channel": return new Set([...always, "scope", "reactions", "drafts", "from", "until"]);
    case "chat": return new Set([...always, "scope", "reactions", "from", "until"]);
    case "entry": return new Set([...always, "reactions"]);
    case "wiki": return new Set([...always, "scope"]);
    case "mask": return new Set(always);
  }
}
export function inRange({ from, until }: Pick<ExportOptions, "from" | "until">, at: string) {
  const time = Date.parse(at);
  return (!from || time >= Date.parse(from)) && (!until || time <= Date.parse(until));
}
