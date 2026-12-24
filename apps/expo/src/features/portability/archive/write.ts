import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync } from "expo-crypto";
import { CacheFailure, err, ok, type Failure, type Result } from "@nhur/core";
import {
  ARCHIVE_FORMAT, ARCHIVE_PART, archiveMessage, archivePeople, collectArchive, filesNamed, listFolders, MANIFEST_PATH, partPath,
  type ArchiveConversation, type ArchiveFile, type ArchiveListName, type ArchiveManifest, type ArchiveMessage, type ExportOptions, type ExportTarget, type SocialMessage, type SocialState,
} from "@nhur/domain";
import type { PageFiles } from "./blocks-html";
import { createSink, mediaBytes, type FileSink, type ReadyFile } from "./files";
import { pageLook, SEARCH_SCRIPT } from "./html";
import { fileKind } from "./kinds";
import { chatFile, chatPage, draftPage, entryPage, indexPage, maskPage, readme, wikiHtml, type PageSetup } from "./pages";
import { ZipWriter } from "./zip";

export interface ArchiveProgress { label: string; /** From 0 to 1, or null while there is no telling. */ ratio: number | null }
export interface HistoryRead { messages: readonly SocialMessage[]; complete: boolean }
export interface ArchiveJob {
  state: SocialState;
  target: ExportTarget;
  options: ExportOptions;
  /** There is a server to ask for the files that are not here. */
  online: boolean;
  read: (conversationId: string, onCount: (messages: number) => void) => Promise<HistoryRead>;
  onProgress: (progress: ArchiveProgress) => void;
  signal: AbortSignal;
}
export interface MadeArchive { file: ReadyFile; manifest: ArchiveManifest }

export const stopped = () => Object.assign(new Error("Cancelado."), { name: "AbortError" });
/** Lets the screen draw between two pieces of work. */
export async function breathe(signal: AbortSignal) {
  await new Promise((next) => setTimeout(next, 0));
  if (signal.aborted) throw stopped();
}
const slug = (title: string) => title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "copia";
const json = (value: unknown) => JSON.stringify(value, null, 1);
const count = (total: number, one: string, many: string) => `${total.toLocaleString("es-ES")} ${total === 1 ? one : many}`;

/** Makes the copy, one piece at a time. Rejects only with `AbortError`; anything else comes back as a failure. */
export async function makeArchive(job: ArchiveJob): Promise<Result<MadeArchive, Failure>> {
  const name = `nhur-${slug(titleFor(job))}-${new Date().toISOString().slice(0, 10)}.zip`;
  let sink: FileSink | null = null;
  try {
    sink = createSink(name);
    return await write(job, sink);
  } catch (reason) {
    sink?.discard();
    if (job.signal.aborted) throw stopped();
    return err(new CacheFailure(reason instanceof Error && /space|quota|ENOSPC/i.test(reason.message) ? "No queda sitio en el dispositivo para la copia. Prueba sin imágenes." : "No se ha podido hacer la copia. Vuelve a intentarlo."));
  }
}
const titleFor = ({ state, target }: ArchiveJob) =>
  target.kind === "account" ? state.profile.name : target.kind === "channel" ? state.channels.find((item) => item.id === target.id)?.name ?? "canal"
    : target.kind === "space" || target.kind === "wiki" ? `${target.kind === "wiki" ? "wiki " : ""}${state.spaces.find((item) => item.id === target.id)?.name ?? "entorno"}` : target.kind === "chat" ? "chat"
      : target.kind === "mask" ? state.masks?.find((item) => item.id === target.id)?.name ?? "mascara" : state.entries.find((item) => item.id === target.id)?.title ?? "entrada";

