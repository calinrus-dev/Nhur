import * as ImagePicker from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import type { PictureRef } from "@nhur/domain";
import { saveLocalMedia } from "./local-media";
import { MediaError, uploadRemoteMedia, type MediaPlace } from "./remote-media";

export const pictureProblem = (reason: unknown) =>
  reason instanceof MediaError ? reason.message : "No se ha podido abrir esa imagen. Prueba con otra.";

/**
 * Opens the gallery and keeps the chosen picture on this device. With an account it also uploads it,
 * readable by whoever can see `place`. A null `place` waits for `publishPictures`, when the place is known.
 * Null when the person cancels.
 */
export async function pickPicture(
  ownerId: string,
  aspect?: [number, number],
  place: MediaPlace | null = {},
): Promise<PictureRef | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.85,
    ...(aspect ? { allowsEditing: true, aspect } : {}),
  });
  if (result.canceled) return null;
  const { uri, mimeType: mime = "image/jpeg", width, height } = result.assets[0];
  const id = randomUUID();
  if (!place || ownerId === "demo-v1") {
    await saveLocalMedia(ownerId, id, uri);
    return `local:${id}`;
  }
  const picture = await uploadRemoteMedia({ ownerId, id, uri, mime, width, height, place });
  // Only saves a download: the picture is already on the server.
  await saveLocalMedia(ownerId, id, uri).catch(() => {});
  return picture;
}
