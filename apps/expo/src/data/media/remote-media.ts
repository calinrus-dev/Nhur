import { randomUUID } from "expo-crypto";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { MEDIA_LIMIT, type PictureRef } from "@nhur/domain";
import { supabase } from "@/auth/supabase.client";

/** Where the file is shown. Whoever can see that place can read it. `{}` is Global. */
export type MediaPlace = { spaceId: string } | { channelId: string } | { userId: string } | Record<string, never>;
export interface MediaUpload {
  ownerId: string;
  uri: string;
  mime: string;
  place: MediaPlace;
  /** Pass the same identifier again to resume a failed upload. */
  id?: string;
  width?: number;
  height?: number;
  /** From 0 to 1. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

const BUCKET = "media";
const LINK_SECONDS = 3600;
/** A link is renewed before it ends, so a picture never starts loading with an expired one. */
const LINK_REUSE_MS = 50 * 60 * 1000;
/** While its renewal arrives, a link still works for a few minutes. */
const LINK_GRACE_MS = 5 * 60 * 1000;

/** Its message is ready to show. */
export class MediaError extends Error {}
const cancelled = () => Object.assign(new Error("Subida cancelada."), { name: "AbortError" });
const failed = () => new MediaError("No se ha podido subir el archivo. Comprueba la conexión y vuelve a intentarlo.");

/** The native request reads the file from disk by its address, without loading it in memory. */
async function openFile(uri: string): Promise<{ size: number; body: Blob | { uri: string } }> {
  if (Platform.OS !== "web") return { size: new File(uri).size, body: { uri } };
  const blob = await (await fetch(uri)).blob();
  return { size: blob.size, body: blob };
}

function send(url: string, body: Blob | { uri: string }, { mime, onProgress, signal }: MediaUpload) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const abort = () => request.abort();
    request.open("PUT", url);
    request.setRequestHeader("content-type", mime);
    request.setRequestHeader("cache-control", `max-age=${LINK_SECONDS}`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    request.onload = () => (request.status < 300 ? resolve() : reject(failed()));
    request.onerror = () => reject(failed());
    request.onabort = () => reject(cancelled());
    request.onloadend = () => signal?.removeEventListener("abort", abort);
    signal?.addEventListener("abort", abort);
    request.send(body as Blob);
  });
}

/** Uploads a file of this account and returns the reference to store in the data. */
export async function uploadRemoteMedia(upload: MediaUpload): Promise<PictureRef> {
  const { ownerId, uri, mime, place, id = randomUUID(), width, height, onProgress, signal } = upload;
  const { size, body } = await openFile(uri);
  if (!size || size > MEDIA_LIMIT) throw new MediaError("Selecciona un archivo de hasta 10 MB.");
  if (signal?.aborted) throw cancelled();
  const { error } = await supabase.rpc("nhur_media_register", {
    media_id: id,
    mime_type: mime.split(";")[0].trim().toLowerCase(),
    byte_size: size,
    place,
    pixel_width: width ? Math.round(width) : null,
    pixel_height: height ? Math.round(height) : null,
  });
  if (error)
    throw error.code === "NH413"
      ? new MediaError("Has llenado tu espacio para archivos. Elimina alguno para subir más.")
      : error.code === "PT429"
        ? new MediaError("Has subido muchos archivos seguidos. Espera un minuto.")
        : error.code === "42501"
          ? new MediaError("No puedes añadir archivos en este lugar.")
          : failed();
  try {
    const target = await supabase.storage.from(BUCKET).createSignedUploadUrl(`${ownerId}/${id}`);
    if (signal?.aborted) throw cancelled();
    // An earlier attempt whose answer was lost already left the file in place.
    if (target.error && !/already exists/i.test(target.error.message)) throw failed();
    if (target.data) await send(target.data.signedUrl, body, upload);
  } catch (reason) {
    if (signal?.aborted) void discardRemoteMedia(ownerId, id);
    throw reason;
  }
  onProgress?.(1);
  return `media:${id}`;
}

/** Deletes a file of this account and frees its space. */
export async function discardRemoteMedia(ownerId: string, id: string): Promise<void> {
  links.delete(id);
  const { error } = await supabase.storage.from(BUCKET).remove([`${ownerId}/${id}`]);
  if (!error) await supabase.rpc("nhur_media_discard", { media_id: id });
}

/** Deletes every file of this account. The bucket lists only a page at a time. */
export async function eraseRemoteMedia(ownerId: string): Promise<void> {
  const files = supabase.storage.from(BUCKET);
  for (;;) {
    const page = await files.list(ownerId, { limit: 100 });
    if (page.error) throw page.error;
    if (!page.data.length) return;
    const { data, error } = await files.remove(page.data.map((file) => `${ownerId}/${file.name}`));
    if (error) throw error;
    // Storage answers without an error when it deletes nothing.
    if (!data.length) throw new Error("No se han podido borrar los archivos de la cuenta.");
  }
}

/** `ready` is the address once it is known. */
const links = new Map<string, { url: Promise<string | null>; until: number; ready: string | null }>();
let followingSession = false;
/** Links belong to the account that asked for them. */
function followSession() {
  if (followingSession) return;
  followingSession = true;
  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") links.clear();
  });
}
let waiting: { id: string; answer: (url: string | null) => void }[] = [];

/** Pictures of the same screen are resolved in one request. */
async function resolveWaiting() {
  const batch = waiting.splice(0, 100);
  if (waiting.length) setTimeout(() => void resolveWaiting(), 0);
  const found = new Map<string, string>();
  try {
    const { data: paths } = await supabase.rpc("nhur_media_paths", { media_ids: batch.map((item) => item.id) });
    const readable = Object.entries((paths ?? {}) as Record<string, string>);
    if (readable.length) {
      const { data } = await supabase.storage.from(BUCKET).createSignedUrls(readable.map(([, path]) => path), LINK_SECONDS);
      data?.forEach((link) => {
        if (link.path && link.signedUrl) found.set(link.path.split("/")[1], link.signedUrl);
      });
    }
  } catch {
    // Without connection there is no link. The next request tries again.
  }
  for (const { id, answer } of batch) {
    const url = found.get(id) ?? null, link = links.get(id);
    if (!url) links.delete(id);
    else if (link) link.ready = url;
    answer(url);
  }
}

const mediaId = (ref: PictureRef) => ref.slice("media:".length).toLowerCase();
/** Address already known and still valid, without asking for it. */
export function readyRemoteMedia(ref: PictureRef): string | null {
  const known = links.get(mediaId(ref));
  return known && known.until + LINK_GRACE_MS > Date.now() ? known.ready : null;
}
/** Milliseconds until `resolveRemoteMedia` gives a new address. */
export const remoteMediaRenewal = (ref: PictureRef) => Math.max(0, (links.get(mediaId(ref))?.until ?? 0) - Date.now());
/** Temporary address of `media:<id>`. Null when it is gone, not allowed or there is no connection. */
export function resolveRemoteMedia(ref: PictureRef): Promise<string | null> {
  followSession();
  const id = mediaId(ref);
  const known = links.get(id);
  if (known && known.until > Date.now()) return known.url;
  const url = new Promise<string | null>((answer) => {
    waiting.push({ id, answer });
    if (waiting.length === 1) setTimeout(() => void resolveWaiting(), 0);
  });
  links.set(id, { url, until: Date.now() + LINK_REUSE_MS, ready: readyRemoteMedia(ref) });
  return url;
}
