import {
  encodeMedia,
  parseMedia,
  parseSticker,
  messagePreview,
  MEDIA_LIMIT,
} from "./message-content";
const media = {
  kind: "audio" as const,
  id: "36f58107-058f-4de3-80f5-13920e702743",
  name: "Nota de voz",
  mime: "audio/webm",
  size: 1024,
  duration: 3,
};
it("roundtrips typed local attachments and gives a readable directory preview", () => {
  expect(parseMedia(encodeMedia(media))).toEqual(media);
  expect(parseMedia(encodeMedia({ ...media, wave: "0123456789" }))?.wave).toBe("0123456789");
  expect(messagePreview(encodeMedia(media))).toBe("Audio · Nota de voz");
});
it.each([
  "[nhur:media]{",
  "[nhur:media]null",
  encodeMedia({ ...media, id: "../other-account" }),
  encodeMedia({ ...media, size: MEDIA_LIMIT + 1 }),
  encodeMedia({ ...media, duration: 121 }),
  encodeMedia({ ...media, duration: -1 }),
  encodeMedia({ ...media, wave: "0123" }),
  encodeMedia({ ...media, wave: "0123456789x" }),
  encodeMedia({ ...media, kind: "image", wave: "0123456789" }),
])("rejects malformed or out-of-bounds message metadata: %s", (body) =>
  expect(parseMedia(body)).toBeNull(),
);
it("only renders known sticker identifiers", () => {
  expect(parseSticker("[nhur:sticker]ghost")).toBe("ghost");
  expect(parseSticker("[nhur:sticker]<script>")).toBeNull();
  expect(parseSticker("ghost")).toBeNull();
});
