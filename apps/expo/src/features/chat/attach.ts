import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import { MEDIA_LIMIT } from "@nhur/domain";
import { toast } from "@/ui";
import type { PendingFile } from "./media";

const fits = (size: number | undefined, name: string) => {
  if (size === undefined || size <= MEDIA_LIMIT) return true;
  toast.error(`«${name}» pasa de 10 MB.`);
  return false;
};
const pictures = (assets: ImagePicker.ImagePickerAsset[]): PendingFile[] =>
  assets
    .map((asset) => ({ asset, name: asset.fileName ?? "Imagen" }))
    .filter(({ asset, name }) => fits(asset.fileSize, name))
    .map(({ asset, name }) => ({ id: randomUUID(), uri: asset.uri, kind: "image", name, mime: asset.mimeType ?? "image/jpeg", width: asset.width, height: asset.height }));
export async function pickImages(): Promise<PendingFile[]> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsMultipleSelection: true, selectionLimit: 6 });
  return result.canceled ? [] : pictures(result.assets);
}
export async function takePhoto(): Promise<PendingFile[]> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    toast.info("Permite la cámara en los ajustes para hacer fotos.");
    return [];
  }
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 });
  return result.canceled ? [] : pictures(result.assets);
}
export async function pickFiles(): Promise<PendingFile[]> {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: true });
  if (result.canceled) return [];
  return result.assets
    .filter((asset) => fits(asset.size, asset.name))
    .slice(0, 6)
    .map((asset) => ({ id: randomUUID(), uri: asset.uri, kind: asset.mimeType?.startsWith("image/") ? "image" : "file", name: asset.name, mime: asset.mimeType ?? "application/octet-stream" }));
}
