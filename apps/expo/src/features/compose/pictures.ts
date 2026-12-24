import * as ImagePicker from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import type { PictureRef } from "@nhur/domain";
import { saveLocalMedia } from "@/data/media/local-media";

/** Several pictures at once, in the order they were chosen. They stay on this device until published. */
export async function pickPictures(ownerId: string, limit: number): Promise<PictureRef[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.85,
    allowsMultipleSelection: true,
    orderedSelection: true,
    selectionLimit: limit,
  });
  if (result.canceled) return [];
  const refs: PictureRef[] = [];
  for (const asset of result.assets.slice(0, limit)) refs.push(await keepPicture(ownerId, asset.uri));
  return refs;
}
export async function keepPicture(ownerId: string, uri: string): Promise<PictureRef> {
  const id = randomUUID();
  await saveLocalMedia(ownerId, id, uri);
  return `local:${id}`;
}
export const reason = (error: unknown) => (error instanceof Error && error.message ? error.message : "No se ha podido abrir la imagen.");
