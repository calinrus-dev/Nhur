import type { EntryDraft, PictureRef } from "@nhur/domain";
import { loadLocalMedia, releaseLocalMedia } from "./local-media";
import { pictureMime } from "./picture-mime";
import { MediaError, uploadRemoteMedia, type MediaPlace } from "./remote-media";

const isLocal = (value: unknown): value is PictureRef => typeof value === "string" && /^local:[a-f0-9-]{36}$/.test(value);
const localPictures = (value: unknown): PictureRef[] =>
  isLocal(value) ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(localPictures) : [];
const replaced = (value: unknown, sent: Map<PictureRef, PictureRef>): unknown => {
  if (isLocal(value)) return sent.get(value) ?? value;
  if (Array.isArray(value)) return value.map((item) => replaced(item, sent));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaced(item, sent)]));
  return value;
};

/** Whoever can see the Entry can see its pictures. */
export const entryMediaPlace = ({ audience, spaceId, channelId }: Pick<EntryDraft, "audience" | "spaceId" | "channelId">): MediaPlace =>
  audience === "channel" && channelId ? { channelId } : spaceId ? { spaceId } : {};

/**
 * Uploads every `local:` picture found at any depth of `value` and returns a copy that points to `media:`.
 * Rejects with a message ready to show. Trying again goes on where it stopped.
 */
export async function publishPictures<T>(
  value: T,
  { ownerId, place, onProgress }: { ownerId: string; place: MediaPlace; onProgress?: (done: number, total: number) => void },
): Promise<T> {
  const local = [...new Set(localPictures(value))];
  const sent = new Map<PictureRef, PictureRef>();
  for (const [index, ref] of local.entries()) {
    onProgress?.(index, local.length);
    const id = ref.slice("local:".length), uri = await loadLocalMedia(ownerId, id);
    if (!uri) throw new MediaError("Falta una imagen en este dispositivo. Quítala o vuelve a elegirla.");
    try {
      sent.set(ref, await uploadRemoteMedia({ ownerId, uri, id, mime: await pictureMime(uri), place }));
    } finally {
      releaseLocalMedia(uri);
    }
  }
  return local.length ? (replaced(value, sent) as T) : value;
}
