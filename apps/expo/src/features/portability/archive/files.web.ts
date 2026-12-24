import * as DocumentPicker from "expo-document-picker";
import { MEDIA_LIMIT } from "@nhur/domain";
import { loadLocalMedia, releaseLocalMedia, saveLocalMedia } from "@/data/media/local-media";
import { resolveRemoteMedia } from "@/data/media/remote-media";
import type { FileSink } from "./files";
import type { PackedFile } from "./zip";

const openPacked = (blob: Blob, name: string): PackedFile => ({
  name,
  size: blob.size,
  read: async (offset, length) => new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer()),
  close: () => {},
});
const PART = 8 * 1024 * 1024;
/** The browser keeps the finished parts outside the memory of the page. */
export function createSink(name: string): FileSink {
  let parts: Blob[] = [], chunks: Uint8Array<ArrayBuffer>[] = [], waiting = 0;
  const flush = () => {
    if (chunks.length) parts.push(new Blob(chunks));
    chunks = [];
    waiting = 0;
  };
  const clear = () => {
    parts = [];
    chunks = [];
  };
  return {
    write: (chunk) => {
      chunks.push(new Uint8Array(chunk));
      waiting += chunk.length;
      if (waiting > PART) flush();
    },
    discard: clear,
    finish: async () => {
      flush();
      const blob = new Blob(parts, { type: "application/zip" });
      clear();
      return {
        ...openPacked(blob, name),
        save: async () => {
          const link = document.createElement("a"), url = URL.createObjectURL(blob);
          link.href = url;
          link.download = name;
          link.click();
          // Safari reads the address after the click has ended.
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
          return true;
        },
        discard: () => {},
      };
    },
  };
}
export async function pickArchive(): Promise<PackedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ["application/zip", "application/x-zip-compressed", ".zip"], base64: false });
  if (result.canceled) return null;
  const { file, uri, name } = result.assets[0];
  return openPacked(file ?? (await (await fetch(uri)).blob()), name);
}
export async function mediaBytes(ownerId: string, id: string, online: boolean, signal: AbortSignal): Promise<Uint8Array | null> {
  const local = await loadLocalMedia(ownerId, id).catch(() => null);
  const address = local ?? (online ? await resolveRemoteMedia(`media:${id}`) : null);
  if (!address) return null;
  try {
    const response = await fetch(address, { signal });
    const bytes = response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
    return bytes && bytes.length <= MEDIA_LIMIT ? bytes : null;
  } finally {
    if (local) releaseLocalMedia(local);
  }
}
export async function keepBytes(ownerId: string, id: string, bytes: Uint8Array, mime: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
  try {
    await saveLocalMedia(ownerId, id, url);
  } finally {
    URL.revokeObjectURL(url);
  }
}
