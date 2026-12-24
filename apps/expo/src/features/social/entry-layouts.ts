import type { Block } from "@nhur/domain";
import type { EntryTextStyle } from "@nhur/blocks";

type EntryLayoutBlock = Pick<Block, "type" | "props">;

function text(
  content: string,
  textStyle: EntryTextStyle = "paragraph",
): EntryLayoutBlock {
  return { type: "text", props: { content, textStyle } };
}

export const entryLayouts = [
  {
    id: "guide",
    label: "Guía de recursos",
    detail: "Pasos y recursos",
    blocks: [
      text("", "lead"),
      text("Por dónde empezar", "section"),
      { type: "list", props: { items: [""], ordered: true } },
      text("Recursos", "section"),
      text(""),
    ],
  },
  {
    id: "character",
    label: "Ficha de rol",
    detail: "Personaje e historia",
    blocks: [
      text("", "lead"),
      text("Identidad", "section"),
      {
        type: "table",
        props: {
          rows: [
            ["Rasgo", "Detalle"],
            ["Nombre", ""],
            ["Origen", ""],
          ],
          header: true,
        },
      },
      text("Historia", "section"),
      text(""),
    ],
  },
  {
    id: "chronicle",
    label: "Crónica",
    detail: "Relato y fuentes",
    blocks: [
      text("", "lead"),
      text("La historia", "section"),
      text(""),
      { type: "separator", props: {} },
      text("Notas y fuentes", "section"),
      text(""),
    ],
  },
  {
    id: "sortable-table",
    label: "Tabla ordenable",
    detail: "Ordena por columna",
    blocks: [
      text("Recursos", "section"),
      {
        type: "table",
        props: {
          rows: [
            ["Recurso", "Prioridad"],
            ["Guías", "2"],
            ["Bienvenida", "1"],
            ["Eventos", "3"],
          ],
          header: true,
          sortable: true,
        },
      },
      text(""),
    ],
  },
] satisfies { id: string; label: string; detail: string; blocks: EntryLayoutBlock[] }[];
