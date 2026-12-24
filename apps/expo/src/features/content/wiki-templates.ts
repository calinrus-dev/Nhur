import type { Block, WikiPage } from "@nhur/domain";
import type { IconName } from "@/ui";

export type NewBlock = Omit<Block, "id" | "children">;
export interface WikiTemplate {
  id: string;
  name: string;
  detail: string;
  icon: IconName;
  infobox: WikiPage["infobox"];
  blocks: NewBlock[];
}
const facts = (...labels: string[]) => labels.map((label) => ({ label, value: "" }));
const lead: NewBlock = { type: "text", props: { content: "", textStyle: "lead" } };
const part = (title: string, body: NewBlock = { type: "text", props: { content: "" } }): NewBlock[] => [
  { type: "text", props: { content: title, textStyle: "section" } },
  body,
];
const list: NewBlock = { type: "list", props: { items: [""] } };

export const wikiTemplates: WikiTemplate[] = [
  {
    id: "character", name: "Personaje", detail: "Quién es y qué busca", icon: "user",
    infobox: facts("Nombre", "Edad", "Origen", "Oficio", "Afiliación", "Estado"),
    blocks: [lead, ...part("Apariencia"), ...part("Personalidad"), ...part("Historia"), ...part("Relaciones", list)],
  },
  {
    id: "place", name: "Lugar", detail: "Cómo es y quién vive allí", icon: "map",
    infobox: facts("Región", "Clima", "Población", "Gobierno", "Conocido por"),
    blocks: [lead, ...part("Descripción"), ...part("Rincones", list), ...part("Historia"), ...part("Rumores", { type: "quote", props: { text: "", author: "" } })],
  },
  {
    id: "faction", name: "Facción", detail: "Qué defiende y quién manda", icon: "shield",
    infobox: facts("Lema", "Sede", "Líder", "Fundación", "Aliados", "Rivales"),
    blocks: [lead, ...part("Ideales"), ...part("Organización", { type: "table", props: { header: true, rows: [["Rango", "Función"], ["", ""]] } }), ...part("Historia"), ...part("Miembros destacados", list)],
  },
  {
    id: "item", name: "Objeto", detail: "De dónde viene y qué hace", icon: "gem",
    infobox: facts("Tipo", "Rareza", "Creador", "Portador", "Paradero"),
    blocks: [lead, ...part("Aspecto"), ...part("Propiedades", list), ...part("Historia"), { type: "callout", props: { content: "", tone: "warning" } }],
  },
  {
    id: "spell", name: "Hechizo", detail: "Efecto, coste y riesgos", icon: "wandMagic",
    infobox: facts("Escuela", "Nivel", "Alcance", "Duración", "Coste"),
    blocks: [lead, ...part("Efecto"), ...part("Cómo se lanza", { type: "list", props: { items: [""], ordered: true } }), ...part("Riesgos", { type: "callout", props: { content: "", tone: "danger" } })],
  },
  {
    id: "episode", name: "Episodio", detail: "Lo que pasó y qué dejó abierto", icon: "scrollText",
    infobox: facts("Número", "Fecha", "Escenario", "Protagonistas"),
    blocks: [lead, ...part("Resumen"), ...part("Momentos clave", list), ...part("Preguntas abiertas", { type: "checklist", props: { items: [{ text: "", done: false }] } })],
  },
  { id: "blank", name: "En blanco", detail: "Empieza desde cero", icon: "file", infobox: [], blocks: [{ type: "text", props: { content: "" } }] },
];
