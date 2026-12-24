import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { channelKinds, slowModeSteps } from "../channels/access";
import { roleShapes } from "../channels/role-look";
import { wikiLimits } from "../content/wiki";
import { ENTRY_DRAFT_BODY_LIMIT } from "../entities/entry";
import { identityLimits } from "../identity/limits";
import { isContentRating } from "../safety/rating";
import { MEDIA_LIMIT } from "../social/message-content";
import type { HomeSection, MaskSection } from "../social/features";
import { rolePermissions } from "../social/roles";
import { isPictureRef, isThemeSpec, type PictureRef } from "../social/theme-spec";
import { homeSectionNames } from "../spaces/home";
import { isSafeLink, spaceLimits } from "../spaces/validation";
import { ARCHIVE_FORMAT, type ArchiveFile, type ArchiveListName, type ArchiveLists, type ArchiveManifest, type ArchiveRole } from "./types";

const MB = 1024 * 1024;
/** A copy comes from outside the app, so everything has a ceiling. What Nhur writes stays under the same ones. */
export const archiveLimits = {
  packed: 1024 * MB,
  unpacked: 2048 * MB,
  files: 20_000,
  path: 160,
  /** One file of `datos/`. */
  json: 32 * MB,
  /** Text compresses well, but not this much. */
  ratio: 200,
  /** In one file of `datos/`, and in a whole list. */
  rows: 10_000,
  list: 100_000,
} as const;
/** Rows of each numbered file. */
export const ARCHIVE_PART = 500;
export const MANIFEST_PATH = "datos/manifiesto.json";
export const listFolders: Record<ArchiveListName, string> = {
  spaces: "entornos", groups: "grupos", channels: "canales", members: "miembros", entries: "entradas", comments: "comentarios",
  wikiCategories: "wiki-categorias", wikiPages: "wiki-paginas", masks: "mascaras", drafts: "borradores",
};
export const partPath = (folder: string, part: number) => `datos/${folder}/${String(part).padStart(4, "0")}.json`;

const no = (message: string) => err(new ValidationFailure(message));
export interface ArchiveIndexEntry { path: string; packed: number; size: number }

/** Relative, with plain names and inside the folders of the format. */
export const isArchivePath = (path: string) =>
  path.length <= archiveLimits.path && /^(?:LEEME\.txt|(?:datos|para-leer|archivos)\/[a-z0-9][a-z0-9._/-]*)$/.test(path) && !/\/\/|\.\.|\/\.|\/$/.test(path);
/** Checks what the file declares before opening anything of it. */
export function checkIndex(entries: readonly ArchiveIndexEntry[], packedSize: number): Result<true, Failure> {
  if (packedSize > archiveLimits.packed) return no("La copia pasa de 1 GB, que es lo máximo que Nhur puede abrir.");
  if (entries.length > archiveLimits.files) return no("La copia tiene demasiados ficheros dentro.");
  const seen = new Set<string>();
  let total = 0;
  for (const { path, packed, size } of entries) {
    if (!isArchivePath(path)) return no("La copia tiene ficheros en lugares que no le corresponden. No se ha abierto.");
    if (seen.has(path)) return no("La copia tiene ficheros repetidos. No se ha abierto.");
    seen.add(path);
    const most = path.startsWith("archivos/") ? MEDIA_LIMIT : archiveLimits.json;
    if (size > most || packed > size + 1024) return no("Uno de los ficheros de la copia es demasiado grande.");
    if (size > MB && size / Math.max(1, packed) > archiveLimits.ratio) return no("La copia ocupa muchísimo más de lo que dice. No se ha abierto.");
    total += size;
  }
  if (total > archiveLimits.unpacked) return no("Abierta, la copia pasa de 2 GB.");
  return seen.has(MANIFEST_PATH) ? ok(true) : no("Este archivo no es una copia de Nhur.");
}

