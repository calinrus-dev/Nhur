import * as DocumentPicker from "expo-document-picker";
import { Directory, File, FileMode, Paths } from "expo-file-system";
import { Platform, Share } from "react-native";
import { MEDIA_LIMIT } from "@nhur/domain";
import { loadLocalMedia, saveLocalMedia } from "@/data/media/local-media";
import { resolveRemoteMedia } from "@/data/media/remote-media";
import type { PackedFile } from "./zip";

export interface ReadyFile extends PackedFile {
  /** Hands the file over. False when the person cancels. */
  save: () => Promise<boolean>;
  discard: () => void;
}
export interface FileSink { write: (chunk: Uint8Array) => void; finish: () => Promise<ReadyFile>; discard: () => void }

const CHUNK = 1024 * 1024;
const folder = () => new Directory(Paths.cache, "nhur-copias");
function openPacked(file: File, name: string): PackedFile {
  const handle = file.open(FileMode.ReadOnly), size = handle.size ?? file.size;
  let open = true;
  return {
    name,
    size,
    read: async (offset, length) => {
      handle.offset = offset;
      return handle.readBytes(length);
    },
    close: () => {
      if (open) handle.close();
      open = false;
    },
  };
}
/** Goes to disk as it is made. Only the last copy is kept, because it can be large. */
export function createSink(name: string): FileSink {
  const place = folder();
  if (place.exists) place.delete();
  place.create({ intermediates: true });
  const file = new File(place, name);
  file.create();
  const handle = file.open(FileMode.WriteOnly);
  let open = true;
  const close = () => {
    if (open) handle.close();
    open = false;
  };
  const remove = () => {
    close();
    if (file.exists) file.delete();
  };
  return {
    write: (chunk) => handle.writeBytes(chunk),
    discard: remove,
    finish: async () => {
      close();
      const packed = openPacked(file, name);
      return {
        ...packed,
        save: () => hand(file, name),
        discard: () => {
          packed.close();
          remove();
        },
      };
    },
  };
}
async function hand(file: File, name: string): Promise<boolean> {
  if (Platform.OS === "ios") return (await Share.share({ url: file.uri })).action !== Share.dismissedAction;
  let target: Directory;
  try {
    target = await Directory.pickDirectoryAsync();
  } catch {
    // Closing the system picker rejects.
    return false;
  }
  const saved = target.createFile(name, "application/zip"), from = file.open(FileMode.ReadOnly), to = saved.open(FileMode.WriteOnly);
  let complete = false;
  try {
    for (let left = from.size ?? 0; left > 0; left -= CHUNK) {
      to.writeBytes(from.readBytes(Math.min(CHUNK, left)));
      await new Promise((next) => setTimeout(next, 0));
    }
    complete = true;
  } finally {
    from.close();
    to.close();
    // Half a copy looks like a copy.
    if (!complete) saved.delete();
  }
  return true;
}
export async function pickArchive(): Promise<PackedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ["application/zip", "application/x-zip-compressed", "application/octet-stream"], copyToCacheDirectory: true });
  if (result.canceled) return null;
  return openPacked(new File(result.assets[0].uri), result.assets[0].name);
}

/** Bytes of a file of this device or of the server. Null when it is not within reach. */
export async function mediaBytes(ownerId: string, id: string, online: boolean, signal: AbortSignal): Promise<Uint8Array | null> {
  const local = await loadLocalMedia(ownerId, id).catch(() => null);
  if (local) return new File(local).bytes();
  const address = online ? await resolveRemoteMedia(`media:${id}`) : null;
  if (!address) return null;
  const response = await fetch(address, { signal });
  const bytes = response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  return bytes && bytes.length <= MEDIA_LIMIT ? bytes : null;
}
export async function keepBytes(ownerId: string, id: string, bytes: Uint8Array, _mime: string) {
  const file = new File(Paths.cache, `nhur-${id}`);
  file.create({ overwrite: true });
  try {
    file.write(bytes);
    await saveLocalMedia(ownerId, id, file.uri);
  } finally {
    file.delete();
  }
}
