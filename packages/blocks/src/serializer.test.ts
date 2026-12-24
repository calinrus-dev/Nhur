import {
  entryPlainText,
  blocksToText,
  deserializeBlocks,
  hasLocalEntryImages,
  serializeBlocks,
  textToBlocks,
  validateBlock,
  validateBlocks,
  validateLocalEntryPreview,
} from "./serializer";
import {
  ENTRY_BODY_LIMIT,
  ENTRY_DRAFT_BODY_LIMIT,
} from "@nhur/domain/entities/entry";
it("renders paragraphs and separators without interpreting markup", () => {
  const blocks = textToBlocks("Hello\n\n---\n\n<script>alert(1)</script>");
  expect(blocks.map((b) => b.type)).toEqual(["text", "separator", "text"]);
  expect(deserializeBlocks(serializeBlocks(blocks))).toEqual(blocks);
});
it("rejects malformed, oversized, duplicate and active-content payloads", () => {
  expect(() => deserializeBlocks("[null]")).toThrow();
  expect(
    validateBlock({
      id: "x",
      type: "image",
      props: { url: "javascript:alert(1)" },
      children: [],
    }),
  ).toBe(false);
  const b = textToBlocks("Hello")[0];
  expect(validateBlocks([b, b])).toBe(false);
  expect(() => deserializeBlocks(" ".repeat(100001))).toThrow();
  let deep: unknown = b;
  for (let i = 0; i < 12; i++)
    deep = {
      id: "parent-" + i,
      type: "container",
      props: {},
      children: [deep],
    };
  expect(validateBlock(deep)).toBe(false);
});
it("parses quotes, checklists, and polls correctly", () => {
  const input = [
    "Párrafo de introducción",
    "",
    "> El conocimiento se comparte — Archivero Mayor",
    "",
    "- [ ] Misión 1: Explorar",
    "- [x] Misión 2: Completada",
    "",
    "[poll: ¿Qué exploramos? | Aldea | Castillo]",
  ].join("\n");

  const blocks = textToBlocks(input);
  expect(blocks.map((b) => b.type)).toEqual([
    "text",
    "quote",
    "checklist",
    "poll",
  ]);
  expect(blocks[1].props.text).toBe("El conocimiento se comparte");
  expect(blocks[1].props.author).toBe("Archivero Mayor");
  expect(blocks[2].props.items).toEqual([
    { id: "0", text: "Misión 1: Explorar", done: false },
    { id: "1", text: "Misión 2: Completada", done: true },
  ]);
  expect(blocks[3].props.question).toBe("¿Qué exploramos?");
  expect(blocks[3].props.options).toEqual(["Aldea", "Castillo"]);

  expect(validateBlocks(blocks)).toBe(true);
  expect(deserializeBlocks(serializeBlocks(blocks))).toEqual(blocks);
});

it("preserves supported editor block content when saving and reopening a draft", () => {
  const input =
    "Párrafo\n\n> Cita — Autora\n\n- [ ] Uno\n- [x] Dos\n\n[poll: ¿Dónde?]\n- Norte\n- Sur\n[/poll]\n\n![Portada](https://example.com/image.png)\n\n---";
  const first = textToBlocks(input),
    reopened = textToBlocks(blocksToText(first));
  expect(reopened).toEqual(first);
  expect(validateBlocks(reopened)).toBe(true);
});
it("keeps active image schemes as literal text", () => {
  expect(textToBlocks("![imagen](javascript:alert(1))")[0].type).toBe("text");
});

it("keeps account-local photo references in drafts and prevents them from publishing", () => {
  const image = {
    id: "photo",
    type: "image" as const,
    props: {
      localMediaId: "68271db1-547a-471a-9477-42bbf94dbdad",
      url: "",
      width: 62,
      ratio: 0.75,
      fit: "cover",
      alt: "Montaña",
      caption: "Al amanecer",
    },
    children: [],
  };
  expect(textToBlocks(blocksToText([image]))).toEqual([image]);
  expect(hasLocalEntryImages([image])).toBe(true);
  expect(validateLocalEntryPreview([image])).toBe(true);
  expect(validateBlocks([image])).toBe(false);

  const { localMediaId: _, ...props } = image.props;
  const shared = {
    ...image,
    props: { ...props, url: "https://example.com/photo.jpg" },
  };
  expect(validateBlocks([shared])).toBe(true);
  expect(
    validateBlocks([
      {
        ...shared,
        props: { ...shared.props, url: "blob:https://example.com/secret" },
      },
    ]),
  ).toBe(false);
  expect(
    validateBlocks([{ ...shared, props: { ...shared.props, width: 101 } }]),
  ).toBe(false);
  expect(
    validateLocalEntryPreview([
      { ...image, props: { ...image.props, localMediaId: "../secret" } },
    ]),
  ).toBe(false);
});

