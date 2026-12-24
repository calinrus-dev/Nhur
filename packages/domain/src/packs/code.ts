import { err, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { packLimits, readPack, type ReadOptions } from "./check";
import type { PackContent } from "./types";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function toText(bytes: ArrayLike<number>): string {
  let result = "";
  for (let at = 0; at < bytes.length; at += 3) {
    const left = bytes.length - at, group = (bytes[at] << 16) | ((bytes[at + 1] ?? 0) << 8) | (bytes[at + 2] ?? 0);
    for (let part = 0; part < Math.min(4, left + 1); part++) result += alphabet[(group >> (18 - part * 6)) & 63];
  }
  return result;
}
function fromText(code: string): Uint8Array {
  const bytes = new Uint8Array(Math.floor((code.length * 3) / 4));
  let group = 0, bits = 0, at = 0;
  for (const letter of code) {
    group = ((group << 6) | alphabet.indexOf(letter)) & 0xffff;
    bits += 6;
    if (bits >= 8) bytes[at++] = (group >> (bits -= 8)) & 255;
  }
  return bytes;
}

// Repeated text is written once: a code that has to fit in a message or in an Entry takes about half the room.
const REACH = 4096, SHORTEST = 3, LONGEST = 18, TRIES = 24;
function squeeze(bytes: Uint8Array): number[] {
  const out: number[] = [], seen = new Map<number, number[]>();
  const keyAt = (at: number) => (bytes[at] << 16) | (bytes[at + 1] << 8) | bytes[at + 2];
  let flags = 0, slot = 8;
  for (let at = 0; at < bytes.length; ) {
    if (slot === 8) {
      flags = out.push(0) - 1;
      slot = 0;
    }
    let length = 0, back = 0;
    const places = at + SHORTEST <= bytes.length ? (seen.get(keyAt(at)) ?? []) : [];
    for (let index = places.length - 1; index >= Math.max(0, places.length - TRIES) && at - places[index] <= REACH; index--) {
      let same = SHORTEST;
      while (same < LONGEST && at + same < bytes.length && bytes[places[index] + same] === bytes[at + same]) same++;
      if (same > length) [length, back] = [same, at - places[index]];
    }
    if (length) {
      out[flags] |= 1 << slot;
      out.push((back - 1) >> 4, (((back - 1) & 15) << 4) | (length - SHORTEST));
    } else out.push(bytes[at]);
    slot++;
    for (const end = at + (length || 1); at < end; at++) {
      if (at + SHORTEST > bytes.length) continue;
      const key = keyAt(at), known = seen.get(key);
      if (known) known.push(at);
      else seen.set(key, [at]);
    }
  }
  return out;
}
/** Null when it is not something `squeeze` made, or when it would grow past `maximum`. */
function expand(bytes: Uint8Array, maximum: number): number[] | null {
  const out: number[] = [];
  for (let at = 0; at < bytes.length; ) {
    const flags = bytes[at++];
    for (let slot = 0; slot < 8 && at < bytes.length; slot++) {
      if (!(flags & (1 << slot))) out.push(bytes[at++]);
      else {
        if (at + 1 >= bytes.length) return null;
        const back = ((bytes[at] << 4) | (bytes[at + 1] >> 4)) + 1, length = (bytes[at + 1] & 15) + SHORTEST;
        at += 2;
        if (back > out.length) return null;
        for (let copied = 0; copied < length; copied++) out.push(out[out.length - back]);
      }
      if (out.length > maximum) return null;
    }
  }
  return out;
}
const utf8 = (bytes: readonly number[]) => decodeURIComponent(bytes.map((byte) => `%${byte.toString(16).padStart(2, "0")}`).join(""));

const mark = "nhur-pack:1:";
export const hasPackCode = (text: string) => text.includes("nhur-pack:");
const written = ({ title, description, cover, author, pieces }: PackContent): PackContent => ({ title, description, cover, author, pieces });
/** Text that anybody can paste. Read the pack for others first: its private pictures would not open. */
export const encodePack = (pack: PackContent) => mark + toText(squeeze(new TextEncoder().encode(JSON.stringify(written(pack)))));

const tooLarge = (what: string) => err(new ValidationFailure(`${what} es demasiado grande para ser un pack.`));
const unreadable = () => err(new ValidationFailure("Esto no es un pack de Nhur, o está incompleto. Cópialo entero y prueba otra vez."));
function parsed(json: string, options: ReadOptions): Result<PackContent, Failure> {
  try {
    return readPack(JSON.parse(json), options);
  } catch {
    return unreadable();
  }
}
/** Reads a code from anywhere in a text. Everything in it is taken as hostile until it has been checked. */
export function decodePack(text: string, options: ReadOptions): Result<PackContent, Failure> {
  if (text.length > packLimits.file) return tooLarge("Este código");
  const code = /nhur-pack:1:([\w-]+)/.exec(text)?.[1];
  const bytes = code ? expand(fromText(code), packLimits.file) : null;
  if (!bytes) return /nhur-pack:(?!1:)\d+:/.test(text) ? err(new ValidationFailure("Este pack se hizo con una versión más nueva de Nhur. Actualiza la aplicación.")) : unreadable();
  try {
    return parsed(utf8(bytes), options);
  } catch {
    return unreadable();
  }
}

/** Contents of a `.nhur` file. */
export const packFile = (pack: PackContent) => JSON.stringify({ nhur: "pack", version: 1, ...written(pack) }, null, 1);
export function readPackFile(content: string, options: ReadOptions): Result<PackContent, Failure> {
  if (content.length > packLimits.file) return tooLarge("Este fichero");
  if (hasPackCode(content.slice(0, 200))) return decodePack(content, options);
  return /"nhur"\s*:\s*"pack"/.test(content) ? parsed(content, options) : unreadable();
}
