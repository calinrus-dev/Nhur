import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { canManageWikiCategories, canReviewWiki, wikiLimits } from "../content/wiki";
import type { SpacePatch } from "../social/features";
import { applyMutation, identityFor, type RolePermission, type SocialMutation, type SocialSpace, type SocialState } from "../social/model";
import { hasSpacePermission, memberRank } from "../social/roles";
import type { ThemeSpec } from "../social/theme-spec";
import { spacePresentation } from "../spaces/home";
import { spaceLimits } from "../spaces/validation";
import { packLimits } from "./check";
import { permissionNames, plainPieces, teamPermissions } from "./describe";
import type { Piece, PieceChannel, PieceContents, PieceKind, PieceRole, PieceWikiCategory, PieceWikiPage } from "./types";

/** One thing that a pack adds. It can be left out on its own. */
export interface PlanStep {
  /** The same every time that the same pieces are planned. */
  id: string;
  kind: PieceKind | "create";
  label: string;
  detail?: string;
  /** What is there now and would stop being there. */
  replaces?: string;
  /** Something to know before accepting. */
  warning?: string;
  /** Why it cannot be done here. It has no operations. */
  problem?: string;
  skipped?: boolean;
  /** Team permissions that the role of this step carries, granted or not. */
  permissions?: RolePermission[];
  operations: SocialMutation[];
  /** It goes to the library of whoever uses the pack, not to the Space. */
  library?: Piece;
}
export interface PackPlan { spaceId: string; steps: PlanStep[] }
export type PlanTarget =
  /** Inside a Space. With `channelId`, a look goes to that Channel. */
  | { spaceId: string; groupId?: string | null; channelId?: string }
  /** A Space that does not exist yet. What is set here wins over the pieces. */
  | { create: { name: string; visibility: SocialSpace["visibility"]; presentation?: SpacePatch["presentation"] } };
export interface PlanOptions {
  newId: () => string;
  at: string;
  /** Steps that the person has left out. */
  skip?: readonly string[];
  /** Without it, roles arrive as a badge: with no power over the team's things. */
  teamPermissions?: boolean;
  /** What the server of this account does not keep yet. */
  without?: { roleLook?: boolean; rating?: boolean };
}
/** Identifiers to draw a plan. They have the right shape and are never sent. */
export function previewIds() {
  let next = 0;
  return () => `00000000-0000-4000-8000-${(++next).toString(16).padStart(12, "0")}`;
}