it("preserves formatted headings and text that looks like legacy block syntax", () => {
  const blocks = [
    {
      id: "h",
      type: "text" as const,
      props: { content: "Una sección", textStyle: "section", font: "serif" },
      children: [],
    },
    {
      id: "p",
      type: "text" as const,
      props: { content: "Línea 1\n\n---\n\nLínea 2" },
      children: [],
    },
    {
      id: "q",
      type: "quote" as const,
      props: { text: "Primera parte —\n\nÚltima parte", author: "Autora" },
      children: [],
    },
  ];
  expect(validateBlocks(blocks)).toBe(true);
  expect(textToBlocks(blocksToText(blocks))).toEqual(blocks);
  expect(
    validateBlocks([
      { ...blocks[0], props: { ...blocks[0].props, font: "Remote Font" } },
    ]),
  ).toBe(false);
  expect(
    validateBlocks([
      { ...blocks[0], props: { ...blocks[0].props, textStyle: "banner" } },
    ]),
  ).toBe(false);
  expect(blocksToText(textToBlocks("Un párrafo sencillo"))).toBe(
    "Un párrafo sencillo",
  );
  expect(textToBlocks("[poll:")[0]?.props.content).toBe("[poll:");
});

it("reopens long local documents with containers while keeping the draft parser bounded", () => {
  const blocks = [
    {
      id: "container",
      type: "container" as const,
      props: {},
      children: [
        {
          id: "p",
          type: "text" as const,
          props: { content: "a".repeat(ENTRY_BODY_LIMIT) },
          children: [],
        },
        {
          id: "q",
          type: "text" as const,
          props: { content: "Recapitulación" },
          children: [],
        },
      ],
    },
  ];
  const source = blocksToText(blocks);
  expect(source.length).toBeGreaterThan(ENTRY_BODY_LIMIT);
  expect(textToBlocks(source)).toEqual(blocks);
  expect(textToBlocks(source + " ".repeat(ENTRY_DRAFT_BODY_LIMIT))).toEqual([]);
});

it("repairs an oversized mark range without discarding the rest of a draft", () => {
  const block = {
    id: "p",
    type: "text" as const,
    props: { content: "Hola", marks: [{ start: 2, end: 100, italic: true }] },
    children: [],
  };
  expect(validateBlock(block)).toBe(false);
  expect(textToBlocks(blocksToText([block]))).toEqual([
    {
      ...block,
      props: { ...block.props, marks: [{ start: 2, end: 4, italic: true }] },
    },
  ]);
});

it("preserves unfinished quote, poll and image blocks when reopening a local draft", () => {
  const blocks = [
    {
      id: "q",
      type: "quote" as const,
      props: { text: "", author: "" },
      children: [],
    },
    {
      id: "p",
      type: "poll" as const,
      props: { question: "", options: ["", ""] },
      children: [],
    },
    {
      id: "i",
      type: "image" as const,
      props: { url: "", alt: "" },
      children: [],
    },
  ];
  const reopened = textToBlocks(blocksToText(blocks));
  expect(reopened.map((block) => block.type)).toEqual([
    "quote",
    "poll",
    "image",
  ]);
  expect(validateBlocks(reopened)).toBe(false);
});

