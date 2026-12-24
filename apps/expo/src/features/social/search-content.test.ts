import { blocksToText } from "@nhur/blocks";
import {
  emptySocialState,
  defaultEconomy,
  type SocialEntry,
  type SocialState,
} from "@nhur/domain";
import {
  hasRestrictedBlocks,
  entryImages,
  entrySearchFor,
  matchesContent,
  profileHandle,
  searchableEntryText,
} from "./search-content";
it("indexes visible text, handles mentions and tags, and excludes hidden media until unlocked", () => {
  const state = { ...emptySocialState("viewer"), economy: defaultEconomy() };
  const entry: SocialEntry = {
    id: "entry",
    authorId: "creator",
    authorName: "Retro Pix",
    spaceId: null,
    channelId: null,
    title: "Guía pública",
    body: blocksToText([
      {
        id: "visible",
        type: "text",
        props: { content: "Aprender #pixelart" },
        children: [],
      },
      {
        id: "lock",
        type: "locked",
        props: { title: "Recurso", price: 10 },
        children: [
          {
            id: "secret",
            type: "image",
            props: {
              url: "https://example.com/private.png",
              alt: "Referencia secreta",
            },
            children: [],
          },
        ],
      },
    ]),
    art: null,
    createdAt: "2026-10-21T12:00:00Z",
    tags: ["arte"],
  };
  state.entries = [entry];
  expect(matchesContent(state, entry, "@retropix #arte")).toBe(true);
  expect(searchableEntryText(state, entry)).not.toContain("secreta");
  expect(matchesContent(state, entry, "secreta")).toBe(false);
  expect(entryImages(state, entry)).toHaveLength(0);
  expect(hasRestrictedBlocks(state, entry)).toBe(true);
  state.economy.unlockedBlocks = ["entry:lock"];
  expect(entryImages(state, entry)).toHaveLength(1);
  expect(hasRestrictedBlocks(state, entry)).toBe(false);
  expect(matchesContent(state, entry, "secreta")).toBe(true);
  entry.unlockPrice = 20;
  expect(searchableEntryText(state, entry)).toBe("");
});
it("finds public mentions as well as the author without indexing a locked section", () => {
  const state = emptySocialState("viewer");
  const entry: SocialEntry = {
    id: "m",
    authorId: "alice",
    authorName: "Alice",
    spaceId: null,
    channelId: null,
    title: "Notas",
    body: "Referencia para @RetroPix en #pixelart",
    art: null,
    createdAt: "2026-10-21T12:00:00Z",
  };
  expect(matchesContent(state, entry, "@retropix")).toBe(true);
  entry.unlockPrice = 10;
  expect(matchesContent(state, entry, "@retropix")).toBe(false);
});

it("drops cached text after a grant is withdrawn and hides metadata of blocked authors", () => {
  const source = { ...emptySocialState("viewer"), economy: defaultEconomy() };
  const entry: SocialEntry = {
    id: "premium", authorId: "artist", authorName: "Luisa", spaceId: null, channelId: null,
    title: "Taller", art: null, createdAt: "2026-10-21T12:00:00Z", unlockPrice: 10,
    body: blocksToText([
      { id: "lock", type: "locked", props: { title: "Archivo", price: 5 }, children: [
        { id: "photo", type: "image", props: { alt: "Aurora Boreal", url: "https://example.com/photo.jpg" }, children: [] },
      ] },
    ]),
  };
  source.entries = [entry];
  source.economy.unlockedBlocks = ["premium:lock"];
  source.economy.unlockedEntries = ["premium"];
  const granted = entrySearchFor(source);
  expect(granted("aurora")(entry)).toBe(true);
  expect(granted("boreal")(entry)).toBe(true);

  const restricted = { ...source, economy: { ...source.economy, unlockedBlocks: [] } };
  expect(entrySearchFor(restricted)("aurora")(entry)).toBe(false);
  expect(entryImages(restricted, entry)).toEqual([]);
  const blocked = { ...source, blocked: ["artist"] };
  expect(entrySearchFor(blocked)("@luisa taller")(entry)).toBe(false);
  expect(searchableEntryText(blocked, entry)).toBe("");
  expect(entryImages(blocked, entry)).toEqual([]);
});

const makeEntry = (overrides: Partial<SocialEntry>): SocialEntry => ({
  id: "e",
  authorId: "author",
  authorName: "Autor",
  spaceId: null,
  channelId: null,
  title: "Título",
  body: "",
  art: null,
  createdAt: "2026-10-21T12:00:00Z",
  ...overrides,
});

