import { Directory, File, Paths } from "expo-file-system";
import { MEDIA_LIMIT } from "@nhur/domain";
function target(owner: string, id: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Adjunto no válido.");
  return new File(
    new Directory(Paths.document, "nhur-media", encodeURIComponent(owner)),
    id,
  );
}
export async function saveLocalMedia(owner: string, id: string, uri: string) {
  const source = new File(uri);
  if (!source.exists || source.size > MEDIA_LIMIT)
    throw new Error("Selecciona un archivo de hasta 10 MB.");
  const file = target(owner, id);
  file.parentDirectory.create({ intermediates: true, idempotent: true });
  await source.copy(file);
  return source.size;
}
export async function loadLocalMedia(owner: string, id: string) {
  const file = target(owner, id);
  return file.exists ? file.uri : null;
}
export function releaseLocalMedia(_uri: string) {
  /* Native files remain persisted per account. */
}

export async function clearLocalMedia(owner: string) {
  if (!/^[a-f0-9-]{36}$/i.test(owner)) throw new Error("Cuenta no válida.");
  const directory = new Directory(Paths.document, "nhur-media", owner);
  if (directory.exists) directory.delete();
}
