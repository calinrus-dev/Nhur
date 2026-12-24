export interface MediaAttachment {
  kind: "image" | "audio" | "file";
  id: string;
  name: string;
  mime: string;
  size: number;
  duration?: number;
  /** Loudness of a voice note, one digit from 0 to 9 for each stretch. */
  wave?: string;
}
export const MEDIA_LIMIT = 10 * 1024 * 1024;
const prefix = "[nhur:media]";
export function encodeMedia(media: MediaAttachment) {
  return prefix + JSON.stringify(media);
}
export function parseMedia(body: string): MediaAttachment | null {
  if (!body.startsWith(prefix)) return null;
  try {
    const value: unknown = JSON.parse(body.slice(prefix.length));
    if (!value || typeof value !== "object") return null;
    const m = value as Record<string, unknown>;
    if (
      !["image", "audio", "file"].includes(String(m.kind)) ||
      typeof m.id !== "string" ||
      !/^[a-f0-9-]{36}$/.test(m.id) ||
      typeof m.name !== "string" ||
      m.name.length > 120 ||
      typeof m.mime !== "string" ||
      m.mime.length > 100 ||
      typeof m.size !== "number" ||
      !Number.isFinite(m.size) ||
      m.size < 0 ||
      m.size > MEDIA_LIMIT ||
      (m.duration !== undefined &&
        (typeof m.duration !== "number" ||
          !Number.isFinite(m.duration) ||
          m.duration < 0 ||
          m.duration > 120)) ||
      (m.wave !== undefined && (m.kind !== "audio" || typeof m.wave !== "string" || !/^\d{10,60}$/.test(m.wave)))
    )
      return null;
    return m as unknown as MediaAttachment;
  } catch {
    return null;
  }
}
/** A direct holds plain text, a sticker or one attachment. */
export const isDirectBody = (body: string) =>
  !body.trimStart().toLowerCase().startsWith("[nhur:") || !!parseMedia(body) || !!parseSticker(body);
export const stickerIds = ["ghost", "orbit", "spark", "coffee"] as const;
export type StickerId = (typeof stickerIds)[number];
export const stickerNames: Record<StickerId, string> = {
  ghost: "Fantasma",
  orbit: "Planeta",
  spark: "Estrella",
  coffee: "Café",
};
export function parseSticker(body: string): StickerId | null {
  const id = body.slice("[nhur:sticker]".length);
  return body.startsWith("[nhur:sticker]") &&
    stickerIds.includes(id as StickerId)
    ? (id as StickerId)
    : null;
}
export function messagePreview(body: string) {
  if (body.startsWith("[nhur:chat:v1]\n") && body.length <= 2000) {
    try {
      const doc = JSON.parse(body.slice("[nhur:chat:v1]\n".length));
      return typeof doc.text === "string" && doc.text.trim()
        ? doc.text.slice(0, 160)
        : "Smart Blocks";
    } catch {
      return "Mensaje con formato";
    }
  }
  const m = parseMedia(body),
    sticker = parseSticker(body);
  return m
    ? { image: "Imagen", audio: "Audio", file: "Archivo" }[m.kind] +
        " · " +
        m.name
    : sticker
      ? "Sticker · " + stickerNames[sticker]
      : body === "[nhur:audio-demo]"
        ? "Audio de ejemplo"
        : body;
}
export const formatDuration = (seconds: number) =>
  Math.floor(Math.max(0, seconds) / 60) +
  ":" +
  String(Math.floor(Math.max(0, seconds)) % 60).padStart(2, "0");

export function messageImageCount(body: string): number {
  if (parseMedia(body)?.kind === "image") return 1;
  if (!body.startsWith("[nhur:chat:v1]\n") || body.length > 2000) return 0;
  try {
    const doc = JSON.parse(body.slice("[nhur:chat:v1]\n".length));
    return Array.isArray(doc.blocks)
      ? Math.min(
          10,
          doc.blocks.filter(
            (b: unknown) =>
              typeof b === "object" &&
              b !== null &&
              (b as { type?: unknown }).type === "image",
          ).length,
        )
      : 0;
  } catch {
    return 0;
  }
}
