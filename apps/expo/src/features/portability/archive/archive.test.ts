import { zipSync, strToU8 } from "fflate";
import type { ArchiveConversation, ArchiveEntry, ArchiveMessage } from "@nhur/domain";
import { bodyTools } from "./bodies";
import { bodyHtml, type PageFiles } from "./blocks-html";
import { esc, page, pageLook, richHtml, webAddress } from "./html";
import { fileKind } from "./kinds";
import { chatPage, entryPage, type PageSetup } from "./pages";
import { crc32, openZip, ZipWriter, type PackedFile } from "./zip";

const packed = (bytes: Uint8Array): PackedFile => ({ name: "copia.zip", size: bytes.length, read: async (offset, length) => bytes.slice(offset, offset + length), close: () => {} });
const written = (files: Record<string, string | Uint8Array>) => {
  const chunks: Uint8Array[] = [], zip = new ZipWriter((chunk) => chunks.push(chunk.slice()));
  for (const [path, data] of Object.entries(files)) zip.add(path, data, typeof data === "string");
  zip.end();
  const all = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
};
const index = "datos/manifiesto.json", evil = `<img src=x onerror="alert(1)"><script>alert('x')</script>`;

describe("the zip", () => {
  it("knows the usual checksum", () => expect(crc32(strToU8("123456789"))).toBe(0xcbf43926));
  it("reads back what it writes", async () => {
    const opened = await openZip(packed(written({ [index]: '{"a":"ñ"}', "archivos/foto.png": new Uint8Array([1, 2, 3]) })));
    if (!opened.ok) throw opened.error;
    const text = await opened.value.read(index), picture = await opened.value.read("archivos/foto.png");
    expect(text.ok && new TextDecoder().decode(text.value)).toBe('{"a":"ñ"}');
    expect(picture.ok && [...picture.value]).toEqual([1, 2, 3]);
  });
  it("rejects what is not a zip, is cut or goes out of its folder", async () => {
    expect((await openZip(packed(strToU8("hola")))).ok).toBe(false);
    expect((await openZip(packed(new Uint8Array(500)))).ok).toBe(false);
    const good = written({ [index]: "{}" });
    expect((await openZip(packed(good.slice(0, good.length - 30)))).ok).toBe(false);
    expect((await openZip(packed(zipSync({ [index]: strToU8("{}"), "../fuera.txt": strToU8("x") })))).ok).toBe(false);
  });
  it("notices one changed byte", async () => {
    const bytes = written({ [index]: "{}", "archivos/a.bin": new Uint8Array(64).fill(7) });
    const at = bytes.findIndex((_, place) => bytes.subarray(place, place + 64).every((byte) => byte === 7));
    bytes[at] = 8;
    const opened = await openZip(packed(bytes));
    expect(opened.ok && (await opened.value.read("archivos/a.bin")).ok).toBe(false);
  });
  it("stops at the declared size when a file lies about it", async () => {
    const bytes = zipSync({ [index]: strToU8("{}"), "datos/entradas/0001.json": strToU8("a".repeat(100_000)) });
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    // The size in the central index of the second file.
    for (let at = bytes.length - 4; at >= 0; at--)
      if (view.getUint32(at, true) === 0x02014b50) {
        view.setUint32(at + 24, 1000, true);
        break;
      }
    const opened = await openZip(packed(bytes));
    expect(opened.ok && (await opened.value.read("datos/entradas/0001.json")).ok).toBe(false);
  });
});