it("keeps rich typography, inline marks, table cells, media sizes and videos across draft and publish serialization", () => {
  const blocks = [
    {
      id: "rich",
      type: "text" as const,
      props: {
        content: "Hola mundo",
        fontSize: 28,
        align: "center",
        bold: true,
        marks: [{ start: 5, end: 10, italic: true, color: "#ECCD82" }],
        color: "#79DAE8",
        backgroundColor: "#121314",
        borderColor: "#BBBBBB",
      },
      children: [],
    },
    {
      id: "table",
      type: "table" as const,
      props: {
        rows: [
          ["Nombre", "Color"],
          ["Nhur", "Cian"],
        ],
        header: true,
        sortable: true,
      },
      children: [],
    },
    {
      id: "video",
      type: "video" as const,
      props: { url: "https://youtu.be/dQw4w9WgXcQ" },
      children: [],
    },
    {
      id: "image",
      type: "image" as const,
      props: { url: "https://example.com/image.png", width: 50, ratio: 1.5 },
      children: [],
    },
  ];
  expect(validateBlocks(blocks)).toBe(true);
  expect(textToBlocks(blocksToText(blocks))).toEqual(blocks);
  expect(deserializeBlocks(serializeBlocks(blocks))).toEqual(blocks);
});
it("keeps incomplete rich drafts editable while rejecting them for publication", () => {
  const blocks = [
    { id: "v", type: "video" as const, props: { url: "" }, children: [] },
  ];
  expect(textToBlocks(blocksToText(blocks))).toEqual(blocks);
  expect(validateBlocks(blocks)).toBe(false);
});
it("rejects invalid text styles, mark ranges, ragged tables and spoofed video providers", () => {
  const block = {
    id: "x",
    type: "text" as const,
    props: { content: "hola", fontSize: 500 },
    children: [],
  };
  expect(validateBlocks([block])).toBe(false);
  expect(
    validateBlocks([
      { ...block, props: { content: "hola", marks: [{ start: -1, end: 99 }] } },
    ]),
  ).toBe(false);
  expect(
    validateBlocks([
      { ...block, type: "table", props: { rows: [["a", "b"], ["c"]] } },
    ]),
  ).toBe(false);
  for (const url of [
    "javascript:alert(1)",
    "https://youtube.com.attacker.test/watch?v=dQw4w9WgXcQ",
    "https://a:b@youtube.com/watch?v=dQw4w9WgXcQ",
  ])
    expect(validateBlocks([{ ...block, type: "video", props: { url } }])).toBe(
      false,
    );
});

it("keeps galleries, spoilers, quizzes and pictures of the app in drafts and published Entries", () => {
  const text = (id: string, content: string) => ({ id, type: "text" as const, props: { content }, children: [] });
  const blocks = [
    { id: "gallery", type: "container" as const, props: { layout: "gallery", images: [{ source: "asset:world", caption: "El valle" }, { source: "media:68271db1-547a-471a-9477-42bbf94dbdad" }] }, children: [] },
    { id: "spoiler", type: "container" as const, props: { layout: "spoiler", title: "Final" }, children: [text("secret", "Muere el dragón")] },
    { id: "quiz", type: "poll" as const, props: { question: "¿Capital?", options: ["Norte", "Sur"], answers: [1], explanation: "Está en el mapa." }, children: [] },
    { id: "image", type: "image" as const, props: { url: "local:68271db1-547a-471a-9477-42bbf94dbdad", alt: "" }, children: [] },
    { id: "cover", type: "effect" as const, props: { effect: "cover", focus: 0.2 }, children: [] },
  ];
  const body = blocksToText(blocks);
  expect(textToBlocks(body)).toEqual(blocks);
  expect(validateBlocks(blocks)).toBe(true);
  expect(entryPlainText(body)).toBe("El valle\n\nFinal\n\n¿Capital? · Norte · Sur\n\nImagen");
});

it("reopens an unfinished gallery or quiz and rejects broken ones", () => {
  const gallery = (images: unknown) => [{ id: "g", type: "container" as const, props: { layout: "gallery", images }, children: [] }];
  const quiz = (answers: unknown) => [{ id: "q", type: "poll" as const, props: { question: "?", options: ["A", "B"], answers }, children: [] }];
  expect(textToBlocks(blocksToText(gallery([])))).toEqual(gallery([]));
  expect(validateBlocks(gallery([]))).toBe(false);
  expect(validateBlocks(gallery([{ source: "javascript:alert(1)" }]))).toBe(false);
  expect(textToBlocks(blocksToText(quiz([])))).toEqual(quiz([]));
  expect(validateBlocks(quiz([2]))).toBe(false);
});

it("keeps the mark of a picture and leaves its caption out of searches", () => {
  const rating = { age: 16, reasons: ["gore"] };
  const image = (props: object) => ({ id: "i", type: "image" as const, props: { url: "https://example.com/a.png", caption: "La herida", ...props }, children: [] });
  const gallery = (mark: unknown) => ({ id: "g", type: "container" as const, props: { layout: "gallery", images: [{ source: "asset:pixel", caption: "Otra", rating: mark }] }, children: [] });
  expect(validateBlocks([image({ rating }), gallery(rating)])).toBe(true);
  expect(validateBlocks([image({ rating: { age: 21, reasons: [] } })])).toBe(false);
  expect(validateBlocks([gallery("fuerte")])).toBe(false);
  expect(entryPlainText(blocksToText([image({ rating }), gallery(rating)]))).toBe("Imagen\n\nGalería");
});