const fold = (name: string) => name.trim().toLocaleLowerCase("es");
/** The name, or the next one that is free. */
export function freeName(name: string, taken: readonly string[], max: number): string {
  const used = new Set(taken.map(fold));
  if (!used.has(fold(name))) return name;
  for (let number = 2; ; number++) {
    const next = `${name.trim().slice(0, max - 5)} ${number}`;
    if (!used.has(fold(next))) return next;
  }
}
// Phones do not have `Intl.ListFormat`.
const words = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`);

/** Everything the pieces would do, as operations that already exist, checked one after another over a copy of the state. */
export function planPieces(state: SocialState, pieces: readonly Piece[], target: PlanTarget, options: PlanOptions): Result<PackPlan, Failure> {
  const { newId, at, skip = [], without = {} } = options;
  const plain = plainPieces(pieces), steps: PlanStep[] = [];
  const isNew = "create" in target, spaceId = isNew ? newId() : target.spaceId;
  let now = state;
  /** The Channel that every Space is born with. The first one of the pack takes its place. */
  let general = isNew ? newId() : null;
  const space = () => now.spaces.find((item) => item.id === spaceId)!;
  // Texts go to the library, with no Space. Any other can be gone by the time its plan is drawn again.
  if (!isNew && spaceId && !space()) return err(new ValidationFailure("Este Entorno ya no está disponible."));

  if (isNew) {
    const details = plain.find((piece) => piece.kind === "details")?.content;
    const { name, visibility, presentation } = target.create;
    const operations: SocialMutation[] = [
      {
        type: "create_space", generalChannelId: general!,
        space: { id: spaceId, name: name.trim(), visibility, description: details?.description ?? "Un sitio nuevo, todavía por contar.", category: details?.category ?? "Otros", art: details?.art ?? "world", rules: details?.rules ?? [] },
      },
      ...(presentation ? [{ type: "space_update", spaceId, patch: { presentation } } as const] : []),
    ];
    for (const operation of operations) {
      const result = applyMutation(now, operation);
      if (!result.ok) return err(result.error);
      now = result.value;
    }
    steps.push({ id: "create", kind: "create", label: `Entorno «${name.trim()}»`, operations });
  }

  type Draft = Omit<PlanStep, "id" | "kind" | "operations" | "skipped">;
  function add(id: string, kind: PieceKind, draft: Draft, build: () => SocialMutation[]) {
    const step: PlanStep = { ...draft, id, kind, operations: [] };
    steps.push(step);
    if (skip.includes(id)) return void (step.skipped = true);
    if (step.problem) return;
    let next = now;
    const operations = build();
    for (const operation of operations) {
      const result = applyMutation(next, operation);
      if (!result.ok) return void (step.problem = result.error.message);
      next = result.value;
    }
    now = next;
    step.operations = operations;
  }
  const update = (patch: SpacePatch): SocialMutation => ({ type: "space_update", spaceId, patch });

  function addDetails(id: string, { rules, tags, levels }: PieceContents["details"]) {
    const current = space(), look = spacePresentation(current);
    const freshRules = rules.filter((rule) => !current.rules.some((other) => fold(other) === fold(rule)));
    const freshTags = tags.filter((tag) => !look.tags?.some((other) => fold(other) === fold(tag))).slice(0, spaceLimits.tags - (look.tags?.length ?? 0));
    if (freshRules.length || freshTags.length)
      add(id, "details", {
        label: freshRules.length ? (freshRules.length === 1 ? "1 norma" : `${freshRules.length} normas`) : "Etiquetas",
        detail: [current.rules.length > 0 && freshRules.length > 0 && "Después de las que ya hay", freshTags.length > 0 && freshTags.map((tag) => `#${tag}`).join(" ")].filter(Boolean).join(" · ") || undefined,
      }, () => [update({ ...(freshRules.length ? { rules: [...current.rules, ...freshRules] } : {}), ...(freshTags.length ? { presentation: { tags: [...(look.tags ?? []), ...freshTags] } } : {}) })]);
    if (levels.length)
      add(`${id}:levels`, "details", { label: "Nombres de los niveles", detail: `De ${levels[0]} a ${levels[levels.length - 1]}`, replaces: look.levels?.names.length ? "los nombres de ahora" : undefined },
        () => [update({ presentation: { levels: { enabled: look.levels?.enabled ?? true, names: levels } } })]);
  }
  function addTheme(id: string, name: string, theme: ThemeSpec) {
    const channelId = isNew ? undefined : target.channelId, channel = channelId ? now.channels.find((item) => item.id === channelId) : undefined;
    if (channelId) return add(id, "theme", { label: `Aspecto para «${channel?.name}»`, detail: name, replaces: channel?.theme ? "el aspecto de este Canal" : undefined }, () => [{ type: "channel_update", channelId, patch: { theme } }]);
    add(id, "theme", { label: "Aspecto", detail: name, replaces: space().presentation?.theme && !isNew ? "los colores y el fondo de ahora" : undefined }, () => [update({ presentation: { theme } })]);
  }
  function addHome(id: string, { sections, cover, tagline, welcome }: PieceContents["home"]) {
    const look = space().presentation, own = isNew ? target.create.presentation : undefined;
    add(id, "home", {
      label: "Portada", detail: sections.length === 1 ? "1 sección en Inicio" : `${sections.length} secciones en Inicio`,
      replaces: !isNew && (look?.home || look?.cover || look?.tagline) ? "la imagen, el lema y las secciones de ahora" : undefined,
    }, () => [update({ presentation: {
      home: sections.map((section) => ({ ...section, id: newId() })),
      ...(cover && own?.cover === undefined ? { cover } : {}), ...(tagline && own?.tagline === undefined ? { tagline } : {}), ...(welcome ? { welcome } : {}),
    } })]);
  }
  function addRole(id: string, { icon, shape, permissions: _own, publishGlobal: _global, ...role }: PieceRole, team: RolePermission[]) {
    const roles = spacePresentation(space()).roles, limit = memberRank(space(), state.ownerId) - 1;
    const granted = options.teamPermissions ? team.filter((permission) => hasSpacePermission(now, space(), permission)) : [];
    add(id, "roles", {
      label: `Rol «${role.name}»`,
      permissions: team.length ? team : undefined,
      warning: granted.length ? `Quien lo reciba podrá ${words(granted.map((permission) => permissionNames[permission]))}.` : undefined,
      problem: roles.some((other) => fold(other.name) === fold(role.name)) ? "Ya hay un rol con este nombre. Se queda como está." : undefined,
    }, () => [{
      type: "role_save", spaceId,
      role: { ...role, id: newId(), rank: Math.max(0, Math.min(role.rank ?? 10, limit)), permissions: granted, ...(without.roleLook ? {} : { ...(icon ? { icon } : {}), ...(shape ? { shape } : {}) }) },
    }]);
  }
  function addMask(id: string, name: string, { description, sections, look }: PieceContents["mask"]) {
    const own = sections.map((section) => ({ ...section, id: newId() }));
    if (look) {
      return add(id, "mask", { label: `Máscara «${name}»`, detail: "Un personaje tuyo en este Entorno", problem: look.rating && without.rating ? "Lleva una marca de contenido que aún no se puede guardar." : undefined }, () => [{
        type: "mask_save", mask: { ...look, id: newId(), ownerId: state.ownerId, spaceId, name: name.slice(0, 40), sections: own, updatedAt: at },
      }]);
    }
    const sheets = spacePresentation(space()).maskTemplates ?? [], title = freeName(name, sheets.map((sheet) => sheet.name), 60);
    add(id, "mask", { label: `Ficha «${title}»`, detail: "Para crear Máscaras en este Entorno", problem: sheets.length >= packLimits.sheets ? `Un Entorno admite hasta ${packLimits.sheets} fichas.` : undefined },
      () => [update({ presentation: { maskTemplates: [...sheets, { id: newId(), name: title, description, sections: own }] } })]);
  }
  function addChannel(id: string, group: string, { name, description, roles, access, rating, ...settings }: PieceChannel) {
    const known = spacePresentation(space()).roles, others = now.channels.filter((channel) => channel.spaceId === spaceId && channel.id !== general);
    const title = freeName(name, others.filter((channel) => !channel.archivedAt).map((channel) => channel.name), 60);
    const roleAccess = (roles ?? []).flatMap((limit) => {
      const role = known.find((item) => fold(item.name) === fold(limit.role));
      return role ? [{ roleId: role.id, read: limit.read, write: limit.write }] : [];
    });
    // Without its roles the Channel would be open to everybody, which is not what was copied.
    const closes = !!roles?.length && !roleAccess.length && access !== "invite";
    const inGroup = group ? now.channelGroups?.find((item) => item.spaceId === spaceId && fold(item.name) === fold(group)) : undefined;
    add(id, "channel", {
      label: `Canal «${title}»`,
      detail: [group, title !== name && "Con otro nombre, porque ya hay uno igual"].filter(Boolean).join(" · ") || undefined,
      warning: closes ? "Nace con candado: aquí no existen los roles que podían escribir en él." : roles?.length && roleAccess.length < roles.length ? "Alguno de sus roles no existe aquí." : undefined,
      problem: rating && without.rating ? "Lleva una marca de contenido que aún no se puede guardar." : undefined,
    }, () => {
      const channelId = general ?? newId(), groupId = inGroup?.id ?? (group ? newId() : (!isNew && target.groupId) || null);
      const patch = { ...settings, ...(rating ? { rating } : {}), ...(roleAccess.length ? { roleAccess } : {}), ...(closes || access === "invite" ? { access: "invite" as const } : {}), groupId, position: others.length };
      const position = now.channelGroups?.filter((item) => item.spaceId === spaceId).length ?? 0;
      return [
        ...(group && !inGroup ? [{ type: "channel_group_save", group: { id: groupId!, spaceId, name: group, position } } as const] : []),
        ...(general ? [] : [{ type: "create_channel", channel: { id: channelId, spaceId, name: title, description } } as const]),
        { type: "channel_update", channelId, patch: general ? { name: title, description, ...patch } : patch },
      ];
    });
    if (steps[steps.length - 1].operations.length) general = null;
  }

  const authorName = identityFor(state, spaceId).slice(0, 40);
  const titles = () => (now.wikiPages ?? []).filter((page) => page.spaceId === spaceId).map((page) => page.title);
  const pageOperation = ({ title, body, rating, ...page }: PieceWikiPage, categoryId: string | null, taken: string[]): SocialMutation => {
    const name = freeName(title, taken, wikiLimits.title);
    taken.push(name);
    const status = !body.trim() ? "draft" : canReviewWiki(now, spaceId) ? "approved" : "submitted";
    return { type: "wiki_page_save", page: { ...page, ...(rating ? { rating } : {}), id: newId(), spaceId, categoryId, title: name, body, authorId: state.ownerId, authorName, status, createdAt: at, updatedAt: at } };
  };
  const ratedPage = (pages: PieceWikiPage[]) => (without.rating && pages.some((page) => page.rating) ? "Lleva una marca de contenido que aún no se puede guardar." : undefined);
  const inside = (category: PieceWikiCategory): PieceWikiPage[] => [...category.pages, ...category.children.flatMap(inside)];
  function addCategory(id: string, category: PieceWikiCategory) {
    const pages = inside(category), organises = canManageWikiCategories(now, spaceId);
    add(id, "wiki", {
      label: `Wiki · ${category.name}`,
      detail: pages.length ? words(pages.slice(0, 3).map((page) => page.title).concat(pages.length > 3 ? [`${pages.length - 3} más`] : [])) : "Una categoría para llenar",
      warning: organises ? (canReviewWiki(now, spaceId) ? undefined : "Las páginas esperarán revisión.") : "Las páginas llegan sin categoría y esperarán revisión.",
      problem: ratedPage(pages),
    }, () => {
      const taken = titles(), known = (now.wikiCategories ?? []).filter((item) => item.spaceId === spaceId);
      const operations: SocialMutation[] = [];
      const branch = (item: PieceWikiCategory, parentId: string | null) => {
        const existing = known.find((other) => other.parentId === parentId && fold(other.name) === fold(item.name)), categoryId = organises ? (existing?.id ?? newId()) : null;
        if (categoryId && !existing) {
          const { pages: _pages, children: _children, ...own } = item;
          const saved = { ...own, id: categoryId, spaceId, parentId, position: known.filter((other) => other.parentId === parentId).length };
          known.push(saved);
          operations.push({ type: "wiki_category_save", category: saved });
        }
        for (const page of item.pages) operations.push(pageOperation(page, categoryId, taken));
        for (const child of item.children) branch(child, categoryId);
      };
      branch(category, null);
      return operations;
    });
  }

  const keyed = plain.map((piece, index) => ({ piece, id: String(index) }));
  const each = <K extends PieceKind>(kind: K, run: (piece: Extract<Piece, { kind: K }>, id: string) => void) => {
    for (const { piece, id } of keyed) if (piece.kind === kind) run(piece as Extract<Piece, { kind: K }>, id);
  };
  // Roles go before the Channels that name them.
  each("details", ({ content }, id) => addDetails(id, content));
  each("theme", ({ name, content }, id) => addTheme(id, name, content.theme));
  each("home", ({ content }, id) => addHome(id, content));
  each("roles", ({ content }, id) => content.roles.forEach((role, index) => addRole(`${id}:${index}`, role, teamPermissions(role))));
  each("channel", ({ content }, id) => addChannel(id, "", content));
  each("channels", ({ content }, id) => content.groups.forEach((group, at) => group.channels.forEach((channel, index) => addChannel(`${id}:${at}:${index}`, group.name, channel))));
  each("mask", ({ name, content }, id) => addMask(id, name, content));
  each("wiki", ({ content }, id) => {
    content.categories.forEach((category, index) => addCategory(`${id}:c${index}`, category));
    content.pages.forEach((page, index) => add(`${id}:p${index}`, "wiki", { label: `Página «${page.title}»`, detail: page.summary || undefined, warning: canReviewWiki(now, spaceId) ? undefined : "Esperará revisión.", problem: ratedPage([page]) }, () => [pageOperation(page, null, titles())]));
  });
  for (const { piece, id } of keyed)
    if (piece.kind === "blocks" || piece.kind === "entry")
      steps.push({ id, kind: piece.kind, label: piece.kind === "entry" ? `Plantilla «${piece.name}»` : `Bloques «${piece.name}»`, detail: "Va a tu Biblioteca", skipped: skip.includes(id) || undefined, operations: [], library: piece });
  return ok({ spaceId, steps });
}
export const planOperations = (plan: PackPlan) => plan.steps.flatMap((step) => step.operations);
/** Steps that change what is already there. They start switched off when a pack brings more things. */
export const replacingSteps = (plan: PackPlan) => plan.steps.filter((step) => step.replaces).map((step) => step.id);
