import type { Block } from "@nhur/domain/entities/block";
import { validateBlocks } from "./serializer";
const prefix = "[nhur:chat:v1]\n";
export interface ChatDocument {
  color?: string;
  text: string;
  bold: boolean;
  italic: boolean;
  size: 14 | 18 | 22;
  list: boolean;
  blocks: Block[];
}
export const plainChat = (text = ""): ChatDocument => ({
  text,
  bold: false,
  italic: false,
  size: 14,
  list: false,
  blocks: [],
});
export function decodeChat(body: string): ChatDocument | null {
  if (!body.startsWith(prefix) || body.length > 2000) return null;
  try {
    const p = JSON.parse(body.slice(prefix.length)) as ChatDocument;
    if (
      !p ||
      (p.color !== undefined && (typeof p.color !== "string" || !/^#[0-9a-f]{6}$/i.test(p.color))) ||
      typeof p.text !== "string" ||
      typeof p.bold !== "boolean" ||
      typeof p.italic !== "boolean" ||
      typeof p.list !== "boolean" ||
      ![14, 18, 22].includes(p.size) ||
      !Array.isArray(p.blocks) ||
      p.blocks.length > 10 ||
      !validateBlocks(p.blocks) ||
      p.blocks.some((b) => ["donation", "container", "locked"].includes(b.type))
    )
      return null;
    return p;
  } catch {
    return null;
  }
}
export function encodeChat(doc: ChatDocument) {
  if (
    !doc.color &&
    !doc.bold &&
    !doc.italic &&
    !doc.list &&
    doc.size === 14 &&
    !doc.blocks.length
  )
    return doc.text;
  const body = prefix + JSON.stringify(doc);
  if (!decodeChat(body))
    throw new Error(
      "El mensaje con formato admite hasta 2.000 caracteres y 10 bloques. Los apoyos se adjuntan como Entrada.",
    );
  return body;
}