// ── Reading fields one by one ───────────────────────────────────────────────
class Unreadable extends Error {}
type Raw = Record<string, unknown>;
const bad = (): never => {
  throw new Unreadable();
};
const record = (value: unknown): Raw => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Raw) : bad());
const text = (value: unknown, max: number, min = 0): string => (typeof value === "string" && value.length <= max && value.trim().length >= min ? value : bad());
const number = (value: unknown, min: number, max: number): number => (typeof value === "number" && value >= min && value <= max ? value : bad());
const whole = (value: unknown, max = 1_000_000): number => (Number.isSafeInteger(value) ? number(value, 0, max) : bad());
const flag = (value: unknown): boolean => (typeof value === "boolean" ? value : bad());
const oneOf = <V extends string | number>(value: unknown, options: readonly V[]): V => options.find((option) => option === value) ?? bad();
const list = <V>(value: unknown, max: number, read: (item: unknown) => V): V[] => (Array.isArray(value) && value.length <= max ? value.map(read) : bad());
const maybe = <V>(value: unknown, read: (value: unknown) => V): V | undefined => (value === undefined ? undefined : read(value));
const orNull = <V>(value: unknown, read: (value: unknown) => V): V | null => (value === null ? null : read(value));
const id = (value: unknown) => text(value, 160, 1);
const picture = (value: unknown): PictureRef => (isPictureRef(value) ? value : bad());
const pictureOrNull = (value: unknown) => orNull(value, picture);
const hex = (value: unknown): string => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : bad());
const theme = (value: unknown) => (isThemeSpec(value) ? value : bad());
const rating = (value: unknown) => (isContentRating(value) ? value : bad());
const date = (value: unknown): string => (Number.isFinite(Date.parse(text(value, 40))) ? (value as string) : bad());
const accents = ["cyan", "violet", "rose", "amber", "mint", "blue", "coral", "lime", "stone"] as const;
const arts = ["pixel", "world", "role"] as const;
const formats = ["blog", "question", "poll", "quiz", "gallery", "link"] as const;
const maskKinds = ["text", "fields", "stats", "tags", "gallery"] as const;
const layouts = ["carousel", "grid", "list", "banner"] as const;
const authored = (row: Raw) => ({ by: personKey(row.by), author: text(row.author, 60), at: maybe(row.at, date), editedAt: maybe(row.editedAt, date) });
const personKey = (value: unknown): string => (typeof value === "string" && /^(?:me|p\d{1,6})$/.test(value) ? value : bad());

function section(value: unknown): MaskSection {
  const row = record(value), max = identityLimits;
  return {
    id: id(row.id), kind: oneOf(row.kind, maskKinds), title: text(row.title, max.sectionTitle, 1), text: maybe(row.text, (v) => text(v, max.sectionText)),
    fields: maybe(row.fields, (v) => list(v, max.fields, (item) => ({ label: text(record(item).label, max.linkLabel, 1), value: text(record(item).value, max.fieldValue) }))),
    stats: maybe(row.stats, (v) => list(v, max.stats, (item) => {
      const top = number(record(item).max, 1, max.statMax);
      return { label: text(record(item).label, max.linkLabel, 1), max: top, value: number(record(item).value, 0, top) };
    })),
    tags: maybe(row.tags, (v) => list(v, max.tags, (tag) => text(tag, max.tag, 1))),
    images: maybe(row.images, (v) => list(v, max.images, picture)),
  };
}
function homeSection(value: unknown): HomeSection {
  const row = record(value);
  return {
    id: id(row.id), kind: oneOf(row.kind, Object.keys(homeSectionNames) as HomeSection["kind"][]),
    title: maybe(row.title, (v) => text(v, spaceLimits.sectionTitle)), text: maybe(row.text, (v) => text(v, spaceLimits.sectionText)),
    image: maybe(row.image, pictureOrNull), images: maybe(row.images, (v) => list(v, spaceLimits.images, picture)),
    links: maybe(row.links, (v) => list(v, spaceLimits.links, (item) => {
      const link = record(item), url = text(link.url, 2048, 1);
      return { label: text(link.label, spaceLimits.linkLabel, 1), url: isSafeLink(url) ? url : bad(), icon: maybe(link.icon, (v) => text(v, 40)) };
    })),
    layout: maybe(row.layout, (v) => oneOf(v, layouts)), hidden: maybe(row.hidden, flag),
  };
}
function role(value: unknown): ArchiveRole {
  const row = record(value);
  return {
    id: id(row.id), name: text(row.name, 40, 1), color: oneOf(row.color, accents), rank: maybe(row.rank, (v) => whole(v, 899)),
    permissions: maybe(row.permissions, (v) => list(v, rolePermissions.length, (item) => oneOf(item, rolePermissions))),
    customColor: maybe(row.customColor, hex), background: maybe(row.background, hex), glow: maybe(row.glow, flag),
    publishGlobal: maybe(row.publishGlobal, flag), shape: maybe(row.shape, (v) => oneOf(v, roleShapes)),
    icon: maybe(row.icon, (v) => (/^[a-z]{1,24}$/i.test(text(v, 24)) ? (v as string) : bad())),
  };
}

