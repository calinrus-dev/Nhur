import type { RolePermission } from "../social/model";
import type { Piece, PieceChannel, PieceKind, PieceRole, PieceWikiCategory, PieceWikiPage } from "./types";

export const pieceKindNames: Record<PieceKind, string> = {
  blocks: "Bloques", entry: "Plantilla de Entrada", mask: "Ficha de Máscara", channel: "Canal", channels: "Canales", roles: "Roles",
  theme: "Aspecto", home: "Portada", details: "Normas y etiquetas", wiki: "Wiki", space: "Entorno entero",
};
/** What a permission lets somebody do, to say it before giving it. */
export const permissionNames: Record<RolePermission, string> = {
  manage_space: "cambiar el Entorno", manage_roles: "gestionar roles", manage_channels: "gestionar Canales", manage_invites: "crear invitaciones",
  delete_channels: "retirar Canales", view_private_channels: "ver Canales privados", hide_entries: "ocultar Entradas", delete_entries: "retirar Entradas",
  review_entries: "revisar Entradas y wiki", delete_messages: "borrar mensajes", ban_members: "vetar", kick_members: "expulsar", mute_members: "silenciar",
  hide_profiles: "ocultar perfiles", publish_global: "publicar en Global",
};
export const teamPermissions = (role: PieceRole): RolePermission[] => [...new Set([...(role.permissions ?? []), ...(role.publishGlobal ? (["publish_global"] as const) : [])])];

const count = (amount: number, one: string, many: string) => `${amount} ${amount === 1 ? one : many}`;
export const pagesIn = ({ pages, categories }: { pages: PieceWikiPage[]; categories: PieceWikiCategory[] }): PieceWikiPage[] => [
  ...pages, ...categories.flatMap((category) => pagesIn({ pages: category.pages, categories: category.children })),
];
/** Pieces of a whole Space on the same level as the rest. */
export const plainPieces = (pieces: readonly Piece[]) => pieces.flatMap((piece) => (piece.kind === "space" ? piece.content.pieces : [piece]));

/** One line about what is inside. */
export function pieceSummary(piece: Piece): string {
  switch (piece.kind) {
    case "channels": return count(piece.content.groups.reduce((all, group) => all + group.channels.length, 0), "Canal", "Canales");
    case "roles": return count(piece.content.roles.length, "rol", "roles");
    case "wiki": return count(pagesIn(piece.content).length, "página de wiki", "páginas de wiki");
    case "details": return piece.content.rules.length ? count(piece.content.rules.length, "norma", "normas") : "Etiquetas y niveles";
    case "mask": return piece.content.look ? "Máscara" : pieceKindNames.mask;
    case "home": return `Portada con ${count(piece.content.sections.length, "sección", "secciones")}`;
    case "space": return packSummary(piece.content.pieces);
    default: return pieceKindNames[piece.kind];
  }
}
/** What a pack brings, at a glance: «6 Canales · 3 roles · Aspecto». */
export function packSummary(pieces: readonly Piece[]): string {
  const total = { channels: 0, roles: 0, themes: 0, pages: 0, sheets: 0, masks: 0, texts: 0, home: 0, details: 0 };
  for (const piece of plainPieces(pieces)) {
    if (piece.kind === "channel") total.channels++;
    else if (piece.kind === "channels") total.channels += piece.content.groups.reduce((sum, group) => sum + group.channels.length, 0);
    else if (piece.kind === "roles") total.roles += piece.content.roles.length;
    else if (piece.kind === "theme") total.themes++;
    else if (piece.kind === "wiki") total.pages += pagesIn(piece.content).length;
    else if (piece.kind === "mask") total[piece.content.look ? "masks" : "sheets"]++;
    else if (piece.kind === "home") total.home++;
    else if (piece.kind === "details") total.details++;
    else total.texts++;
  }
  return [
    total.channels && count(total.channels, "Canal", "Canales"), total.roles && count(total.roles, "rol", "roles"), total.themes && count(total.themes, "aspecto", "aspectos"),
    total.pages && count(total.pages, "página", "páginas"), total.sheets && count(total.sheets, "ficha", "fichas"), total.masks && count(total.masks, "Máscara", "Máscaras"),
    total.texts && count(total.texts, "plantilla", "plantillas"), total.home && "portada", total.details && "normas",
  ].filter(Boolean).join(" · ");
}

const channelText = (channel: PieceChannel) => `- ${channel.name}${channel.description ? `: ${channel.description}` : ""}`;
/** The piece as Markdown, for whoever pastes it outside Nhur. `body` turns a block document into Markdown. */
export function pieceText(piece: Piece, body: (document: string) => string): string {
  const parts = (...lines: (string | false | undefined)[]) => lines.filter(Boolean).join("\n\n");
  const page = (item: PieceWikiPage) => parts(`## ${item.title}`, item.summary, item.infobox.map((row) => `- **${row.label}:** ${row.value}`).join("\n"), body(item.body));
  switch (piece.kind) {
    case "blocks": return body(piece.content.body);
    case "entry": return parts(`# ${piece.content.title}`, body(piece.content.body));
    case "mask": return parts(`# ${piece.name}`, piece.content.description, ...piece.content.sections.map((section) => parts(`## ${section.title}`, section.text,
      section.fields?.map((field) => `- **${field.label}:** ${field.value}`).join("\n"), section.stats?.map((stat) => `- ${stat.label}: ${stat.value}/${stat.max}`).join("\n"), section.tags?.map((tag) => `#${tag}`).join(" "))));
    case "channel": return parts(`# ${piece.content.name}`, piece.content.description, piece.content.topic, piece.content.rules);
    case "channels": return piece.content.groups.map((group) => parts(group.name && `## ${group.name}`, group.channels.map(channelText).join("\n"))).join("\n\n");
    case "roles": return piece.content.roles.map((role) => `- ${role.name}`).join("\n");
    case "theme": return piece.name;
    case "home": return parts(`# ${piece.name}`, piece.content.tagline, ...piece.content.sections.map((section) => parts(section.title && `## ${section.title}`, section.text)));
    case "details": return parts(piece.content.description, piece.content.rules.map((rule, index) => `${index + 1}. ${rule}`).join("\n"), piece.content.tags.map((tag) => `#${tag}`).join(" "));
    case "wiki": return pagesIn(piece.content).map(page).join("\n\n");
    case "space": return parts(`# ${piece.name}`, ...piece.content.pieces.map((part) => pieceText(part, body)));
  }
}
