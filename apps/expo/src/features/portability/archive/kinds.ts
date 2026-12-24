const starts: [number[], string][] = [
  [[0x89, 0x50, 0x4e, 0x47], "image/png"], [[0xff, 0xd8, 0xff], "image/jpeg"], [[0x47, 0x49, 0x46, 0x38], "image/gif"], [[0x25, 0x50, 0x44, 0x46], "application/pdf"],
  [[0x4f, 0x67, 0x67, 0x53], "audio/ogg"], [[0x49, 0x44, 0x33], "audio/mpeg"], [[0x1a, 0x45, 0xdf, 0xa3], "audio/webm"],
];
const extensions: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/heic": "heic", "image/avif": "avif",
  "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/webm": "weba", "audio/wav": "wav", "audio/x-wav": "wav", "audio/flac": "flac",
  "application/pdf": "pdf", "text/plain": "txt", "application/zip": "zip",
};
const said = (bytes: Uint8Array, from: number) => String.fromCharCode(...bytes.subarray(from, from + 4));
/**
 * Type of a file and the ending it gets in the copy. The bytes decide, then what the message said.
 * Anything a browser could run, such as a page or a drawing with scripts, stays as `.bin`.
 */
export function fileKind(bytes: Uint8Array, declared = ""): { mime: string; extension: string } {
  const box = said(bytes, 4) === "ftyp" ? said(bytes, 8) : "";
  const seen = starts.find(([start]) => start.every((byte, index) => bytes[index] === byte))?.[1]
    ?? (said(bytes, 0) === "RIFF" ? (said(bytes, 8) === "WEBP" ? "image/webp" : "audio/wav") : null)
    ?? (box ? (/^avi/.test(box) ? "image/avif" : /^(hei|hev|mif|msf)/.test(box) ? "image/heic" : "audio/mp4") : null);
  const claimed = declared.split(";")[0].trim().toLowerCase();
  // A sound inside a container of video, or an unknown picture, cannot pass for what it is not.
  const mime = seen ?? (Object.hasOwn(extensions, claimed) && !claimed.startsWith("image/") ? claimed : "application/octet-stream");
  return { mime, extension: extensions[mime] ?? "bin" };
}
