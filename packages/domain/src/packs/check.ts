import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { channelKinds, defaultChannelFeatures, slowModeSteps } from "../channels/access";
import { roleShapes } from "../channels/role-look";
import { wikiLimits, wikiPageError } from "../content/wiki";
import { ENTRY_DRAFT_BODY_LIMIT } from "../entities/entry";
import { identityLimits } from "../identity/limits";
import { isContentRating } from "../safety/rating";
import type { HomeSection, MaskSection } from "../social/features";
import type { Accent, Artwork, RolePermission } from "../social/model";
import { rolePermissions } from "../social/roles";
import { isPictureRef, isThemeSpec, type PictureRef, type ThemeSpec } from "../social/theme-spec";
import { homeSectionNames } from "../spaces/home";
import { isSafeLink, spaceLimits, spacePatchError } from "../spaces/validation";
import type { PackContent, Piece, PieceChannel, PieceContents, PieceKind, PieceRole, PieceWikiCategory, PieceWikiPage } from "./types";

export const packLimits = { title: 80, description: 500, author: 40, pieces: 60, groups: 30, channels: 100, roles: 50, pages: 200, sheets: 30, copies: 20, file: 600_000 } as const;

/** What may come in, decided by whoever reads it. */
export interface ReadOptions {
  /** Pictures that can be seen where it lands. The rest are left out. */
  picture: (ref: PictureRef) => boolean;
  /** Block document checked and without the pictures left out, or null when it is not one. The blocks package knows how. */
  body: (body: string) => string | null;
}
/** Private pictures only open on this device or in the place they were uploaded to. */
export const isSharedPicture = (ref: PictureRef) => /^(asset:|https:)/i.test(ref);

class Rejected extends Error {}
const reject = (message: string): never => {
  throw new Rejected(message);
};
type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Fields) : reject("Falta una parte.");
// Invisible marks can make a name look like another one.
const visible = (value: string) => value.replace(/[^\P{Cc}\n\t]|[\u202A-\u202E\u2066-\u2069]/gu, "");
function text(value: unknown, what: string, max: number, min = 0): string {
  if (typeof value !== "string" || value.length > max || visible(value).trim().length < min)
    return reject(`${what} ${min ? "necesita texto y " : ""}admite hasta ${max.toLocaleString("es-ES")} caracteres.`);
  return visible(value);
}
function list<T>(value: unknown, what: string, max: number, read: (item: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > max) return reject(`${what}: admite hasta ${max}.`);
  return value.map(read);
}
const oneOf = <T extends string | number>(value: unknown, options: readonly T[], what: string): T =>
  options.includes(value as T) ? (value as T) : reject(`${what} tiene un valor que Nhur no conoce.`);
const color = (value: unknown): string => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : reject("Hay un color que no es válido."));
const flag = (value: unknown): boolean => (typeof value === "boolean" ? value : reject("Hay un ajuste que no es válido."));
const maybe = <T>(value: unknown, read: (value: unknown) => T): T | undefined => (value === undefined || value === null ? undefined : read(value));
/** Leaves out what is missing, so equal pieces are written equally. */
const compact = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;

const accents: readonly Accent[] = ["cyan", "violet", "rose", "amber", "mint", "blue", "coral", "lime", "stone"];
const artworks: readonly Artwork[] = ["pixel", "world", "role"];

