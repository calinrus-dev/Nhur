import { Platform, Share } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import { blocksToText } from "@nhur/blocks";
import { encodePack, ENTRY_BODY_LIMIT, packFile, packLimits, readPackFile, type Block, type EntryDraft, type PackContent } from "@nhur/domain";
import { toast } from "@/ui";
import { outside } from "./land";

const fileName = (title: string) => `${title.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "pack"}.nhur`;
/** Hands the pack over as a `.nhur` file, the way each system does it. */
export async function savePackFile(pack: PackContent) {
  const content = packFile(pack), name = fileName(pack.title);
  try {
    if (Platform.OS === "web") {
      const url = URL.createObjectURL(new Blob([content], { type: "application/json" })), link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } else if (Platform.OS === "ios") {
      const file = new File(Paths.cache, name);
      file.create({ overwrite: true });
      file.write(content);
      await Share.share({ url: file.uri });
      return;
    } else (await Directory.pickDirectoryAsync()).createFile(name, "application/octet-stream").write(content);
    toast.success(`«${name}» guardado.`);
  } catch {
    // Closing the folder picker also ends here.
    toast.info("No se ha guardado el fichero.");
  }
}
/** Null when the person cancels. */
export async function pickPackFile() {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, base64: false });
  if (result.canceled) return null;
  const [asset] = result.assets;
  // A letter takes up to four bytes. Anything bigger is not even opened.
  const content = (asset.size ?? 0) > packLimits.file * 4 ? "" : await (asset.file ?? new File(asset.uri)).text();
  return readPackFile(content, outside);
}

/** Entry that carries the pack. Whoever reads it can copy the code, or null when it does not fit. */
export function packEntry(pack: PackContent, summary: string): EntryDraft | null {
  const text = (content: string, props: Block["props"] = {}): Block => ({ id: randomUUID(), type: "text", props: { content, ...props }, children: [] });
  const body = blocksToText([
    text(pack.description || summary, { textStyle: "lead" }),
    ...(pack.description ? [text(summary)] : []),
    { id: randomUUID(), type: "code", props: { content: encodePack(pack), language: "Pack de Nhur" }, children: [] },
    text("Copia el código y ábrelo en Biblioteca, en Plantillas y packs."),
  ]);
  if (body.length > ENTRY_BODY_LIMIT) return null;
  return { id: randomUUID(), spaceId: null, channelId: null, title: pack.title, body, cover: pack.cover, art: null, format: "blog", updatedAt: new Date().toISOString() };
}
