import { decodeChat } from "@nhur/blocks";
import {
  sameDay, wikiCategoryPath, type ArchiveAccount, type ArchiveComment, type ArchiveConversation, type ArchiveDraft, type ArchiveEntry, type ArchiveLists, type ArchiveManifest,
  type ArchiveMask, type ArchiveMessage, type ArchiveWikiPage, type MaskSection,
} from "@nhur/domain";
import { validHex } from "@nhur/ui";
import { blocksHtml, bodyHtml, fileHtml, pictureHtml, type PageFiles } from "./blocks-html";
import { esc, outside, page, richHtml, warned, type PageLook } from "./html";

export interface PageSetup { look: PageLook; files: (up: string) => PageFiles }
const date = (at?: string) => (at ? new Date(at).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : "");
const hour = (at?: string) => (at ? new Date(at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "");
const line = (...parts: (string | false | null | undefined)[]) => {
  const said = parts.filter(Boolean).map(esc).join(" · ");
  return said && `<p class="dato">${said}</p>`;
};
const paragraphs = (text: string) => text.split(/\n{2,}/).filter((part) => part.trim()).map((part) => `<p>${richHtml(part.trim())}</p>`).join("");
const tags = (list: readonly string[] = []) => (list.length ? `<p>${list.map((tag) => `<span class="etiqueta">${esc(tag)}</span>`).join("")}</p>` : "");
const several = (count: number, one: string, many: string) => `${count.toLocaleString("es-ES")} ${count === 1 ? one : many}`;

function commentsHtml(comments: readonly ArchiveComment[]) {
  if (!comments.length) return "";
  const known = new Set(comments.map((comment) => comment.id));
  const branch = (parent: string | null): string =>
    comments.filter((comment) => (comment.parentId && known.has(comment.parentId) ? comment.parentId : null) === parent && comment.id !== parent)
      .map((comment) => `<div class="caja"><b>${esc(comment.author)}</b> <span class="dato">${esc(date(comment.at))}</span>${paragraphs(comment.body)}${branch(comment.id)}</div>`).join("");
  return `<h2>Comentarios</h2>${branch(null)}`;
}
export function entryPage({ look, files }: PageSetup, entry: ArchiveEntry, comments: readonly ArchiveComment[], place?: string): string {
  const inside = files("../../");
  return page(look, {
    title: entry.title || "Sin título", up: "../", crumbs: ["Entradas"],
    body: `${line(entry.author, date(entry.at), place, entry.likes ? `${entry.likes} me gusta` : "")}${entry.cover ? pictureHtml(inside, entry.cover, "", "portada") : ""}${bodyHtml(entry.body, inside, entry.votes)}${tags(entry.tags)}${commentsHtml(comments)}`,
  });
}
export const draftPage = ({ look, files }: PageSetup, draft: ArchiveDraft): string =>
  page(look, { title: draft.title || "Sin título", up: "../", crumbs: ["Borradores"], body: line("Borrador", date(draft.at)) + bodyHtml(draft.body, files("../../")) });

export function wikiHtml({ look, files }: PageSetup, item: ArchiveWikiPage, categories: ArchiveLists["wikiCategories"], comments: readonly ArchiveComment[]): string {
  const inside = files("../../"), path = wikiCategoryPath(categories, item.categoryId).map((category) => category.name);
  const box = item.infobox.length ? `<table>${item.infobox.map((row) => `<tr><th>${esc(row.label)}</th><td>${esc(row.value)}</td></tr>`).join("")}</table>` : "";
  return page(look, {
    title: item.title, up: "../", crumbs: ["Wiki", ...path],
    body: `${line(item.author, date(item.at), item.status !== "approved" && "Sin publicar")}${item.cover ? pictureHtml(inside, item.cover, "", "portada") : ""}${item.summary ? `<p><em>${esc(item.summary)}</em></p>` : ""}${box}${bodyHtml(item.body, inside)}${tags(item.tags)}${commentsHtml(comments)}`,
  });
}
function sectionHtml(section: MaskSection, files: PageFiles) {
  const body = [
    section.text && paragraphs(section.text),
    section.fields?.length && `<table>${section.fields.map((field) => `<tr><th>${esc(field.label)}</th><td>${esc(field.value)}</td></tr>`).join("")}</table>`,
    section.stats?.map((stat) => `<p>${esc(stat.label)} <span class="dato">${stat.value} de ${stat.max}</span></p><div class="barra"><i style="width:${Math.round((stat.value / stat.max) * 100)}%"></i></div>`).join(""),
    section.tags?.length && tags(section.tags),
    section.images?.length && `<div class="galeria">${section.images.map((image) => pictureHtml(files, image)).join("")}</div>`,
  ].filter(Boolean).join("");
  return body && `<h2>${esc(section.title)}</h2>${body}`;
}
export function maskPage({ look, files }: PageSetup, mask: ArchiveMask): string {
  const inside = files("../../");
  return page(look, {
    title: mask.name, up: "../", crumbs: ["Máscaras"],
    body: `${mask.cover ? pictureHtml(inside, mask.cover, "", "portada") : ""}${mask.avatar ? pictureHtml(inside, mask.avatar, mask.name) : ""}${mask.tagline ? `<p><em>${esc(mask.tagline)}</em></p>` : ""}${line(mask.author)}${mask.sections.map((section) => sectionHtml(section, inside)).join("")}`,
  });
}

const speaker = (message: ArchiveMessage) => message.mask?.name || message.author;
const inkFor = (message: ArchiveMessage) => (message.mask && validHex(message.mask.color) ? ` style="border-bottom:2px solid ${message.mask.color};align-self:flex-start"` : "");
const contentHtml = (message: ArchiveMessage, files: PageFiles) => warned(message.rating, openContent(message, files));
function openContent(message: ArchiveMessage, files: PageFiles) {
  if (message.file) return fileHtml(files, message.file.ref, message.file.name, message.file.mime);
  const doc = message.body ? decodeChat(message.body) : null;
  return doc ? `<p>${esc(doc.text).replace(/\n/g, "<br>")}</p>${blocksHtml(doc.blocks, files)}` : `<p>${richHtml(message.text)}</p>`;
}
/** Bubbles, with the day between them and the name when someone else starts to speak. */
function chatHtml(messages: readonly ArchiveMessage[], files: PageFiles) {
  return messages.map((message, index) => {
    const before = messages[index - 1];
    const day = message.at && (!before?.at || !sameDay(before.at, message.at)) ? `<p class="dia">${esc(date(message.at))}</p>` : "";
    const starts = !!day || !before || before.by !== message.by || speaker(before) !== speaker(message);
    const own = message.by === "me", kind = message.kind;
    const reactions = Object.entries(message.reactions ?? {}).map(([emoji, count]) => `${emoji} ${count}`).join("  ");
    const quote = message.replyTo ? `<div class="cita"><b>${esc(message.replyTo.authorName)}</b> ${esc(message.replyTo.preview)}</div>` : "";
    const foot = [hour(message.at), message.editedAt && "editado", reactions].filter(Boolean).map(esc).join(" · ");
    return `${day}<div class="m${own ? " yo" : ""}" data-item>${starts ? `<div class="quien"${inkFor(message)}>${esc(speaker(message))}</div>` : ""}<div class="globo">${quote}${kind === "action" || kind === "narration" ? `<em>${contentHtml(message, files)}</em>` : contentHtml(message, files)}</div>${foot ? `<div class="pie">${foot}</div>` : ""}</div>`;
  }).join("\n");
}
/** A roleplay Channel is read as a book: the voices, what happens between them, and the asides in small print. */
function storyHtml(messages: readonly ArchiveMessage[], files: PageFiles) {
  let voice = "";
  const turns = messages.map((message) => {
    const { kind } = message, name = speaker(message);
    if (kind === "system") return "";
    if (kind === "ooc") return `<div class="fuera" data-item>${esc(message.author)}: ${richHtml(message.text)}</div>`;
    if (kind === "roll") return `<div class="tirada" data-item>${esc(name)}: ${esc(message.text)}</div>`;
    if (kind === "narration") {
      voice = "";
      return `<div class="narra" data-item>${paragraphs(message.text)}</div>`;
    }
    const heading = voice === name ? "" : `<div class="voz"${inkFor(message)}>${esc(name)}</div>`;
    voice = name;
    const said = message.file || message.body || message.rating ? contentHtml(message, files) : paragraphs(message.text);
    return `<div data-item>${heading}${kind === "action" ? `<em>${said}</em>` : said}</div>`;
  });
  return `<article class="relato">${turns.join("\n")}</article>`;
}
export const chatFile = (folder: string, part: number) => `conversaciones/${folder}-${part}.html`;
export function chatPage({ look, files }: PageSetup, conversation: ArchiveConversation, messages: readonly ArchiveMessage[], part: number, parts: number, place?: string): string {
  const to = (next: number, label: string) => `<a href="${conversation.folder}-${next}.html">${label}</a>`;
  const steps = parts > 1 ? `<div class="pasos"><span>${part > 1 ? to(part - 1, "← Antes") : ""}</span><span class="dato">${part} de ${parts}</span><span>${part < parts ? to(part + 1, "Después →") : ""}</span></div>` : "";
  const inside = files("../../");
  return page(look, {
    title: conversation.name, up: "../", crumbs: [conversation.kind === "channel" ? "Canales" : "Chats", ...(place ? [place] : [])], search: true,
    body: `${conversation.mine ? line("Solo lo que escribiste tú en este Canal.") : ""}${part === 1 && !conversation.complete ? line("Falta la parte más antigua: no se pudo leer al hacer la copia.") : ""}${conversation.roleplay ? storyHtml(messages, inside) : chatHtml(messages, inside)}${steps}`,
  });
}

export interface IndexContent { manifest: ArchiveManifest; lists: ArchiveLists; account: ArchiveAccount | null; conversations: readonly ArchiveConversation[] }
export function indexPage({ look, files }: PageSetup, { manifest, lists, account, conversations }: IndexContent): string {
  const inside = files("../"), space = manifest.target === "space" || manifest.target === "channel" || manifest.target === "wiki" ? lists.spaces[0] : undefined;
  const item = (href: string, title: string, detail: string) => `<li data-item><a href="${href}"><b>${esc(title || "Sin título")}</b><span class="dato">${esc(detail)}</span></a></li>`;
  const block = (title: string, items: string[]) => (items.length ? `<h2>${title}</h2><ul class="lista">${items.join("")}</ul>` : "");
  const talks = (channel: boolean) => conversations.filter((conversation) => (conversation.kind === "channel") === channel && conversation.messages > 0)
    .map((conversation) => item(chatFile(conversation.folder, 1), conversation.name, several(conversation.messages, "mensaje", "mensajes")));
  const about = account
    ? `${account.card?.photo ? pictureHtml(inside, account.card.photo, account.name) : ""}<h2>${esc(account.name)}</h2>${paragraphs(account.bio)}${line(account.interests)}${(account.card?.links ?? []).map((link) => `<p>${outside(link.url, esc(link.label))}</p>`).join("")}${block("Tus Entornos", account.spaces.map((place) => `<li data-item class="caja"><b>${esc(place.name)}</b> <span class="dato">${esc(place.as)}</span></li>`))}`
    : space
      ? `${space.cover ? pictureHtml(inside, space.cover, "", "portada") : ""}${space.tagline ? `<p><em>${esc(space.tagline)}</em></p>` : ""}${paragraphs(space.description)}${space.whole && space.rules.length ? `<h2>Normas</h2><ol>${space.rules.map((rule) => `<li>${esc(rule)}</li>`).join("")}</ol>` : ""}`
      : "";
  return page(look, {
    title: manifest.title, up: "", search: true,
    body: [
      line(`Copia del ${date(manifest.createdAt)}`), about,
      block("Canales", talks(true)), block("Chats", talks(false)),
      block("Entradas", lists.entries.map((entry, index) => item(`entradas/${index + 1}.html`, entry.title, [entry.author, date(entry.at)].filter(Boolean).join(" · ")))),
      block("Wiki", lists.wikiPages.map((row, index) => item(`wiki/${index + 1}.html`, row.title, row.summary || row.author))),
      block("Máscaras", lists.masks.map((mask, index) => item(`mascaras/${index + 1}.html`, mask.name, mask.tagline || mask.author))),
      block("Borradores", lists.drafts.map((draft, index) => item(`borradores/${index + 1}.html`, draft.title, date(draft.at)))),
      block("Miembros", lists.members.map((member) => `<li data-item class="caja"><b>${esc(member.name)}</b> <span class="dato">${esc(member.roles.join(", "))}</span></li>`)),
      manifest.leftOut.length ? `<h2>Lo que no está</h2><ul>${manifest.leftOut.map((text) => `<li>${esc(text)}</li>`).join("")}</ul>` : "",
    ].join(""),
  });
}
export const readme = (manifest: ArchiveManifest) => `${manifest.title}
Copia hecha con Nhur el ${date(manifest.createdAt)}.

PARA LEERLA
Descomprime el archivo y abre para-leer/index.html. Funciona sin conexión y se puede imprimir.

QUÉ HAY
para-leer/  Páginas para leer en cualquier navegador.
datos/      Lo mismo como datos (${manifest.format}), para otros programas y para volver a traerlo a Nhur.
archivos/   Las imágenes, los audios y los documentos.

LO QUE NO ESTÁ
${manifest.leftOut.map((text) => `- ${text}`).join("\n")}

Dentro puede haber cosas escritas por otras personas. Cuida con quién la compartes.
`;
