import { Inflate, strToU8, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { archiveLimits, checkIndex, type ArchiveIndexEntry } from "@nhur/domain";

/** File open to read any part of it, without loading it whole. */
export interface PackedFile { name: string; size: number; read: (offset: number, length: number) => Promise<Uint8Array>; close: () => void }

/** Writes a zip piece by piece. Each file is finished before the next one starts. */
export class ZipWriter {
  size = 0;
  files = 0;
  /** Total once opened. */
  content = 0;
  private failure: Error | null = null;
  private zip: Zip;
  constructor(private write: (chunk: Uint8Array) => void) {
    this.zip = new Zip((error, chunk) => {
      if (error) this.failure = error;
      else {
        this.size += chunk.length;
        this.write(chunk);
      }
    });
  }
  /** Whether one more file of this size still leaves a copy that Nhur can open. */
  fits(bytes: number) {
    return this.files < archiveLimits.files - 50 && this.size + bytes < archiveLimits.packed * 0.95 && this.content + bytes < archiveLimits.unpacked * 0.95;
  }
  add(path: string, data: Uint8Array | string, packed = true) {
    const bytes = typeof data === "string" ? strToU8(data) : data;
    const file = packed ? new ZipDeflate(path, { level: 6 }) : new ZipPassThrough(path);
    this.zip.add(file);
    file.push(bytes, true);
    this.files++;
    this.content += bytes.length;
    if (this.failure) throw this.failure;
  }
  end() {
    this.zip.end();
    if (this.failure) throw this.failure;
  }
}

let table: Uint32Array | undefined;
export function crc32(bytes: Uint8Array): number {
  table ??= Uint32Array.from({ length: 256 }, (_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
    return value;
  });
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index++) crc = table[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const no = (message: string) => err(new ValidationFailure(message));
const damaged = "La copia está dañada o incompleta.";
interface ZipEntry extends ArchiveIndexEntry { offset: number; method: number; crc: number }
export interface OpenedZip {
  entries: ReadonlyMap<string, ArchiveIndexEntry>;
  /** Opens one file and checks that it is whole. */
  read: (path: string) => Promise<Result<Uint8Array, Failure>>;
}
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const END = 22, ENTRY = 46, LOCAL = 30;

const STEP = 16 * 1024;
/** Opens a file in small steps and stops as soon as it passes the size that the index declared. */
function inflate(packed: Uint8Array, size: number): Uint8Array {
  const data = new Uint8Array(size), stream = new Inflate();
  let at = 0;
  stream.ondata = (chunk) => {
    // `set` throws when it does not fit, and that ends the reading.
    data.set(chunk, at);
    at += chunk.length;
  };
  for (let from = 0; from < packed.length; from += STEP) stream.push(packed.subarray(from, from + STEP), from + STEP >= packed.length);
  return data.subarray(0, at);
}

/** Reads the index of a zip and checks it before opening anything. */
export async function openZip(file: PackedFile): Promise<Result<OpenedZip, Failure>> {
  if (file.size > archiveLimits.packed) return checkIndex([], file.size) as Result<never, Failure>;
  if (file.size < END) return no("Este archivo no es una copia de Nhur.");
  const tail = await file.read(Math.max(0, file.size - END - 0xffff), Math.min(file.size, END + 0xffff)), ending = view(tail);
  let at = tail.length - END;
  while (at >= 0 && !(ending.getUint32(at, true) === 0x06054b50 && at + END + ending.getUint16(at + 20, true) === tail.length)) at--;
  if (at < 0) return no("Este archivo no es una copia de Nhur.");
  const count = ending.getUint16(at + 10, true), length = ending.getUint32(at + 12, true), start = ending.getUint32(at + 16, true);
  if (count > archiveLimits.files) return no("La copia tiene demasiados ficheros dentro.");
  if (start + length > file.size || length > count * (ENTRY + 1024)) return no(damaged);
  const bytes = await file.read(start, length), index = view(bytes), found: ZipEntry[] = [];
  let from = 0;
  for (let read = 0; read < count; read++) {
    if (from + ENTRY > bytes.length || index.getUint32(from, true) !== 0x02014b50) return no(damaged);
    const nameLength = index.getUint16(from + 28, true), next = from + ENTRY + nameLength + index.getUint16(from + 30, true) + index.getUint16(from + 32, true);
    if (next > bytes.length) return no(damaged);
    const path = String.fromCharCode(...bytes.subarray(from + ENTRY, from + ENTRY + Math.min(nameLength, archiveLimits.path + 1)));
    const entry: ZipEntry = {
      path, method: index.getUint16(from + 10, true), crc: index.getUint32(from + 16, true), packed: index.getUint32(from + 20, true), size: index.getUint32(from + 24, true), offset: index.getUint32(from + 42, true),
    };
    const link = (index.getUint32(from + 38, true) >>> 16 & 0xf000) === 0xa000, locked = !!(index.getUint16(from + 8, true) & 1);
    if (link || locked || (entry.method !== 0 && entry.method !== 8) || entry.offset + entry.packed > file.size) return no("La copia usa algo que Nhur no abre: contraseña, enlaces u otro tipo de compresión.");
    from = next;
    // Whoever packs the folder again by hand also gets the folders as entries.
    if (path.endsWith("/") && entry.size === 0) continue;
    found.push(entry);
  }
  const checked = checkIndex(found, file.size);
  if (!checked.ok) return checked;
  const entries = new Map(found.map((entry) => [entry.path, entry]));
  return ok({
    entries,
    read: async (path) => {
      const entry = entries.get(path);
      if (!entry) return no(damaged);
      const head = await file.read(entry.offset, LOCAL);
      if (head.length < LOCAL || view(head).getUint32(0, true) !== 0x04034b50) return no(damaged);
      const packed = await file.read(entry.offset + LOCAL + view(head).getUint16(26, true) + view(head).getUint16(28, true), entry.packed);
      if (packed.length !== entry.packed) return no(damaged);
      try {
        const data = entry.method === 0 ? packed : inflate(packed, entry.size);
        return data.length === entry.size && crc32(data) === entry.crc ? ok(data) : no(damaged);
      } catch {
        return no(damaged);
      }
    },
  });
}