const readers: { [K in ArchiveListName]: (row: Raw) => ArchiveLists[K][number] } = {
  spaces: (row) => ({
    id: id(row.id), name: text(row.name, spaceLimits.name, 1), description: text(row.description, spaceLimits.description), category: text(row.category, spaceLimits.category),
    art: oneOf(row.art, arts), accent: oneOf(row.accent, accents), rules: list(row.rules, spaceLimits.rules, (v) => text(v, spaceLimits.rule)),
    visibility: oneOf(row.visibility, ["public", "private"] as const), whole: flag(row.whole),
    tagline: maybe(row.tagline, (v) => text(v, spaceLimits.tagline)), welcome: maybe(row.welcome, (v) => text(v, spaceLimits.welcome)),
    theme: maybe(row.theme, theme), customColor: maybe(row.customColor, hex), cover: maybe(row.cover, pictureOrNull), avatar: maybe(row.avatar, pictureOrNull),
    icon: maybe(row.icon, (v) => text(v, 12)), language: maybe(row.language, (v) => text(v, 12)),
    tags: maybe(row.tags, (v) => list(v, spaceLimits.tags, (tag) => text(tag, spaceLimits.tag, 1))),
    home: maybe(row.home, (v) => list(v, spaceLimits.sections, homeSection)),
    levels: maybe(row.levels, (v) => ({ enabled: flag(record(v).enabled), names: list(record(v).names, 20, (name) => text(name, spaceLimits.levelName)) })),
    maskTemplates: maybe(row.maskTemplates, (v) => list(v, 20, (item) => {
      const template = record(item);
      return { id: id(template.id), name: text(template.name, 60, 1), description: text(template.description, 300), sections: list(template.sections, identityLimits.sections, section) };
    })),
    rating: maybe(row.rating, rating), slowMode: maybe(row.slowMode, (v) => oneOf(v, [0, 5, 15, 30, 60])),
    requireReview: maybe(row.requireReview, flag), allowLinks: maybe(row.allowLinks, flag), roles: list(row.roles, 50, role),
  }),
  groups: (row) => ({ id: id(row.id), spaceId: id(row.spaceId), name: text(row.name, 40, 1), position: whole(row.position) }),
  channels: (row) => ({
    id: id(row.id), spaceId: id(row.spaceId), name: text(row.name, 60, 1), description: text(row.description, 240), kind: oneOf(row.kind, channelKinds),
    groupId: orNull(row.groupId, id), position: whole(row.position), access: oneOf(row.access, ["open", "invite"] as const),
    icon: maybe(row.icon, (v) => text(v, 24)), cover: maybe(row.cover, pictureOrNull), topic: maybe(row.topic, (v) => text(v, 240)), rules: maybe(row.rules, (v) => text(v, 2000)),
    theme: maybe(row.theme, theme), accent: maybe(row.accent, (v) => oneOf(v, accents)), customColor: maybe(row.customColor, hex),
    slowMode: maybe(row.slowMode, (v) => oneOf(v, slowModeSteps)), rating: maybe(row.rating, rating), archived: maybe(row.archived, flag),
    features: maybe(row.features, (v) => {
      const value = record(v);
      return { masks: oneOf(value.masks, ["off", "optional", "required"] as const), dice: flag(value.dice), media: flag(value.media), links: flag(value.links), reactions: flag(value.reactions) };
    }),
  }),
  members: (row) => ({
    id: personKey(row.id), name: text(row.name, 60), spaceId: id(row.spaceId), roles: list(row.roles, 50, (v) => text(v, 40)), reputation: number(row.reputation, 0, 1e9), joinedAt: maybe(row.joinedAt, date),
    titles: list(row.titles, 50, (item) => ({ text: text(record(item).text, 80), color: text(record(item).color, 20) })),
  }),
  entries: (row) => ({
    ...authored(row), id: id(row.id), spaceId: orNull(row.spaceId, id), channelId: orNull(row.channelId, id), title: text(row.title, 120), body: text(row.body, ENTRY_DRAFT_BODY_LIMIT),
    art: orNull(row.art, (v) => oneOf(v, arts)), format: maybe(row.format, (v) => oneOf(v, formats)), cover: maybe(row.cover, pictureOrNull), rating: maybe(row.rating, rating),
    category: maybe(row.category, (v) => text(v, 40)), tags: maybe(row.tags, (v) => list(v, 12, (tag) => text(tag, 40))),
    coverStyle: maybe(row.coverStyle, (v) => oneOf(v, ["plain", "frame", "glow"] as const)), audience: maybe(row.audience, (v) => oneOf(v, ["global", "space", "channel"] as const)),
    likes: maybe(row.likes, (v) => whole(v, 1e9)),
    votes: maybe(row.votes, (v) => Object.fromEntries(Object.entries(record(v)).slice(0, 200).map(([block, counts]) => [text(block, 160), list(counts, 10, (count) => whole(count, 1e9))]))),
  }),
  comments: (row) => ({
    ...authored(row), id: id(row.id), target: oneOf(row.target, ["entry", "wiki", "profile"] as const), targetId: id(row.targetId), parentId: orNull(row.parentId, id), body: text(row.body, 12_000),
    likes: maybe(row.likes, (v) => whole(v, 1e9)),
  }),
  wikiCategories: (row) => ({
    id: id(row.id), spaceId: id(row.spaceId), parentId: orNull(row.parentId, id), name: text(row.name, wikiLimits.categoryName, 1), description: text(row.description, wikiLimits.categoryDescription),
    icon: text(row.icon, 40), cover: pictureOrNull(row.cover), position: whole(row.position),
  }),
  wikiPages: (row) => ({
    ...authored(row), id: id(row.id), spaceId: id(row.spaceId), categoryId: orNull(row.categoryId, id), title: text(row.title, wikiLimits.title, 1), summary: text(row.summary, wikiLimits.summary),
    cover: pictureOrNull(row.cover), body: text(row.body, wikiLimits.body), tags: list(row.tags, wikiLimits.tags, (tag) => text(tag, wikiLimits.tag, 1)),
    infobox: list(row.infobox, wikiLimits.infobox, (item) => ({ label: text(record(item).label, wikiLimits.label, 1), value: text(record(item).value, wikiLimits.value) })),
    status: oneOf(row.status, ["draft", "submitted", "approved", "rejected"] as const), rating: maybe(row.rating, rating),
  }),
  masks: (row) => ({
    by: personKey(row.by), author: text(row.author, 60), at: maybe(row.at, date), id: id(row.id), spaceId: id(row.spaceId), name: text(row.name, identityLimits.name, 1),
    tagline: text(row.tagline, identityLimits.tagline), avatar: pictureOrNull(row.avatar), cover: pictureOrNull(row.cover), color: hex(row.color),
    sections: list(row.sections, identityLimits.sections, section), archived: maybe(row.archived, flag), rating: maybe(row.rating, rating),
  }),
  drafts: (row) => ({
    id: id(row.id), spaceId: orNull(row.spaceId, id), title: text(row.title, 120), body: text(row.body, ENTRY_DRAFT_BODY_LIMIT), art: orNull(row.art, (v) => oneOf(v, arts)),
    format: maybe(row.format, (v) => oneOf(v, formats)), cover: maybe(row.cover, pictureOrNull), rating: maybe(row.rating, rating), category: maybe(row.category, (v) => text(v, 40)),
    tags: maybe(row.tags, (v) => list(v, 12, (tag) => text(tag, 40))), at: maybe(row.at, date),
  }),
};
const attempt = <V>(read: () => V): V | null => {
  try {
    return read();
  } catch (reason) {
    if (reason instanceof Unreadable) return null;
    throw reason;
  }
};
/** Rows of one numbered file. The ones with a field of another type or too long are left out and counted. */
export function readRows<K extends ArchiveListName>(name: K, value: unknown): Result<{ rows: ArchiveLists[K]; rejected: number }, Failure> {
  if (!Array.isArray(value) || value.length > archiveLimits.rows) return no("Uno de los ficheros de la copia está dañado.");
  const rows: ArchiveLists[K][number][] = [];
  for (const item of value) {
    const row = attempt(() => readers[name](record(item)));
    if (row) rows.push(row);
  }
  return ok({ rows: rows as ArchiveLists[K], rejected: value.length - rows.length });
}