/** Rebuilds the piece field by field: whatever is not known here does not come in. */
function reader(options: ReadOptions) {
  let channelCount = 0, pageCount = 0;
  const picture = (value: unknown): PictureRef | null => {
    if (value === undefined || value === null) return null;
    if (!isPictureRef(value)) return reject("Hay una imagen con una dirección que no es válida.");
    return options.picture(value) ? value : null;
  };
  const pictures = (value: unknown, max: number) => list(value, "Las imágenes", max, picture).filter((item) => item !== null);
  const body = (value: unknown, max: number): string => {
    const written = typeof value === "string" && value.length <= max ? options.body(value) : null;
    return written ?? reject("Hay un texto con bloques que no se pueden leer.");
  };
  const theme = (value: unknown): ThemeSpec =>
    isThemeSpec(value) ? compact({ ...value, ...(value.backdropImage === undefined ? {} : { backdropImage: picture(value.backdropImage) }) }) : reject("El tema tiene un valor que no se puede usar.");
  const rating = (value: unknown) => (isContentRating(value) ? { age: value.age, reasons: [...value.reasons] } : reject("La marca de contenido no es válida."));

  const maskSection = (value: unknown, index: number): MaskSection => {
    const section = fields(value), max = identityLimits;
    const kind = oneOf(section.kind, ["text", "fields", "stats", "tags", "gallery"] as const, "Una sección de la ficha");
    return compact<MaskSection>({
      id: `s${index + 1}`,
      kind,
      title: text(section.title, "El título de una sección", max.sectionTitle, 1),
      text: maybe(section.text, (item) => text(item, "El texto de una sección", max.sectionText)),
      fields: maybe(section.fields, (rows) => list(rows, "Los campos", max.fields, (row) => ({
        label: text(fields(row).label, "El nombre de un campo", max.linkLabel, 1), value: text(fields(row).value, "Un campo", max.fieldValue),
      }))),
      stats: maybe(section.stats, (rows) => list(rows, "Las estadísticas", max.stats, (row) => {
        const { label, value: amount, max: top } = fields(row);
        if (typeof amount !== "number" || typeof top !== "number" || !(top >= 1 && top <= max.statMax && amount >= 0 && amount <= top)) return reject("Hay una estadística fuera de su límite.");
        return { label: text(label, "El nombre de una estadística", max.linkLabel, 1), value: amount, max: top };
      })),
      tags: maybe(section.tags, (rows) => list(rows, "Las etiquetas", max.tags, (tag) => text(tag, "Una etiqueta", max.tag, 1))),
      images: maybe(section.images, (rows) => pictures(rows, max.images)),
    });
  };
  const channel = (value: unknown): PieceChannel => {
    if (++channelCount > packLimits.channels) return reject(`Hay más de ${packLimits.channels} Canales.`);
    const item = fields(value);
    return compact<PieceChannel>({
      name: text(item.name, "El nombre de un Canal", 60, 1),
      description: text(item.description, "La descripción de un Canal", 240),
      kind: maybe(item.kind, (kind) => oneOf(kind, channelKinds, "El tipo de un Canal")),
      icon: maybe(item.icon, (icon) => text(icon, "El icono de un Canal", 24)),
      cover: maybe(item.cover, picture),
      topic: maybe(item.topic, (topic) => text(topic, "El tema de un Canal", 240)),
      rules: maybe(item.rules, (rules) => text(rules, "Las normas de un Canal", 2000)),
      theme: maybe(item.theme, theme),
      slowMode: maybe(item.slowMode, (seconds) => oneOf(seconds, slowModeSteps, "El modo lento")),
      access: maybe(item.access, (access) => oneOf(access, ["open", "invite"] as const, "El acceso de un Canal")),
      accent: maybe(item.accent, (accent) => oneOf(accent, accents, "El color de un Canal")),
      customColor: maybe(item.customColor, color),
      rating: maybe(item.rating, rating),
      features: maybe(item.features, (features) => {
        const { masks, dice, media, links, reactions } = { ...defaultChannelFeatures, ...fields(features) };
        return { masks: oneOf(masks, ["off", "optional", "required"] as const, "El uso de Máscaras"), dice: flag(dice), media: flag(media), links: flag(links), reactions: flag(reactions) };
      }),
      roles: maybe(item.roles, (roles) => list(roles, "Los roles de un Canal", packLimits.roles, (access) => {
        const { role, read, write } = fields(access);
        return { role: text(role, "El nombre de un rol", 40, 1), read: flag(read), write: flag(write) };
      })),
    });
  };
  const role = (value: unknown): PieceRole => {
    const item = fields(value);
    const { rank } = item;
    if (rank !== undefined && !(Number.isSafeInteger(rank) && Number(rank) >= 0 && Number(rank) < 900)) return reject("La posición de un rol no es válida.");
    return compact<PieceRole>({
      name: text(item.name, "El nombre de un rol", 40, 1),
      color: oneOf(item.color, accents, "El color de un rol"),
      rank: rank as number | undefined,
      customColor: maybe(item.customColor, color),
      background: maybe(item.background, color),
      glow: maybe(item.glow, flag),
      publishGlobal: maybe(item.publishGlobal, flag),
      permissions: maybe(item.permissions, (granted) => [...new Set(list(granted, "Los permisos", rolePermissions.length, (permission): RolePermission => oneOf(permission, rolePermissions, "Un permiso")))]),
      icon: maybe(item.icon, (icon) => (typeof icon === "string" && /^[a-z]{1,24}$/i.test(icon) ? icon : reject("El icono de un rol no es válido."))),
      shape: maybe(item.shape, (shape) => oneOf(shape, roleShapes, "La forma de un rol")),
    });
  };
  const homeSection = (value: unknown, index: number): HomeSection => {
    const item = fields(value);
    return compact<HomeSection>({
      id: `s${index + 1}`,
      kind: oneOf(item.kind, Object.keys(homeSectionNames) as HomeSection["kind"][], "Una sección de Inicio"),
      title: maybe(item.title, (title) => text(title, "El título de una sección", spaceLimits.sectionTitle)),
      text: maybe(item.text, (words) => text(words, "El texto de una sección", spaceLimits.sectionText)),
      image: maybe(item.image, picture),
      images: maybe(item.images, (images) => pictures(images, spaceLimits.images)),
      links: maybe(item.links, (links) => list(links, "Los enlaces", spaceLimits.links, (link) => {
        const { label, url, icon } = fields(link);
        if (typeof url !== "string" || !isSafeLink(url)) return reject("Hay un enlace que no es seguro.");
        return compact({ label: text(label, "El nombre de un enlace", spaceLimits.linkLabel, 1), url, icon: maybe(icon, (name) => text(name, "Un icono", 40)) });
      })),
      layout: maybe(item.layout, (layout) => oneOf(layout, ["carousel", "grid", "list", "banner"] as const, "La forma de una sección")),
      hidden: maybe(item.hidden, flag),
    });
  };
  const wikiPage = (value: unknown): PieceWikiPage => {
    if (++pageCount > packLimits.pages) return reject(`Hay más de ${packLimits.pages} páginas de wiki.`);
    const item = fields(value);
    const page = compact<PieceWikiPage>({
      title: text(item.title, "El título de una página", wikiLimits.title, 1),
      summary: text(item.summary, "El resumen de una página", wikiLimits.summary),
      body: body(item.body, wikiLimits.body),
      infobox: list(item.infobox, "Los datos de una página", wikiLimits.infobox, (row) => ({
        label: text(fields(row).label, "El nombre de un dato", wikiLimits.label, 1), value: text(fields(row).value, "Un dato", wikiLimits.value),
      })),
      tags: list(item.tags, "Las etiquetas", wikiLimits.tags, (tag) => text(tag, "Una etiqueta", wikiLimits.tag, 1)),
      cover: picture(item.cover),
      rating: maybe(item.rating, rating),
    });
    const problem = wikiPageError({ ...page, status: "draft" });
    return problem ? reject(problem) : page;
  };
  const wikiPages = (value: unknown) => list(value, "Las páginas", packLimits.pages, wikiPage);
  const wikiCategory = (depth: number) => (value: unknown): PieceWikiCategory => {
    if (depth > wikiLimits.depth) return reject("Las categorías de la wiki admiten hasta tres niveles.");
    const item = fields(value);
    return {
      name: text(item.name, "El nombre de una categoría", wikiLimits.categoryName, 1),
      description: text(item.description, "La descripción de una categoría", wikiLimits.categoryDescription),
      icon: text(item.icon, "El icono de una categoría", 40),
      cover: picture(item.cover),
      pages: wikiPages(item.pages),
      children: list(item.children, "Las categorías", wikiLimits.categories, wikiCategory(depth + 1)),
    };
  };

  const contents: { [K in Exclude<PieceKind, "space">]: (content: Fields) => PieceContents[K] } = {
    blocks: (content) => ({ body: body(content.body, ENTRY_DRAFT_BODY_LIMIT) }),
    entry: (content) => ({ title: text(content.title, "El título", 120), body: body(content.body, ENTRY_DRAFT_BODY_LIMIT) }),
    mask: (content) => compact<PieceContents["mask"]>({
      description: text(content.description, "La descripción de la ficha", 200),
      sections: list(content.sections, "Las secciones de la ficha", identityLimits.sections, (item) => item).map(maskSection),
      look: maybe(content.look, (value) => {
        const look = fields(value);
        return compact({ tagline: text(look.tagline, "El lema", identityLimits.tagline), color: color(look.color), avatar: picture(look.avatar), cover: picture(look.cover), rating: maybe(look.rating, rating) });
      }),
    }),
    channel,
    channels: (content) => ({
      groups: list(content.groups, "Los grupos de Canales", packLimits.groups + 1, (value) => ({
        name: text(fields(value).name, "El nombre de un grupo", 40), channels: list(fields(value).channels, "Los Canales", packLimits.channels, channel),
      })),
    }),
    roles: (content) => ({ roles: list(content.roles, "Los roles", packLimits.roles, role) }),
    theme: (content) => ({ theme: theme(content.theme) }),
    home: (content) => ({
      sections: list(content.sections, "Las secciones de Inicio", spaceLimits.sections, (item) => item).map(homeSection),
      cover: picture(content.cover),
      tagline: text(content.tagline, "El lema", spaceLimits.tagline),
      welcome: text(content.welcome, "La bienvenida", spaceLimits.welcome),
    }),
    details: (content) => {
      const details = {
        description: text(content.description, "La descripción", spaceLimits.description, 1),
        category: text(content.category, "La categoría", spaceLimits.category, 1),
        art: oneOf(content.art, artworks, "La ilustración"),
        rules: list(content.rules, "Las normas", spaceLimits.rules, (rule) => text(rule, "Una norma", spaceLimits.rule, 1)),
        tags: list(content.tags, "Las etiquetas", spaceLimits.tags, (tag) => text(tag, "Una etiqueta", spaceLimits.tag, 1)),
        levels: list(content.levels, "Los niveles", 20, (level) => text(level, "Un nivel", spaceLimits.levelName)),
      };
      const problem = spacePatchError({ rules: details.rules });
      return problem ? reject(problem) : details;
    },
    wiki: (content) => ({ categories: list(content.categories, "Las categorías", wikiLimits.categories, wikiCategory(1)), pages: wikiPages(content.pages) }),
  };
  return function piece(value: unknown, inside = false): Piece {
    const item = fields(value), name = text(item.name, "El nombre", 120, 1), { kind } = item;
    if (kind === "space" && !inside)
      return { kind, name, content: { pieces: list(fields(item.content).pieces, "Las piezas", packLimits.pieces, (part) => piece(part, true)) as PieceContents["space"]["pieces"] } };
    if (typeof kind !== "string" || !Object.hasOwn(contents, kind)) return reject("Hay una pieza que esta versión de Nhur no conoce.");
    return { kind, name, content: contents[kind as keyof typeof contents](fields(item.content)) } as Piece;
  };
}

function attempt<T>(read: () => T): Result<T, Failure> {
  try {
    return ok(read());
  } catch (reason) {
    if (reason instanceof Rejected) return err(new ValidationFailure(reason.message));
    throw reason;
  }
}
export const readPiece = (value: unknown, options: ReadOptions): Result<Piece, Failure> => attempt(() => reader(options)(value));
export const readPack = (value: unknown, options: ReadOptions): Result<PackContent, Failure> =>
  attempt(() => {
    const pack = fields(value), piece = reader(options);
    const cover = maybe(pack.cover, (ref) => (isPictureRef(ref) ? ref : reject("La portada no es válida.")));
    const pieces = list(pack.pieces, "Las piezas", packLimits.pieces, (item) => piece(item));
    return {
      title: text(pack.title, "El nombre del pack", packLimits.title, 1),
      description: text(pack.description, "La descripción del pack", packLimits.description),
      author: text(pack.author, "La autoría", packLimits.author),
      cover: cover && options.picture(cover) ? cover : null,
      pieces: pieces.length ? pieces : reject("El pack está vacío."),
    };
  });
