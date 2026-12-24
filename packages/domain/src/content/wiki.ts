import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { ENTRY_BODY_LIMIT } from "../entities/entry";
import type { ContentMutation, WikiCategory, WikiPage } from "../social/features";
import type { SocialState } from "../social/model";
import { activeModeration, hasSpacePermission } from "../social/roles";
import { isPictureRef } from "../social/theme-spec";
import { opensWiki } from "../safety/access";
import { participationError, validDate } from "./access";

type Of<K extends ContentMutation["type"]> = Extract<ContentMutation, { type: K }>;
const fail = (message: string) => err(new ValidationFailure(message));
export const wikiLimits = {
  title: 120, summary: 300, body: ENTRY_BODY_LIMIT, infobox: 24, label: 40, value: 200, tags: 12, tag: 40, note: 500,
  categoryName: 60, categoryDescription: 300, categories: 100, depth: 3,
} as const;

const spaceOf = (state: SocialState, spaceId: string) => state.spaces.find((space) => space.id === spaceId);
export function canReadWiki(state: SocialState, spaceId: string) {
  const space = spaceOf(state, spaceId);
  return !!space && opensWiki(state, spaceId) && (space.visibility === "public" || state.memberships.includes(spaceId)) &&
    !activeModeration(state, spaceId, state.ownerId).some((action) => action.kind === "ban");
}
export function canReviewWiki(state: SocialState, spaceId: string) {
  const space = spaceOf(state, spaceId);
  return !!space && state.memberships.includes(spaceId) && hasSpacePermission(state, space, "review_entries");
}
export function canManageWikiCategories(state: SocialState, spaceId: string) {
  const space = spaceOf(state, spaceId);
  return !!space && state.memberships.includes(spaceId) && hasSpacePermission(state, space, "manage_space");
}
export const canReadWikiPage = (state: SocialState, page: WikiPage) =>
  canReadWiki(state, page.spaceId) && opensWiki(state, page.spaceId, page) && !state.blocked.includes(page.authorId) &&
  (page.status === "approved" || page.authorId === state.ownerId || (page.status !== "draft" && canReviewWiki(state, page.spaceId)));
export const canEditWikiPage = (state: SocialState, page: WikiPage) =>
  canReadWikiPage(state, page) && !participationError(state, page.spaceId, "editar") &&
  (page.authorId === state.ownerId || canReviewWiki(state, page.spaceId));
export function canRemoveWikiPage(state: SocialState, page: WikiPage) {
  const space = spaceOf(state, page.spaceId);
  if (!space || !canReadWikiPage(state, page)) return false;
  return (page.authorId === state.ownerId && page.status !== "approved") || hasSpacePermission(state, space, "delete_entries");
}

/** From the top category down to this one. */
export function wikiCategoryPath(categories: readonly WikiCategory[], categoryId: string | null | undefined): WikiCategory[] {
  const path: WikiCategory[] = [];
  let next = categories.find((category) => category.id === categoryId);
  while (next && !path.includes(next)) {
    path.unshift(next);
    const parentId: string | null = next.parentId;
    next = categories.find((category) => category.id === parentId);
  }
  return path;
}
/** The category and everything nested inside it. */
export function wikiBranch(categories: readonly WikiCategory[], categoryId: string): Set<string> {
  const branch = new Set([categoryId]);
  for (const id of branch) for (const category of categories) if (category.parentId === id) branch.add(category.id);
  return branch;
}
const branchDepth = (categories: readonly WikiCategory[], categoryId: string): number =>
  1 + Math.max(0, ...categories.filter((category) => category.parentId === categoryId).map((category) => branchDepth(categories, category.id)));

