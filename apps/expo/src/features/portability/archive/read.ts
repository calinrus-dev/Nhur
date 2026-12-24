import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { archiveLimits, emptyLists, listFolders, MANIFEST_PATH, readManifest, readRows, type ArchiveContents, type ArchiveListName } from "@nhur/domain";
import { strFromU8 } from "fflate";
import { keepBytes } from "./files";
import { fileKind } from "./kinds";
import { breathe } from "./write";
import { openZip, type OpenedZip, type PackedFile } from "./zip";

const damaged = () => err(new ValidationFailure("La copia está dañada o incompleta."));
async function readJson(zip: OpenedZip, path: string): Promise<Result<unknown, Failure>> {
  const bytes = await zip.read(path);
  if (!bytes.ok) return bytes;
  try {
    return ok(JSON.parse(strFromU8(bytes.value)));
  } catch {
    return damaged();
  }
}
const partsOf = (zip: OpenedZip, folder: string) => [...zip.entries.keys()].filter((path) => path.startsWith(`datos/${folder}/`) && path.endsWith(".json")).sort();

export interface OpenedArchive { zip: OpenedZip; contents: ArchiveContents; /** Rows with something that Nhur does not accept. */ rejected: number }
/** Opens a file that may come from anyone. Nothing in it is trusted until its size, its paths, its version and its fields are checked. */
export async function openArchive(file: PackedFile, signal: AbortSignal): Promise<Result<OpenedArchive, Failure>> {
  const zip = await openZip(file);
  if (!zip.ok) return zip;
  const index = await readJson(zip.value, MANIFEST_PATH);
  if (!index.ok) return index;
  const manifest = readManifest(index.value);
  if (!manifest.ok) return manifest;
  const lists = emptyLists();
  let rejected = 0;
  const fill = async <K extends ArchiveListName>(list: K): Promise<Failure | null> => {
    for (const path of partsOf(zip.value, listFolders[list])) {
      await breathe(signal);
      const value = await readJson(zip.value, path);
      if (!value.ok) return value.error;
      const read = readRows(list, value.value);
      if (!read.ok) return read.error;
      rejected += read.value.rejected;
      lists[list] = [...lists[list], ...read.value.rows] as (typeof lists)[K];
      if (lists[list].length > archiveLimits.list) return new ValidationFailure("La copia tiene demasiadas cosas para traerlas de una vez.");
    }
    return null;
  };
  for (const list of Object.keys(lists) as ArchiveListName[]) {
    const problem = await fill(list);
    if (problem) return err(problem);
  }
  return ok({ zip: zip.value, contents: { manifest: manifest.value, lists }, rejected });
}

export interface ArchiveCheck { entries: number; wiki: number; masks: number; messages: number; files: number; problems: string[] }
/** Opens a finished copy as a stranger would and counts what is inside against what its index says. */
export async function checkArchive(file: PackedFile, signal: AbortSignal, onProgress: (ratio: number) => void): Promise<Result<ArchiveCheck, Failure>> {
  const opened = await openArchive(file, signal);
  if (!opened.ok) return opened;
  const { zip, contents: { manifest, lists }, rejected } = opened.value, { counts } = manifest, problems: string[] = [];
  const expect = (label: string, found: number, said: number) => {
    if (found !== said) problems.push(`${label}: hay ${found.toLocaleString("es-ES")} de ${said.toLocaleString("es-ES")}.`);
  };
  if (rejected) problems.push(`${rejected.toLocaleString("es-ES")} elementos no se pueden volver a traer a Nhur, aunque se pueden leer.`);
  else for (const [label, list] of [["Entradas", "entries"], ["Wiki", "wikiPages"], ["Máscaras", "masks"], ["Canales", "channels"], ["Comentarios", "comments"], ["Borradores", "drafts"]] as const)
    expect(label, lists[list].length, counts[list]);
  const talks = partsOf(zip, "mensajes"), stored = Object.values(manifest.files), pages = [...zip.entries.keys()].filter((path) => path.startsWith("para-leer/") || path === "LEEME.txt");
  const steps = talks.length + stored.length + pages.length;
  let done = 0, messages = 0, files = 0, unread = 0;
  const step = async () => {
    if (done++ % 10 === 0) {
      onProgress(done / Math.max(1, steps));
      await breathe(signal);
    }
  };
  for (const path of talks) {
    await step();
    const part = await readJson(zip, path);
    if (part.ok && Array.isArray(part.value)) messages += part.value.length;
  }
  for (const { path, size } of stored) {
    await step();
    const bytes = await zip.read(path);
    if (bytes.ok && bytes.value.length === size) files++;
  }
  for (const path of pages) {
    await step();
    if (!(await zip.read(path)).ok) unread++;
  }
  expect("Mensajes", messages, counts.messages);
  expect("Archivos", files, counts.files);
  if (unread || !zip.entries.has("para-leer/index.html")) problems.push("Hay páginas que no se abren.");
  return ok({ entries: lists.entries.length, wiki: lists.wikiPages.length, masks: lists.masks.length, messages, files, problems });
}

const allowed = /^(?:image|audio)\/|^application\/(?:pdf|zip)$|^text\/plain$/;
/** Copies the files of the archive to this device, with the new names that the data already uses. */
export async function keepFiles(ownerId: string, { zip, contents }: OpenedArchive, wanted: ReadonlyMap<string, string>, signal: AbortSignal, onProgress: (ratio: number) => void): Promise<Result<null, Failure>> {
  let done = 0;
  for (const [old, ref] of wanted) {
    await breathe(signal);
    onProgress(done++ / wanted.size);
    const file = contents.manifest.files[old], bytes = await zip.read(file.path);
    if (!bytes.ok) return bytes;
    const { mime } = fileKind(bytes.value, file.mime);
    await keepBytes(ownerId, ref.slice("local:".length), bytes.value, allowed.test(mime) ? mime : "application/octet-stream");
  }
  return ok(null);
}
