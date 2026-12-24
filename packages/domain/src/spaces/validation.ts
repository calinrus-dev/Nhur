import type { HomeSection, SpacePatch } from "../social/features";
import { isPictureRef, isThemeSpec } from "../social/theme-spec";

/** Same limits as `nhur_private.op_space_update`. */
export const spaceLimits = {
  name: 60, description: 500, category: 40, rules: 20, rule: 500, rulesTotal: 2000,
  tagline: 160, tags: 12, tag: 40, sections: 24, sectionTitle: 80, sectionText: 4000,
  images: 24, entries: 24, links: 20, linkLabel: 80, levelName: 40, welcome: 240,
} as const;

const fits = (value: string, minimum: number, maximum: number) => value.trim().length >= minimum && value.length <= maximum;
const picture = (value: string | null) => value === null || isPictureRef(value);
export const isSafeLink = (url: string) => url.length <= 2048 && /^https:\/\/[^\s/@]+(\/\S*|\?\S*|#\S*)?$/i.test(url);

function sectionError(section: HomeSection): string | undefined {
  const name = section.title?.trim() ? `«${section.title.trim()}»` : "Una sección de Inicio";
  if (!fits(section.title ?? "", 0, spaceLimits.sectionTitle)) return "El título de una sección admite hasta 80 caracteres.";
  if (!fits(section.text ?? "", 0, spaceLimits.sectionText)) return `${name} admite hasta 4.000 caracteres.`;
  if (!picture(section.image ?? null) || (section.images ?? []).some((image) => !isPictureRef(image)))
    return `${name} tiene una imagen que no se puede usar.`;
  if ((section.images?.length ?? 0) > spaceLimits.images) return `${name} admite hasta 24 imágenes.`;
  if ((section.entryIds?.length ?? 0) > spaceLimits.entries) return `${name} admite hasta 24 Entradas.`;
  if ((section.links?.length ?? 0) > spaceLimits.links) return `${name} admite hasta 20 enlaces.`;
  if (section.links?.some((link) => !fits(link.label, 1, spaceLimits.linkLabel) || !isSafeLink(link.url)))
    return `${name}: cada enlace necesita un nombre y una dirección que empiece por https://.`;
  return undefined;
}

/** Explains the first problem of a change, or nothing when it can be saved. */
export function spacePatchError(patch: SpacePatch): string | undefined {
  if (patch.name !== undefined && !fits(patch.name, 1, spaceLimits.name)) return "El nombre necesita entre 1 y 60 caracteres.";
  if (patch.description !== undefined && !fits(patch.description, 1, spaceLimits.description))
    return "La descripción necesita entre 1 y 500 caracteres.";
  if (patch.category !== undefined && !fits(patch.category, 1, spaceLimits.category)) return "Elige una categoría.";
  if (patch.rules) {
    if (patch.rules.length > spaceLimits.rules) return "Un Entorno admite hasta 20 normas.";
    if (patch.rules.some((rule) => !fits(rule, 1, spaceLimits.rule)) || patch.rules.join("\n").length > spaceLimits.rulesTotal)
      return "Cada norma admite hasta 500 caracteres, y entre todas 2.000.";
  }
  const look = patch.presentation;
  if (!look) return undefined;
  if (look.theme && !isThemeSpec(look.theme)) return "El tema tiene un valor que no se puede usar.";
  if (look.tagline !== undefined && !fits(look.tagline, 0, spaceLimits.tagline)) return "El lema admite hasta 160 caracteres.";
  if (look.welcome !== undefined && !fits(look.welcome, 0, spaceLimits.welcome)) return "La bienvenida admite hasta 240 caracteres.";
  if (!picture(look.cover ?? null) || !picture(look.avatar ?? null)) return "Elige otra imagen para la portada o el icono.";
  if (look.tags && (look.tags.length > spaceLimits.tags || look.tags.some((tag) => !fits(tag, 1, spaceLimits.tag))))
    return "Usa hasta 12 etiquetas de 40 caracteres.";
  if (look.levels && (look.levels.names.length > 20 || look.levels.names.some((name) => !fits(name, 0, spaceLimits.levelName))))
    return "El nombre de un nivel admite hasta 40 caracteres.";
  if (look.home) {
    if (look.home.length > spaceLimits.sections) return "Inicio admite hasta 24 secciones.";
    if (new Set(look.home.map((section) => section.id)).size !== look.home.length) return "Hay una sección repetida en Inicio.";
    for (const section of look.home) {
      const problem = sectionError(section);
      if (problem) return problem;
    }
  }
  return undefined;
}
