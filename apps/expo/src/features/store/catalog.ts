import type { storeCatalog } from "@nhur/domain";

export type ProductId = (typeof storeCatalog)[number]["id"];
export interface ProductDetails {
  name: string;
  description: string;
  color: string;
  background: string;
}
export const productDetails: Record<ProductId, ProductDetails> = {
  "bubble-halloween": { name: "Medianoche", description: "Halloween: calabaza, violeta y sombras.", color: "#FFB16C", background: "#39243D" },
  "bubble-christmas": { name: "Solsticio", description: "Navidad: verde abeto y oro suave.", color: "#ECCD82", background: "#203B32" },
  "bubble-beach": { name: "Marea", description: "Playa: azul profundo y espuma.", color: "#83DFE4", background: "#1D3A48" },
  "bubble-winter": { name: "Escarcha", description: "Invierno: azul hielo y pizarra.", color: "#C0DFFF", background: "#283645" },
  "bubble-terminal": { name: "Circuito", description: "Tecnología: fósforo verde y grafito.", color: "#B5F58B", background: "#202E25" },
  "bubble-medieval": { name: "Pergamino", description: "Medieval: bronce y tinta cálida.", color: "#EFCE9E", background: "#3A3028" },
  "bubble-orbit": { name: "Órbita", description: "Violeta con borde orbital.", color: "#B6A2FF", background: "#2D2445" },
  "bubble-glass": { name: "Cristal", description: "Cian, contorno fino y superficie oscura.", color: "#79DAE8", background: "#1B3035" },
  "bubble-ember": { name: "Brasa", description: "Tonos cálidos de ámbar.", color: "#ECCD82", background: "#393120" },
  "emotes-seasons": { name: "Estaciones", description: "Seis stickers para cada época del año.", color: "#FFB16C", background: "#39243D" },
  "emotes-night": { name: "Nocturno", description: "Seis stickers de cielo y espacio.", color: "#B6A2FF", background: "#2D2445" },
  "emotes-gestures": { name: "Gestos", description: "Seis stickers para reaccionar.", color: "#F0A2C2", background: "#3D2533" },
  "template-character": { name: "Ficha de personaje", description: "Identidad, historia, habilidades y vínculos.", color: "#8EDDB9", background: "#1D352C" },
  "template-journal": { name: "Bitácora de proyecto", description: "Objetivos, avances y próximos pasos.", color: "#94BEFF", background: "#213149" },
};
export const emotePacks: Record<Extract<ProductId, `emotes-${string}`>, string[]> = {
  "emotes-seasons": ["🎃", "🎄", "🏖️", "❄️", "⚔️", "💾"],
  "emotes-night": ["🌙", "🌌", "🪐", "🌠", "☄️", "🛸"],
  "emotes-gestures": ["🫶", "🙌", "🫡", "🤝", "🥹", "🫠"],
};
export const templateBodies: Record<Extract<ProductId, `template-${string}`>, string> = {
  "template-character": "> Nombre del personaje\n\nHistoria\n\n- [ ] Habilidades\n- [ ] Vínculos",
  "template-journal": "Objetivo del proyecto\n\n- [ ] Avances\n- [ ] Próximos pasos\n\n> Notas del equipo",
};
/** Name shown in the movements, also for items bought before. */
export const productName = (itemId: string) => (productDetails as Record<string, ProductDetails | undefined>)[itemId]?.name;
/** Look of a bubble, or nothing when this version does not know it. */
export const bubbleSkin = (id: string | undefined) => (productDetails as Record<string, ProductDetails | undefined>)[id ?? ""];