export function saveWikiCategory(state: SocialState, { category }: Of<"wiki_category_save">): Result<SocialState, Failure> {
  if (!canManageWikiCategories(state, category.spaceId)) return fail("Necesitas permiso para organizar la wiki.");
  const all = state.wikiCategories ?? [], existing = all.find((item) => item.id === category.id);
  const siblings = all.filter((item) => item.spaceId === category.spaceId);
  if (existing && existing.spaceId !== category.spaceId) return fail("Esta categoría pertenece a otro Entorno.");
  if (!existing && siblings.length >= wikiLimits.categories) return fail("La wiki admite hasta 100 categorías.");
  if (!category.id || category.id.length > 128 || !category.name.trim() || category.name.length > wikiLimits.categoryName ||
      category.description.length > wikiLimits.categoryDescription || category.icon.length > 40 || !Number.isSafeInteger(category.position) ||
      (category.cover !== null && !isPictureRef(category.cover)))
    return fail("Revisa el nombre y la descripción de la categoría.");
  if (category.parentId) {
    if (!siblings.some((item) => item.id === category.parentId)) return fail("La categoría superior ya no existe.");
    const own = existing ? wikiBranch(siblings, category.id) : new Set([category.id]);
    if (own.has(category.parentId)) return fail("Una categoría no puede estar dentro de sí misma.");
    if (wikiCategoryPath(siblings, category.parentId).length + (existing ? branchDepth(siblings, category.id) : 1) > wikiLimits.depth)
      return fail("Las categorías admiten hasta tres niveles.");
  }
  const saved = { ...category, name: category.name.trim(), description: category.description.trim() };
  return ok({
    ...state,
    wikiCategories: existing ? all.map((item) => (item.id === category.id ? saved : item)) : [...all, saved],
  });
}
/** Its pages and subcategories stay, without a parent. */
export function removeWikiCategory(state: SocialState, { categoryId }: Of<"wiki_category_remove">): Result<SocialState, Failure> {
  const category = state.wikiCategories?.find((item) => item.id === categoryId);
  if (!category) return fail("Esta categoría ya no existe.");
  if (!canManageWikiCategories(state, category.spaceId)) return fail("Necesitas permiso para organizar la wiki.");
  return ok({
    ...state,
    wikiCategories: state.wikiCategories!
      .filter((item) => item.id !== categoryId)
      .map((item) => (item.parentId === categoryId ? { ...item, parentId: null } : item)),
    wikiPages: state.wikiPages?.map((page) => (page.categoryId === categoryId ? { ...page, categoryId: null } : page)),
  });
}

/** What is missing before the page can be saved, or null. A draft only needs a title. */
export function wikiPageError(page: Pick<WikiPage, "title" | "summary" | "body" | "infobox" | "tags" | "cover" | "status">): string | null {
  if (!page.title.trim() || page.title.length > wikiLimits.title) return "Ponle un título de hasta 120 caracteres.";
  if (page.summary.length > wikiLimits.summary) return "El resumen admite hasta 300 caracteres.";
  if (page.body.length > wikiLimits.body) return "La página admite hasta 12.000 caracteres, incluido el formato.";
  if (page.status !== "draft" && !page.body.trim()) return "Escribe el contenido antes de enviarla.";
  if (page.infobox.length > wikiLimits.infobox || page.infobox.some((row) => !row.label.trim() || row.label.length > wikiLimits.label || row.value.length > wikiLimits.value))
    return "Revisa la ficha: cada dato necesita un nombre corto.";
  if (page.tags.length > wikiLimits.tags || page.tags.some((tag) => !tag.trim() || tag.length > wikiLimits.tag)) return "Usa hasta 12 etiquetas cortas.";
  if (page.cover !== null && !isPictureRef(page.cover)) return "La portada no es válida.";
  return null;
}
/**
 * Draft → submitted → approved or rejected. Whoever reviews can publish directly.
 * An approved page that its author changes goes back to the queue.
 */