it("matches Spanish diacritics across title, category, tags and visible text while keeping ñ distinct from n", () => {
  const state: SocialState = { ...emptySocialState("viewer"), economy: defaultEconomy() };
  const spanishEntry = makeEntry({
    id: "es-1",
    authorId: "pena-author",
    authorName: "Peña Gómez",
    title: "Guía de cañón",
    category: "Ilustración y guía",
    tags: ["guía", "ilustración", "diseño"],
    body: blocksToText([
      {
        id: "visible",
        type: "text",
        props: { content: "Técnica al óleo con pingüino y niño en #Guía" },
        children: [],
      },
      {
        id: "locked-es",
        type: "locked",
        props: { title: "Apéndice", price: 5 },
        children: [
          { id: "secret-es", type: "text", props: { content: "Solución con bóveda" }, children: [] },
        ],
      },
    ]),
  });
  const plainNEntry = makeEntry({
    id: "es-2",
    authorId: "nino-author",
    authorName: "Nino Cano",
    title: "Guia de canon",
    category: "Diseno",
    tags: ["guia", "diseno"],
    body: "Texto para nino sin tildes",
  });
  state.entries = [spanishEntry, plainNEntry];
  const search = entrySearchFor(state);

  for (const q of ["guia", "ilustracion", "#guia", "#ilustracion", "tecnica oleo pinguino", "gomez"])
    expect(search(q)(spanishEntry)).toBe(true);
  expect(search("Guía")(plainNEntry)).toBe(true);
  expect(search("#guía")(plainNEntry)).toBe(true);

  for (const q of ["diseño", "#diseño", "cañon", "cañón", "niño", "peña", "pen\u0303a"])
    expect(search(q)(spanishEntry)).toBe(true);
  for (const q of ["diseno", "#diseno", "canon", "nino", "pena"])
    expect(search(q)(spanishEntry)).toBe(false);
  expect(search("niño")(plainNEntry)).toBe(false);
  expect(search("cañon")(plainNEntry)).toBe(false);

  expect(search("solucion")(spanishEntry)).toBe(false);
  expect(search("boveda")(spanishEntry)).toBe(false);
  const unlocked = {
    ...state,
    economy: { ...state.economy!, unlockedBlocks: ["es-1:locked-es"] },
  };
  expect(entrySearchFor(unlocked)("solucion boveda")(spanishEntry)).toBe(true);
});

it("keeps ASCII mention handles, matches normalized visible mentions, rejects empty @/# tokens, preserves empty queries and supports combined filters", () => {
  const state: SocialState = {
    ...emptySocialState("viewer"),
    economy: defaultEconomy(),
    blocked: ["blocked-author"],
    spaces: [
      {
        id: "private-space",
        name: "Privado",
        category: "Arte",
        description: "Solo miembros",
        art: "pixel",
        accent: "cyan",
        rules: [],
        visibility: "private",
      },
    ],
  };
  const authored = makeEntry({
    id: "m-1",
    authorId: "pena-id",
    authorName: "Peña Gómez",
    title: "Guía de trazo",
    category: "Ilustración",
    tags: ["guía", "diseño"],
    body: "Tinta y lápiz con mención a @María",
  });
  const mentioned = makeEntry({
    id: "m-2",
    authorId: "other",
    authorName: "Sofía",
    title: "Apuntes",
    category: "Notas",
    tags: ["técnica"],
    body: "Créditos para @penagomez y #guía práctica",
  });
  const mentionedTilde = makeEntry({
    id: "m-5",
    authorId: "third",
    authorName: "Elena",
    title: "Crónica",
    body: "Saludos a @Peña",
  });
  const blockedEntry = makeEntry({
    id: "m-3",
    authorId: "blocked-author",
    authorName: "Bloqueado",
    title: "Guía oculta",
    body: "No debe aparecer",
  });
  const privateEntry = makeEntry({
    id: "m-4",
    authorId: "member",
    authorName: "Miembro",
    spaceId: "private-space",
    audience: "space",
    title: "Guía privada",
    body: "Solo miembros",
  });
  state.entries = [authored, mentioned, mentionedTilde, blockedEntry, privateEntry];
  const search = entrySearchFor(state);
  const idsFor = (query: string) => state.entries.filter(search(query)).map((e) => e.id);

  expect(profileHandle("Peña Gómez")).toBe("penagomez");
  expect(idsFor("@pena")).toEqual(["m-1", "m-2"]);
  expect(idsFor("@penagomez")).toEqual(["m-1", "m-2"]);
  expect(idsFor("@peña")).toEqual(["m-1", "m-5"]);
  expect(idsFor("@maria")).toEqual(["m-1"]);
  expect(idsFor("@María")).toEqual(["m-1"]);

  for (const emptyToken of ["@", "   @   ", "@---", "@!!!", "@✨", "#", "   #   ", "##", "@ guia", "@!!! guia", "# guia"])
    expect(idsFor(emptyToken)).toEqual([]);

  expect(idsFor("")).toEqual(["m-1", "m-2", "m-5"]);
  expect(idsFor("   ")).toEqual(["m-1", "m-2", "m-5"]);

  expect(idsFor("@pena #diseño lapiz ilustracion")).toEqual(["m-1"]);
  expect(idsFor("@penagomez #guia practica")).toEqual(["m-2"]);
  expect(idsFor("@sofia #tecnica guia")).toEqual(["m-2"]);
  expect(idsFor("@pena #diseno")).toEqual([]);
});
