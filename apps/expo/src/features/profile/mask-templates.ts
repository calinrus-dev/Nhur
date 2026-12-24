import { maskSheets, type MaskSection, type MaskSectionKind, type MaskTemplate } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";
import type { IconName } from "@/ui";

export const sectionKinds: { kind: MaskSectionKind; label: string; hint: string; icon: IconName }[] = [
  { kind: "text", label: "Texto", hint: "Historia, carácter o voz", icon: "scrollText" },
  { kind: "fields", label: "Campos", hint: "Edad, origen, oficio…", icon: "list" },
  { kind: "stats", label: "Estadísticas", hint: "Barras con valor", icon: "chart" },
  { kind: "tags", label: "Etiquetas", hint: "Rasgos en pocas palabras", icon: "hash" },
  { kind: "gallery", label: "Galería", hint: "Imágenes del personaje", icon: "images" },
];

export const emptySection = (kind: MaskSectionKind, title: string): Omit<MaskSection, "id"> => ({
  kind,
  title,
  ...(kind === "text" ? { text: "" } : kind === "fields" ? { fields: [{ label: "", value: "" }] } : kind === "stats" ? { stats: [{ label: "", value: 50, max: 100 }] } : kind === "tags" ? { tags: [] } : { images: [] }),
});

export const builtInTemplates: MaskTemplate[] = maskSheets;
/** Sheets that this person has kept in the library. */
export const useOwnTemplates = (): MaskTemplate[] =>
  useSocialSelector((s) => s.savedPieces)?.flatMap(({ id, title, archived, piece }) =>
    piece.kind === "mask" && !archived ? [{ id, name: title, description: piece.content.description, sections: piece.content.sections }] : []) ?? [];
