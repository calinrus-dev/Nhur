import { blocksToText } from "@nhur/blocks";
import { housePacks, type Pack, type Piece, type SavedPiece, type SocialState } from "@nhur/domain";

const at = "2026-12-20T18:30:00.000Z";
const opening: Piece = {
  kind: "blocks",
  name: "Arranque de escena",
  content: {
    body: blocksToText([
      { id: "opening-place", type: "callout", props: { content: "Dónde, cuándo y qué tiempo hace." }, children: [] },
      { id: "opening-cast", type: "checklist", props: { items: [{ id: "a", text: "Quién está ya aquí", done: false }, { id: "b", text: "Quién llega", done: false }, { id: "c", text: "Qué puede salir mal", done: false }] }, children: [] },
      { id: "opening-dice", type: "container", props: { layout: "dice", formula: "1d20", label: "Primera impresión" }, children: [] },
    ]),
  },
};
const team: Piece = {
  kind: "roles",
  name: "Equipo de una partida",
  content: {
    roles: [
      { name: "Dirige la partida", color: "violet", rank: 200, customColor: "#8F7BFF", background: "#3A2C7A", icon: "dice", shape: "shield", glow: true },
      { name: "Juega esta campaña", color: "mint", rank: 40, customColor: "#4FD1A5", background: "#1F5F4C", icon: "sword", shape: "round" },
    ],
  },
};
const table: Piece = {
  kind: "channels",
  name: "Canales de campaña",
  content: {
    groups: [{ name: "Campaña", channels: [
      { name: "Diario de campaña", description: "Lo que pasó en cada sesión.", kind: "text", icon: "scroll" },
      { name: "En escena", description: "Aquí se juega.", kind: "roleplay", icon: "swords", roles: [{ role: "Dirige la partida", read: true, write: true }, { role: "Juega esta campaña", read: true, write: true }] },
    ] }],
  },
};

/** A library that somebody already uses: pieces of their own, a pack and something copied. */
export function packsDemo(state: SocialState): SocialState {
  const saved = (id: string, piece: Piece): SavedPiece => ({ id, title: piece.name, piece, updatedAt: at });
  const pack: Pack = {
    id: "demo-pack-campaign", title: "Mesa de los viernes", description: "Lo que monto cada vez que empiezo una campaña nueva.", cover: "asset:dragon",
    author: state.profile.name, pieces: [team, table, opening], updatedAt: at,
  };
  const look = housePacks()[1].pieces.find((piece) => piece.kind === "theme");
  return {
    ...state,
    savedPieces: [...(state.savedPieces ?? []), saved("demo-piece-opening", opening), saved("demo-piece-team", team)],
    packs: [...(state.packs ?? []), pack],
    copies: look ? [{ id: "demo-copy-look", piece: look, spaceId: null, at }] : [],
  };
}