describe("the pages", () => {
  const files: PageFiles = { up: "../../", find: () => null };
  const setup: PageSetup = { look: pageLook({ accent: "#ff0066" }, "aGFzaA=="), files: (up) => ({ ...files, up }) };
  const safe = (html: string) => {
    expect(html).not.toContain("<img src=x");
    expect(html).not.toMatch(/<script>(?!\(function\(\)\{var q=)/);
    expect(html).not.toMatch(/(?:src|href)="(?:https?:)?\/\/[^"]*"(?![^>]*rel=)/);
    expect(html).not.toMatch(/javascript:/i);
  };
  it("escapes everything", () => {
    expect(esc(`<a b="c">'&\``)).toBe("&lt;a b=&quot;c&quot;&gt;&#39;&amp;&#96;");
    expect(webAddress("javascript:alert(1)")).toBeNull();
    expect(webAddress('https://x.com/"onclick="y')).toBeNull();
    safe(richHtml(`${evil} **${evil}** ||${evil}|| https://x.com/<script>`));
  });
  it("allows only its own script and nothing from the internet", () => {
    const html = page(setup.look, { title: evil, up: "../", body: "", search: true });
    safe(html);
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("script-src 'sha256-aGFzaA=='");
    expect(html).not.toMatch(/https?:\/\//);
  });
  it("escapes Entries, comments and the inside of every block", () => {
    const text = (content: string) => ({ id: content.length + content.slice(0, 3), type: "text", props: { content }, children: [] });
    const body = "[nhur:document:v1]\n" + JSON.stringify([
      text(evil), { id: "q", type: "quote", props: { text: evil, author: evil }, children: [] }, { id: "c", type: "code", props: { content: evil }, children: [] },
      { id: "t", type: "table", props: { rows: [[evil, "b"], ["c", evil]], header: true }, children: [] }, { id: "l", type: "list", props: { items: [evil], ordered: false }, children: [] },
      { id: "p", type: "poll", props: { question: "¿<b>?", options: ["<i>a", "b"] }, children: [] },
      { id: "i", type: "image", props: { url: "https://ejemplo.com/a.png", alt: evil }, children: [] },
    ]);
    const entry: ArchiveEntry = { id: "e", spaceId: null, channelId: null, title: evil, body, art: null, by: "p1", author: evil, tags: [evil] };
    const html = entryPage(setup, entry, [{ id: "k", target: "entry", targetId: "e", parentId: null, by: "p2", author: evil, body: evil }]);
    safe(html);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain('src="https');
    expect(bodyHtml("Hola\n\nMundo", files)).toBe("<p>Hola</p>\n<p>Mundo</p>");
  });
  it("reads a chat as a chat and a roleplay as a story", () => {
    const conversation: ArchiveConversation = { id: "c", kind: "channel", name: evil, spaceId: "s", roleplay: false, messages: 2, complete: true, folder: "001" };
    const messages: ArchiveMessage[] = [
      { id: "1", kind: "text", by: "me", author: evil, text: evil, reactions: { [evil]: 1 }, replyTo: { id: "0", authorName: evil, preview: evil } },
      { id: "2", kind: "narration", by: "p1", author: "Noa", text: "Cae la noche.", mask: { id: "m", name: evil, avatar: null, color: "red;}" } },
      { id: "3", kind: "text", by: "p1", author: "Noa", text: "¿Hola?", file: { ref: "media:x", kind: "file", name: evil, mime: "text/html", size: 1 } },
    ];
    const chat = chatPage(setup, conversation, messages, 1, 1), story = chatPage(setup, { ...conversation, roleplay: true }, messages, 1, 2);
    safe(chat);
    safe(story);
    expect(chat).toContain('class="m yo"');
    expect(chat).not.toContain("red;}");
    expect(story).toContain('class="narra"');
    expect(story).toContain('href="001-2.html"');
  });
  it("never gives a file an ending that a browser would run", () => {
    expect(fileKind(strToU8("<html><script>"), "text/html")).toEqual({ mime: "application/octet-stream", extension: "bin" });
    expect(fileKind(strToU8("<svg onload=x>"), "image/svg+xml").extension).toBe("bin");
    expect(fileKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]), "text/html").extension).toBe("png");
  });
});

describe("the texts that come in", () => {
  it("credits the author and refuses broken documents", () => {
    expect(bodyTools.credit("Texto", "Escrito por Noa.")).toContain("Escrito por Noa.");
    expect(bodyTools.clean("[nhur:document:v1]\n[{]")).toBeNull();
    expect(bodyTools.draft('[nhur:document:v1]\n[{"id":"a","type":"virus","props":{},"children":[]}]')).toBeNull();
    expect(bodyTools.clean("Texto")).toBe("Texto");
  });
});