export function saveWikiPage(state: SocialState, { page }: Of<"wiki_page_save">): Result<SocialState, Failure> {
  const blocked = participationError(state, page.spaceId, "escribir en la wiki");
  if (blocked) return fail(blocked);
  const existing = state.wikiPages?.find((item) => item.id === page.id);
  const reviewer = canReviewWiki(state, page.spaceId);
  if (existing ? existing.spaceId !== page.spaceId || !canEditWikiPage(state, existing) : page.authorId !== state.ownerId)
    return fail("No tienes permiso para editar esta página.");
  if (page.status === "rejected" || (page.status === "approved" && !reviewer)) return fail("Envía la página a revisión para publicarla.");
  // Otherwise the page would leave the sight of whoever reviews it.
  if (existing && page.status === "draft" && existing.authorId !== state.ownerId) return fail("Solo su autor puede guardarla como borrador.");
  const problem = wikiPageError(page);
  if (problem) return fail(problem);
  if (!validDate(page.createdAt) || !validDate(page.updatedAt) || !page.authorName.trim() || page.authorName.length > 40) return fail("Revisa los datos de la página.");
  if (page.categoryId && !state.wikiCategories?.some((item) => item.id === page.categoryId && item.spaceId === page.spaceId))
    return fail("La categoría elegida ya no existe.");
  const { reviewNote: _note, ...content } = page;
  const saved: WikiPage = {
    ...content,
    title: page.title.trim(),
    summary: page.summary.trim(),
    authorId: existing?.authorId ?? page.authorId,
    authorName: existing?.authorName ?? page.authorName.trim(),
    createdAt: existing?.createdAt ?? page.createdAt,
    // The reason of a rejection stays in sight while the author works on it.
    ...(page.status === "draft" && existing?.reviewNote ? { reviewNote: existing.reviewNote } : {}),
  };
  const pages = state.wikiPages ?? [];
  return ok({ ...state, wikiPages: existing ? pages.map((item) => (item.id === page.id ? saved : item)) : [...pages, saved] });
}
export function reviewWikiPage(state: SocialState, { pageId, approve, note, at }: Of<"wiki_page_review">): Result<SocialState, Failure> {
  const page = state.wikiPages?.find((item) => item.id === pageId);
  if (!page || !canReviewWiki(state, page.spaceId)) return fail("Necesitas permiso para revisar la wiki.");
  if (page.status !== "submitted") return fail("Esta página ya no espera revisión.");
  const text = note.trim();
  if (text.length > wikiLimits.note || (!approve && !text)) return fail("Explica en hasta 500 caracteres qué hay que cambiar.");
  const { reviewNote: _note, ...rest } = page;
  const reviewed: WikiPage = { ...rest, status: approve ? "approved" : "rejected", updatedAt: at, ...(text ? { reviewNote: text } : {}) };
  return ok({ ...state, wikiPages: state.wikiPages!.map((item) => (item.id === pageId ? reviewed : item)) });
}
export function removeWikiPage(state: SocialState, { pageId }: Of<"wiki_page_remove">): Result<SocialState, Failure> {
  const page = state.wikiPages?.find((item) => item.id === pageId);
  if (!page) return fail("Esta página ya no existe.");
  if (!canRemoveWikiPage(state, page)) return fail("No tienes permiso para eliminar esta página.");
  return ok({
    ...state,
    wikiPages: state.wikiPages!.filter((item) => item.id !== pageId),
    comments: state.comments?.filter((comment) => comment.target !== "wiki" || comment.targetId !== pageId),
  });
}

/** Pages that share a category, tags or author with this one. */
export function relatedWikiPages(pages: readonly WikiPage[], page: WikiPage, limit = 6): WikiPage[] {
  const tags = new Set(page.tags.map((tag) => tag.toLocaleLowerCase("es")));
  return pages
    .filter((other) => other.id !== page.id && other.spaceId === page.spaceId && other.status === "approved")
    .map((other) => ({
      other,
      score: other.tags.filter((tag) => tags.has(tag.toLocaleLowerCase("es"))).length * 3 +
        (page.categoryId && other.categoryId === page.categoryId ? 2 : 0) + (other.authorId === page.authorId ? 0.5 : 0) +
        (page.body.includes(other.title) || other.body.includes(page.title) ? 2 : 0),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.other.title.localeCompare(b.other.title, "es"))
    .slice(0, limit)
    .map((item) => item.other);
}
