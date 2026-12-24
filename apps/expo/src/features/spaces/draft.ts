import { useReducer } from "react";
import {
  sameValue,
  spaceHome,
  spacePresentation,
  type HomeSection,
  type PictureRef,
  type SocialSpace,
  type SpacePatch,
} from "@nhur/domain";
import { spaceCover } from "@/ui";
import { fullTheme, type FullTheme } from "./theme-tools";

/** Everything the studio edits, flat. */
export interface SpaceDraft {
  name: string;
  description: string;
  category: string;
  rules: string[];
  visibility: SocialSpace["visibility"];
  theme: FullTheme;
  tagline: string;
  cover: PictureRef | null;
  avatar: PictureRef | null;
  language: string;
  tags: string[];
  home: HomeSection[];
  levels: { enabled: boolean; names: string[] };
}
export function draftOf(space: SocialSpace): SpaceDraft {
  const look = spacePresentation(space);
  return {
    name: space.name,
    description: space.description,
    category: space.category,
    rules: space.rules,
    visibility: space.visibility,
    theme: fullTheme(space),
    tagline: look.tagline ?? "",
    cover: look.cover === undefined ? spaceCover(space) : look.cover,
    avatar: look.avatar ?? null,
    language: look.language ?? "",
    tags: look.tags ?? [],
    home: spaceHome(space),
    levels: look.levels ?? { enabled: true, names: [] },
  };
}

const details = ["name", "description", "category", "rules", "visibility"] as const;
const look = ["theme", "tagline", "cover", "avatar", "language", "tags", "home", "levels"] as const;
const clean = (draft: SpaceDraft): SpaceDraft => ({
  ...draft,
  name: draft.name.trim(),
  description: draft.description.trim(),
  tagline: draft.tagline.trim(),
  rules: draft.rules.map((rule) => rule.trim()).filter(Boolean),
  levels: { ...draft.levels, names: draft.levels.names.map((name) => name.trim()).filter(Boolean) },
});
/** Sends only what changed, so two people editing different things do not undo each other. */
export function patchBetween(saved: SpaceDraft, edited: SpaceDraft): SpacePatch {
  const before = clean(saved), after = clean(edited);
  const changed = <K extends keyof SpaceDraft>(keys: readonly K[]) =>
    Object.fromEntries(keys.filter((key) => !sameValue(before[key], after[key])).map((key) => [key, after[key]])) as Partial<Pick<SpaceDraft, K>>;
  const presentation = changed(look);
  return { ...changed(details), ...(Object.keys(presentation).length ? { presentation } : {}) };
}

interface History { past: SpaceDraft[]; present: SpaceDraft; future: SpaceDraft[]; last: { key: string; at: number } }
type Step =
  | { type: "change"; change: Partial<SpaceDraft>; key: string; at: number }
  | { type: "undo" }
  | { type: "redo" };
function reduce(history: History, step: Step): History {
  const { past, present, future } = history;
  if (step.type === "undo")
    return past.length ? { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future], last: { key: "", at: 0 } } : history;
  if (step.type === "redo")
    return future.length ? { past: [...past, present], present: future[0], future: future.slice(1), last: { key: "", at: 0 } } : history;
  const next = { ...present, ...step.change };
  // Dragging a slider or typing a word is one step, not fifty.
  const joined = step.key === history.last.key && step.at - history.last.at < 900 && past.length > 0;
  return { past: joined ? past : [...past.slice(-79), present], present: next, future: [], last: { key: step.key, at: step.at } };
}
export type EditDraft = (change: Partial<SpaceDraft>, key?: string) => void;
export function useDraftHistory(initial: SpaceDraft) {
  const [history, dispatch] = useReducer(reduce, initial, (present): History => ({ past: [], present, future: [], last: { key: "", at: 0 } }));
  const edit: EditDraft = (change, key) => dispatch({ type: "change", change, key: key ?? Object.keys(change).join(), at: Date.now() });
  return {
    draft: history.present,
    edit,
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
