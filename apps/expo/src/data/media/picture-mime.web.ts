export async function pictureMime(uri: string): Promise<string> {
  return (await (await fetch(uri)).blob()).type || "image/jpeg";
}
