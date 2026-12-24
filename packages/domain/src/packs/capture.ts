import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { compareChannels, spaceChannelGroups } from "../channels/access";
import { canReadWikiPage, canReviewWiki } from "../content/wiki";
import type { MaskSection, WikiPage } from "../social/features";
import type { SocialChannel, SocialSpace, SocialState, SpaceRole } from "../social/model";
import { canReadEntry } from "../social/publishing";
import { hasSpacePermission } from "../social/roles";
import { spaceHome, spacePresentation } from "../spaces/home";
import { packLimits } from "./check";
import type { CopiedPiece, Piece, PieceChannel, PieceRole, PieceWikiCategory, PieceWikiPage, PlainPiece, SavedPiece } from "./types";

/** What somebody points at to copy it or to keep it. */
export type PieceSource =
  | { kind: "blocks"; name: string; body: string; spaceId?: string | null }
  | { kind: "entry"; entryId: string }
  /** `sheet` leaves out what makes it that character and keeps the questions. */
  | { kind: "mask"; maskId: string; as: "character" | "sheet" }
  | { kind: "sheet"; spaceId: string; templateId: string }
  | { kind: "channel"; channelId: string }
  | { kind: "channels"; spaceId: string; groupId?: string }
  | { kind: "roles"; spaceId: string; roleId?: string }
  | { kind: "theme"; spaceId: string; channelId?: string }
  | { kind: "home" | "details" | "space"; spaceId: string }
  | { kind: "wiki"; spaceId: string; categoryId?: string; pageId?: string }
  | { kind: "piece"; piece: Piece };

const no = (message: string) => err(new ValidationFailure(message));
const defined = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;

export const blankSection = ({ id, kind, title, fields, stats }: MaskSection): MaskSection => ({
  id, kind, title,
  ...(kind === "text" ? { text: "" } : kind === "fields" ? { fields: (fields ?? []).map(({ label }) => ({ label, value: "" })) }
    : kind === "stats" ? { stats: (stats ?? []).map(({ label, max }) => ({ label, value: Math.round(max / 2), max })) }
    : kind === "tags" ? { tags: [] } : { images: [] }),
});
function channelPiece({ name, description, kind, icon, cover, topic, rules, theme, slowMode, features, rating, access, accent, customColor, roleAccess }: SocialChannel, space: SocialSpace): PieceChannel {
  const roles = spacePresentation(space).roles;
  // A role that is gone still limits who writes, so it travels as one that nobody has.
  const limits = roleAccess?.map(({ roleId, read, write }) => ({ role: roles.find((role) => role.id === roleId)?.name ?? "Rol retirado", read, write }));
  return defined({ name, description, kind, icon, cover, topic, rules, theme, slowMode, features, rating, access, accent, customColor, roles: limits?.length ? limits : undefined });
}
const rolePiece = ({ id: _id, memberIds: _members, ...role }: SpaceRole): PieceRole => role;
const pagePiece = ({ title, summary, body, infobox, tags, cover, rating }: WikiPage): PieceWikiPage => defined({ title, summary, body, infobox, tags, cover, rating });