async function write({ state, target, options, online, read, onProgress, signal }: ArchiveJob, sink: FileSink): Promise<Result<MadeArchive, Failure>> {
  const now = Date.now(), people = archivePeople(state, options.names);
  const collected = collectArchive(state, target, options, people);
  if (!collected.ok) {
    sink.discard();
    return collected;
  }
  const { lists, account, rights } = collected.value;
  const zip = new ZipWriter(sink.write), stored: Record<string, ArchiveFile> = {}, absent = new Set<string>();
  let tooLarge = false;

  const bring = async (ids: readonly string[], mimes: ReadonlyMap<string, string> = new Map(), onFile?: (done: number) => void) => {
    if (!options.media) return;
    for (const [index, id] of ids.entries()) {
      if (stored[id] || absent.has(id)) continue;
      onFile?.(index);
      await breathe(signal);
      const bytes = await mediaBytes(state.ownerId, id, online, signal).catch(() => null);
      if (signal.aborted) throw stopped();
      if (!bytes || !zip.fits(bytes.length)) {
        tooLarge ||= !!bytes;
        absent.add(id);
        continue;
      }
      const { mime, extension } = fileKind(bytes, mimes.get(id)), path = `archivos/${id}.${extension}`;
      zip.add(path, bytes, false);
      stored[id] = { path, mime, size: bytes.length };
    }
  };
  const files = (up: string): PageFiles => ({
    up,
    find: (ref) => {
      const id = typeof ref === "string" ? /^(?:local|media):([a-f0-9-]{36})$/i.exec(ref)?.[1].toLowerCase() : undefined;
      return (id && stored[id]) || null;
    },
  });

  const spaceLook = state.spaces.find((space) => space.id === rights.spaceId)?.presentation, channelLook = state.channels.find((channel) => channel.id === rights.channelId);
  const theme = rights.spaceId ? { ...(spaceLook?.customColor ? { accent: spaceLook.customColor } : {}), ...spaceLook?.theme, ...channelLook?.theme } : state.profile.card?.theme;
  const setup: PageSetup = { look: pageLook(theme, await digestStringAsync(CryptoDigestAlgorithm.SHA256, SEARCH_SCRIPT, { encoding: CryptoEncoding.BASE64 })), files };

  const named = filesNamed(JSON.stringify([lists, account]));
  await bring(named, undefined, (done) => onProgress({ label: "Guardando imágenes", ratio: done / named.length }));
  onProgress({ label: "Escribiendo", ratio: null });
  for (const list of Object.keys(lists) as ArchiveListName[]) {
    const rows = lists[list];
    for (let from = 0; from < rows.length; from += ARCHIVE_PART) {
      await breathe(signal);
      zip.add(partPath(listFolders[list], from / ARCHIVE_PART + 1), json(rows.slice(from, from + ARCHIVE_PART)));
    }
  }
  if (account) zip.add(partPath("cuenta", 1), json([account]));
  const places = new Map(state.spaces.map((space) => [space.id, space.name]));
  const pages = async <Row>(folder: string, rows: readonly Row[], draw: (row: Row) => string) => {
    for (const [index, row] of rows.entries()) {
      if (index % 20 === 0) await breathe(signal);
      // Beyond this many, the data still has them all.
      if (!zip.fits(1024 * 1024)) return void (tooLarge = true);
      zip.add(`para-leer/${folder}/${index + 1}.html`, draw(row));
    }
  };
  const about = groupComments(lists.comments);
  await pages("entradas", lists.entries, (entry) => entryPage(setup, entry, about.get(entry.id) ?? [], entry.spaceId ? places.get(entry.spaceId) : undefined));
  await pages("wiki", lists.wikiPages, (row) => wikiHtml(setup, row, lists.wikiCategories, about.get(row.id) ?? []));
  await pages("mascaras", lists.masks, (mask) => maskPage(setup, mask));
  await pages("borradores", lists.drafts, (draft) => draftPage(setup, draft));

  const conversations: ArchiveConversation[] = [];
  const talks = collected.value.conversations;
  for (const [index, { source, ...talk }] of talks.entries()) {
    const step = (label: string, part: number) => onProgress({ label, ratio: (index + part) / talks.length });
    step(`Leyendo «${talk.name}»`, 0);
    const { messages, complete } = await read(source, (total) => onProgress({ label: `Leyendo «${talk.name}» · ${count(total, "mensaje", "mensajes")}`, ratio: talks.length > 1 ? index / talks.length : null }));
    if (signal.aborted) throw stopped();
    const rows: ArchiveMessage[] = [];
    for (let from = 0; from < messages.length; from += ARCHIVE_PART) {
      await breathe(signal);
      for (const message of messages.slice(from, from + ARCHIVE_PART)) {
        const row = archiveMessage(state, message, talk.mine ? { ...options, scope: "mine" } : options, people, now);
        if (row) rows.push(row);
      }
    }
    const conversation: ArchiveConversation = { ...talk, messages: rows.length, complete }, parts = Math.ceil(rows.length / ARCHIVE_PART);
    conversations.push(conversation);
    for (let part = 1; part <= parts; part++) {
      const piece = rows.slice((part - 1) * ARCHIVE_PART, part * ARCHIVE_PART), text = json(piece);
      step(`Guardando «${talk.name}»`, part / (parts + 1));
      await bring(filesNamed(text), new Map(piece.flatMap((row) => (row.file ? [[row.file.ref.slice(6).toLowerCase(), row.file.mime] as const] : []))));
      await breathe(signal);
      zip.add(partPath(`mensajes/${talk.folder}`, part), text);
      zip.add("para-leer/" + chatFile(talk.folder, part), chatPage(setup, conversation, piece, part, parts, talk.spaceId ? places.get(talk.spaceId) : undefined));
    }
  }
  if (conversations.length) zip.add(partPath("conversaciones", 1), json(conversations));
  zip.add(partPath("personas", 1), json(people.list()));

  const unfinished = conversations.filter((conversation) => !conversation.complete).length;
  const manifest: ArchiveManifest = {
    format: ARCHIVE_FORMAT, createdAt: new Date(now).toISOString(), target: target.kind, title: rights.title, madeBy: { id: state.ownerId, name: state.profile.name }, options, files: stored,
    counts: {
      ...(Object.fromEntries((Object.keys(lists) as ArchiveListName[]).map((list) => [list, lists[list].length])) as Record<ArchiveListName, number>),
      conversations: conversations.length, messages: conversations.reduce((total, conversation) => total + conversation.messages, 0), files: Object.keys(stored).length,
    },
    leftOut: [
      ...collected.value.leftOut,
      ...(absent.size && !tooLarge ? [`${count(absent.size, "archivo que no está", "archivos que no están")} en este dispositivo ni se han podido bajar.`] : []),
      ...(tooLarge ? ["Parte de los archivos: la copia llegaba a 1 GB."] : []),
      ...(unfinished ? [`La parte más antigua de ${count(unfinished, "conversación", "conversaciones")}: no se pudo leer.`] : []),
    ],
  };
  onProgress({ label: "Terminando", ratio: 1 });
  await breathe(signal);
  zip.add("para-leer/index.html", indexPage(setup, { manifest, lists, account, conversations }));
  zip.add("LEEME.txt", readme(manifest));
  zip.add(MANIFEST_PATH, json(manifest));
  zip.end();
  return ok({ file: await sink.finish(), manifest });
}
function groupComments<Row extends { targetId: string }>(rows: readonly Row[]) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const group = groups.get(row.targetId);
    if (group) group.push(row);
    else groups.set(row.targetId, [row]);
  }
  return groups;
}
