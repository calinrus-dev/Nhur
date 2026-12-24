import { ok, type Failure, type Result } from "@nhur/core";
import type { SocialSpace, SocialState } from "../social/model";
import { activeModeration, hasSpacePermission } from "../social/roles";
import { fits, no, put, spaceOf, type Op } from "./shared";
import type { CharterRule, SpaceCharter } from "./types";

/** Every rule also has to fit in `SocialSpace.rules`: 20 texts of 500 and 2.000 between all of them. */
export const charterLimits = { rules: 20, title: 120, detail: 360, example: 300, note: 240, total: 2000, versions: 10 } as const;

/** A rule as the screens that only know `rules: string[]` read it. */
export const ruleLine = (rule: Pick<CharterRule, "title" | "detail">) => (rule.detail.trim() ? `${rule.title.trim()}: ${rule.detail.trim()}` : rule.title.trim());
function ruleFrom(line: string, index: number): CharterRule {
  const id = `rule-${index + 1}`;
  const colon = line.indexOf(": ");
  if (colon > 0 && colon <= charterLimits.title) return { id, title: line.slice(0, colon), detail: line.slice(colon + 2) };
  if (line.length <= charterLimits.title) return { id, title: line, detail: "" };
  const cut = line.lastIndexOf(" ", charterLimits.title - 1);
  return { id, title: `${line.slice(0, cut > 0 ? cut : charterLimits.title - 1)}…`, detail: line };
}
/** Rules of a Space with their version. Those written as plain text, before or after, count as one more version. */
export function charterOf(state: SocialState, space: SocialSpace): SpaceCharter {
  const saved = state.charters?.find((charter) => charter.spaceId === space.id);
  if (saved && saved.rules.length === space.rules.length && saved.rules.every((rule, index) => ruleLine(rule) === space.rules[index])) return saved;
  const known = new Map(saved?.rules.map((rule) => [ruleLine(rule), rule]));
  const rules = space.rules.map((line, index) => known.get(line) ?? { ...ruleFrom(line, index), ...(saved && { id: `rule-${saved.version + 1}-${index + 1}` }) });
  return {
    id: space.id, spaceId: space.id, version: (saved?.version ?? 0) + 1, rules, note: "", at: saved?.at ?? "",
    previous: saved ? [{ version: saved.version, rules: saved.rules, at: saved.at }, ...saved.previous].slice(0, charterLimits.versions) : [],
  };
}

export interface CharterChanges { added: CharterRule[]; changed: { before: CharterRule; after: CharterRule }[]; removed: CharterRule[] }
/** What is new since a version. An unknown one is too old, so everything is new. */
export function charterChanges(charter: SpaceCharter, since: number): CharterChanges {
  if (since === charter.version) return { added: [], changed: [], removed: [] };
  const old = new Map(charter.previous.find((item) => item.version === since)?.rules.map((rule) => [rule.id, rule]));
  const changes: CharterChanges = { added: [], changed: [], removed: [] };
  for (const after of charter.rules) {
    const before = old.get(after.id);
    old.delete(after.id);
    if (!before) changes.added.push(after);
    else if (ruleLine(before) !== ruleLine(after) || (before.example ?? "") !== (after.example ?? "")) changes.changed.push({ before, after });
  }
  changes.removed.push(...old.values());
  return changes;
}
/** Version that this member read last when there is something newer, or null. Whoever joined before versions existed starts at the previous one. */
export function pendingCharter(state: SocialState, space: SocialSpace): number | null {
  if (!state.memberships.includes(space.id)) return null;
  const charter = charterOf(state, space);
  const read = state.charterAcceptances?.find((item) => item.spaceId === space.id && item.userId === state.ownerId)?.version ?? charter.previous[0]?.version ?? charter.version;
  return read < charter.version ? read : null;
}

export function charterError(rules: readonly CharterRule[], note = ""): string | null {
  if (rules.length > charterLimits.rules) return "Un Entorno admite hasta 20 normas.";
  if (new Set(rules.map((rule) => rule.id)).size !== rules.length || rules.some((rule) => !fits(rule.id, 1, 64))) return "Hay una norma repetida.";
  for (const [index, rule] of rules.entries()) {
    if (!fits(rule.title, 1, charterLimits.title)) return `Ponle un título a la norma ${index + 1}.`;
    if (!fits(rule.detail, 0, charterLimits.detail) || !fits(rule.example ?? "", 0, charterLimits.example)) return `La norma ${index + 1} es demasiado larga.`;
  }
  if (rules.map(ruleLine).join("\n").length > charterLimits.total) return "Entre todas las normas caben 2.000 caracteres. Acorta alguna explicación.";
  return fits(note, 0, charterLimits.note) ? null : "La nota admite 240 caracteres.";
}
/** Writes a new version without looking at who asks. */
export function writeCharter(state: SocialState, space: SocialSpace, rules: CharterRule[], note: string, at: string): Result<SocialState, Failure> {
  const problem = charterError(rules, note);
  if (problem) return no(problem);
  const current = charterOf(state, space);
  const clean = rules.map(({ id, title, detail, example }) => ({ id, title: title.trim(), detail: detail.trim(), ...(example?.trim() && { example: example.trim() }) }));
  const next: SpaceCharter = {
    id: space.id, spaceId: space.id, version: current.version + 1, rules: clean, note: note.trim(), at,
    previous: [{ version: current.version, rules: current.rules, at: current.at }, ...current.previous].slice(0, charterLimits.versions),
  };
  return ok({
    ...state,
    charters: put(state.charters, next),
    spaces: state.spaces.map((item) => (item.id === space.id ? { ...item, rules: clean.map(ruleLine) } : item)),
  });
}

export function saveCharter(state: SocialState, { spaceId, version, rules, note, at }: Op<"charter_save">): Result<SocialState, Failure> {
  const space = spaceOf(state, spaceId);
  if (!space || !hasSpacePermission(state, space, "manage_space")) return no("Necesitas permiso para cambiar las normas.");
  if (version !== charterOf(state, space).version) return no("Alguien ha cambiado las normas mientras escribías. Vuelve a abrirlas.");
  const written = writeCharter(state, space, rules, note, at);
  return written.ok ? acceptCharter(written.value, { type: "charter_accept", spaceId, version: version + 1, at }) : written;
}
export function acceptCharter(state: SocialState, { spaceId, version, at }: Op<"charter_accept">): Result<SocialState, Failure> {
  const space = spaceOf(state, spaceId);
  if (!space || activeModeration(state, spaceId, state.ownerId).some((action) => action.kind === "ban")) return no("Este Entorno no está disponible para ti.");
  if (charterOf(state, space).version !== version) return no("Las normas acaban de cambiar. Échales otro vistazo.");
  return ok({
    ...state,
    charterAcceptances: put(state.charterAcceptances, { id: `${spaceId}:${state.ownerId}`, spaceId, userId: state.ownerId, version, at }),
  });
}
