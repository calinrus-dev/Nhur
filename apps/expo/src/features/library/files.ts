import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { randomUUID } from "expo-crypto";
import { isStoredFile, widgetOf } from "@nhur/blocks";
import { MEDIA_LIMIT, type Block, type BlockTemplate, type SocialState } from "@nhur/domain";
import { loadLocalMedia, releaseLocalMedia, saveLocalMedia } from "@/data/media/local-media";
import { toast } from "@/ui";

export type FileType = "image" | "audio" | "file";
const text = (value: unknown) => (typeof value === "string" ? value : "");
const block = (type: Block["type"], props: Block["props"]): Block => ({ id: randomUUID(), type, props, children: [] });

/** What a block keeps of the library or of the device, or null when it is not a file. */
export function fileOf({ type, props }: Pick<Block, "type" | "props">): { type: FileType; url: string; size: number; mime: string } | null {
  const kind = type === "image" ? "image" : type === "file" ? "file" : widgetOf({ type, props }) === "audio" ? "audio" : null;
  return kind && isStoredFile(props.url) ? { type: kind, url: props.url, size: Number(props.size ?? 0), mime: text(props.mime) } : null;
}
/** A file of the library is a saved block, ready to be put in any page. */
export const isFile = (item: Pick<BlockTemplate, "block">) => !!fileOf(item.block);

const accepted: Record<FileType, string> = { image: "image/*", audio: "audio/*", file: "*/*" };
/** Copies files of the device to the storage of the app. Null when the person cancels. */
export async function pickFiles(ownerId: string, type: FileType, multiple = false): Promise<BlockTemplate[] | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: accepted[type], copyToCacheDirectory: true, multiple, base64: false });
  if (result.canceled) return null;
  const files: BlockTemplate[] = [];
  for (const asset of result.assets.slice(0, 20)) {
    if (asset.size && asset.size > MEDIA_LIMIT) {
      toast.error(`«${asset.name}» pasa de 10 MB.`);
      continue;
    }
    files.push(await keepFile(ownerId, { uri: asset.uri, name: asset.name, mime: asset.mimeType ?? "" }));
  }
  return files;
}
export async function keepFile(ownerId: string, { uri, name, mime }: { uri: string; name: string; mime: string }): Promise<BlockTemplate> {
  const id = randomUUID(), size = await saveLocalMedia(ownerId, id, uri), url = `local:${id}`;
  const label = name.replace(/\.[^.]{1,5}$/, "").slice(0, 120), kept = { url, size, mime: mime.slice(0, 100) };
  return {
    id: randomUUID(),
    title: name.slice(0, 120) || "Archivo",
    updatedAt: new Date().toISOString(),
    block: mime.startsWith("image/") ? block("image", { ...kept, alt: "" }) : mime.startsWith("audio/") ? block("container", { ...kept, layout: "audio", label }) : block("file", { ...kept, label: name.slice(0, 240) }),
  };
}
export const withFiles = (files: BlockTemplate[]) => (s: SocialState): SocialState => ({ ...s, blockTemplates: [...(s.blockTemplates ?? []), ...files] });

const measured = new Map<string, number>();
/** Bytes that these files take on this device. The ones that are not here take none. */
export async function measureFiles(ownerId: string, refs: string[]): Promise<number> {
  let total = 0;
  for (const ref of refs) {
    const key = `${ownerId}/${ref}`;
    if (!measured.has(key)) {
      const uri = await loadLocalMedia(ownerId, ref.slice(ref.indexOf(":") + 1)).catch(() => null);
      if (!uri) continue;
      measured.set(key, Platform.OS === "web" ? (await (await fetch(uri)).blob()).size : new File(uri).size);
      releaseLocalMedia(uri);
    }
    total += measured.get(key) ?? 0;
  }
  return total;
}
/** Files named anywhere in a serialized document. */
export const filesIn = (body: string) => body.match(/\b(?:local|media):[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\b/g) ?? [];