function channelsPiece(state: SocialState, space: SocialSpace, groupId?: string): PlainPiece | null {
  const channels = state.channels.filter((channel) => channel.spaceId === space.id && !channel.archivedAt).sort(compareChannels);
  const known = spaceChannelGroups(state, space.id);
  const inside = (id: string | null) => channels.filter((channel) => (known.some((group) => group.id === channel.groupId) ? channel.groupId : null) === id).map((channel) => channelPiece(channel, space));
  const groups = [...(groupId ? [] : [{ name: "", channels: inside(null) }]), ...known.filter((group) => !groupId || group.id === groupId).map((group) => ({ name: group.name, channels: inside(group.id) }))].filter((group) => group.channels.length);
  if (!groups.length) return null;
  return { kind: "channels", name: groupId ? groups[0].name : `Canales de ${space.name}`, content: { groups } };
}
function wikiPiece(state: SocialState, space: SocialSpace, name: string, from: string | null): PlainPiece | null {
  const categories = (state.wikiCategories ?? []).filter((item) => item.spaceId === space.id).sort((a, b) => a.position - b.position);
  const pages = (state.wikiPages ?? []).filter((page) => page.spaceId === space.id && page.status === "approved" && canReadWikiPage(state, page));
  const branch = (item: (typeof categories)[number]): PieceWikiCategory => ({
    name: item.name, description: item.description, icon: item.icon, cover: item.cover,
    pages: pages.filter((page) => page.categoryId === item.id).map(pagePiece),
    children: categories.filter((child) => child.parentId === item.id).map(branch),
  });
  const content = {
    categories: categories.filter((item) => (from ? item.id === from : !item.parentId)).map(branch),
    pages: from ? [] : pages.filter((page) => !categories.some((item) => item.id === page.categoryId)).map(pagePiece),
  };
  return content.categories.length + content.pages.length ? { kind: "wiki", name, content } : null;
}
const themeOf = (space: SocialSpace) => space.presentation?.theme ?? (space.presentation?.customColor ? { accent: space.presentation.customColor } : null);
const homePiece = (space: SocialSpace): PlainPiece => ({
  kind: "home",
  name: `Portada de ${space.name}`,
  content: {
    sections: spaceHome(space).map(({ entryIds: _entries, ...section }) => section),
    cover: spacePresentation(space).cover ?? null, tagline: spacePresentation(space).tagline ?? "", welcome: spacePresentation(space).welcome,
  },
});
function detailsPiece(space: SocialSpace): PlainPiece {
  const { tags, levels } = spacePresentation(space);
  return { kind: "details", name: `Normas de ${space.name}`, content: { description: space.description, category: space.category, art: space.art, rules: space.rules, tags: tags ?? [], levels: levels?.enabled === false ? [] : (levels?.names ?? []) } };
}
/** Everything a Space is, except its people, its messages and its Entries. */
function spacePieces(state: SocialState, space: SocialSpace): PlainPiece[] {
  const { roles, maskTemplates } = spacePresentation(space), theme = themeOf(space);
  return [
    detailsPiece(space),
    theme && ({ kind: "theme", name: `Aspecto de ${space.name}`, content: { theme } } as const),
    homePiece(space),
    roles.length > 0 && ({ kind: "roles", name: `Roles de ${space.name}`, content: { roles: roles.map(rolePiece) } } as const),
    ...(maskTemplates ?? []).map(({ name, description, sections }) => ({ kind: "mask", name, content: { description, sections } }) as const),
    channelsPiece(state, space),
    wikiPiece(state, space, `Wiki de ${space.name}`, null),
  ].filter((piece) => !!piece);
}