export function readManifest(value: unknown): Result<ArchiveManifest, Failure> {
  const format = typeof value === "object" && value !== null ? (value as Raw).format : undefined;
  if (typeof format !== "string" || !format.startsWith("nhur-archive/")) return no("Este archivo no es una copia de Nhur.");
  if (format !== ARCHIVE_FORMAT) return no("Esta copia es de otra versión de Nhur. Actualiza la aplicación para abrirla.");
  const manifest = attempt((): ArchiveManifest => {
    const row = record(value), options = record(row.options), counts = record(row.counts), madeBy = record(row.madeBy), files = Object.entries(record(row.files));
    const count = (key: string) => whole(counts[key], 1e9);
    if (files.length > archiveLimits.files) bad();
    return {
      format: ARCHIVE_FORMAT,
      createdAt: date(row.createdAt),
      target: oneOf(row.target, ["account", "space", "channel", "chat", "entry", "wiki", "mask"] as const),
      title: text(row.title, 200),
      madeBy: { id: text(madeBy.id, 160), name: text(madeBy.name, 60) },
      options: {
        scope: oneOf(options.scope, ["all", "mine"] as const), media: flag(options.media), names: oneOf(options.names, ["full", "initials"] as const), dates: flag(options.dates),
        reactions: flag(options.reactions), masks: flag(options.masks), drafts: flag(options.drafts), from: orNull(options.from, date), until: orNull(options.until, date),
      },
      counts: {
        spaces: count("spaces"), groups: count("groups"), channels: count("channels"), members: count("members"), entries: count("entries"), comments: count("comments"),
        wikiCategories: count("wikiCategories"), wikiPages: count("wikiPages"), masks: count("masks"), drafts: count("drafts"),
        conversations: count("conversations"), messages: count("messages"), files: count("files"),
      },
      files: Object.fromEntries(files.map(([key, item]): [string, ArchiveFile] => {
        const file = record(item), path = text(file.path, archiveLimits.path);
        if (!/^[a-f0-9-]{36}$/.test(key) || !isArchivePath(path) || !path.startsWith("archivos/")) bad();
        return [key, { path, mime: text(file.mime, 100), size: whole(file.size, MEDIA_LIMIT) }];
      })),
      leftOut: list(row.leftOut, 100, (line) => text(line, 500)),
    };
  });
  return manifest ? ok(manifest) : no("El índice de la copia está dañado.");
}

export const emptyLists = (): ArchiveLists => ({
  spaces: [], groups: [], channels: [], members: [], entries: [], comments: [], wikiCategories: [], wikiPages: [], masks: [], drafts: [],
});
