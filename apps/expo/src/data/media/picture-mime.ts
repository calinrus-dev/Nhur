import { File } from "expo-file-system";

const starts: [number[], string][] = [[[0xff, 0xd8], "image/jpeg"], [[0x89, 0x50], "image/png"], [[0x47, 0x49], "image/gif"], [[0x52, 0x49], "image/webp"]];
/** Files kept by the app have no extension, so the type comes from their first bytes. */
export async function pictureMime(uri: string): Promise<string> {
  const handle = new File(uri).open();
  try {
    const bytes = handle.readBytes(2);
    return starts.find(([start]) => start.every((byte, index) => bytes[index] === byte))?.[1] ?? "image/heic";
  } finally {
    handle.close();
  }
}