/** Copies what somebody may take: what is theirs, and what they run in a Space. It never carries people or their identifiers. */
export function pieceFrom(state: SocialState, source: PieceSource): Result<Piece, Failure> {
  if (source.kind === "piece") return ok(source.piece);
  if (source.kind === "blocks") return ok({ kind: "blocks", name: source.name, content: { body: source.body } });
  if (source.kind === "entry") {
    const entry = state.entries.find((item) => item.id === source.entryId);
    if (!entry || !canReadEntry(state, entry)) return no("Esta Entrada ya no está disponible.");
    if (entry.authorId !== state.ownerId && (entry.kind !== "template" || (entry.unlockPrice && !state.economy?.unlockedEntries.includes(entry.id))))
      return no("Solo se copian enteras tus Entradas y las que se publican como plantilla.");
    return ok({ kind: "entry", name: entry.title, content: { title: entry.title, body: entry.body } });
  }
  if (source.kind === "mask") {
    const mask = state.masks?.find((item) => item.id === source.maskId);
    if (!mask) return no("Esta Máscara ya no está disponible.");
    if (source.as === "sheet") return ok({ kind: "mask", name: `Ficha de ${mask.name}`, content: { description: "", sections: mask.sections.map(blankSection) } });
    if (mask.ownerId !== state.ownerId) return no("Un personaje solo lo copia quien lo lleva. La ficha en blanco sí puedes copiarla.");
    const { tagline, color, avatar, cover, rating } = mask;
    return ok({ kind: "mask", name: mask.name, content: { description: tagline, sections: mask.sections, look: defined({ tagline, color, avatar, cover, rating }) } });
  }
  const channel = "channelId" in source ? state.channels.find((item) => item.id === source.channelId) : undefined;
  const spaceId = source.kind === "channel" ? channel?.spaceId : source.spaceId;
  const space = state.spaces.find((item) => item.id === spaceId);
  if (!space || !state.memberships.includes(space.id)) return no("Entra en el Entorno para copiar algo de él.");
  const may = (permission: Parameters<typeof hasSpacePermission>[2]) => hasSpacePermission(state, space, permission);
  const found = (piece: Piece | null, missing: string): Result<Piece, Failure> => (piece ? ok(piece) : no(missing));
  switch (source.kind) {
    case "sheet": {
      const sheet = spacePresentation(space).maskTemplates?.find((item) => item.id === source.templateId);
      return found(sheet ? { kind: "mask", name: sheet.name, content: { description: sheet.description, sections: sheet.sections } } : null, "Esta ficha ya no está en el Entorno.");
    }
    case "theme": {
      const theme = channel ? channel.theme : themeOf(space);
      return found(theme ? { kind: "theme", name: `Aspecto de ${channel?.name ?? space.name}`, content: { theme } } : null, channel ? "Este Canal usa el aspecto de su Entorno." : "Este Entorno usa el aspecto de Nhur.");
    }
    case "channel":
      if (!may("manage_channels")) return no("Los Canales los copia quien los lleva.");
      return found(channel ? { kind: "channel", name: channel.name, content: channelPiece(channel, space) } : null, "Este Canal ya no existe.");
    case "channels":
      if (!may("manage_channels")) return no("Los Canales los copia quien los lleva.");
      return found(channelsPiece(state, space, source.groupId), "Aquí no hay Canales que copiar.");
    case "roles": {
      if (!may("manage_roles")) return no("Los roles los copia quien los lleva.");
      const roles = spacePresentation(space).roles.filter((role) => !source.roleId || role.id === source.roleId);
      return found(roles.length ? { kind: "roles", name: source.roleId ? roles[0].name : `Roles de ${space.name}`, content: { roles: roles.map(rolePiece) } } : null, "Aquí no hay roles que copiar.");
    }
    case "wiki": {
      const page = state.wikiPages?.find((item) => item.id === source.pageId);
      if (page?.authorId !== state.ownerId && !canReviewWiki(state, space.id)) return no("De la wiki puedes copiar tus páginas. El resto lo copia quien la lleva.");
      if (page) return ok({ kind: "wiki", name: page.title, content: { categories: [], pages: [pagePiece(page)] } });
      const category = state.wikiCategories?.find((item) => item.id === source.categoryId);
      return found(wikiPiece(state, space, category?.name ?? `Wiki de ${space.name}`, category?.id ?? null), "Aquí todavía no hay páginas publicadas.");
    }
    default: {
      if (!may("manage_space") || (source.kind === "space" && !(may("manage_channels") && may("manage_roles") && canReviewWiki(state, space.id)))) return no("Esto lo copia la administración del Entorno.");
      if (source.kind === "home") return ok(homePiece(space));
      if (source.kind === "details") return ok(detailsPiece(space));
      return ok({ kind: "space", name: space.name, content: { pieces: spacePieces(state, space) } });
    }
  }
}

/** Keeps a piece in the library. A whole Entry goes with the templates of always, which the editor already opens. */
export function keepPiece(state: SocialState, piece: Piece, { id, at }: { id: string; at: string }): SocialState {
  const title = piece.name.slice(0, 120);
  if (piece.kind === "entry") return { ...state, templates: [...(state.templates ?? []), { id, title, body: piece.content.body, art: null, updatedAt: at }] };
  const saved: SavedPiece = { id, title, piece, updatedAt: at };
  return { ...state, savedPieces: [...(state.savedPieces ?? []), saved] };
}
/** Puts it first in the short list of what was copied. Copying the same again only brings it up. */
export function rememberCopy(state: SocialState, copy: CopiedPiece): SocialState {
  const same = JSON.stringify(copy.piece);
  return { ...state, copies: [copy, ...(state.copies ?? []).filter((item) => JSON.stringify(item.piece) !== same)].slice(0, packLimits.copies) };
}
