import { applyMutation, emptySocialState, type SocialMessage, type SocialMutation, type SocialState } from "../social/model";
import type { WikiPage } from "../social/features";
import { encodeMedia } from "../social/message-content";
import {
  archiveLimits, archiveMessage, archivePeople, ARCHIVE_FORMAT, channelPeople, checkIndex, collectArchive, emptyLists, endTransfer, exportPresets, exportRights, filesNamed,
  importParts, initials, inRange, isArchivePath, keepDrafts, MANIFEST_PATH, markTransfer, planChannelMove, planItemsImport, planSpaceImport, presetOf, readManifest, readRows,
  relinkFiles, splitRules, startTransfer, stepApplied, transferDone, type ArchiveContents, type ArchiveManifest, type ExportTarget, type ImportContext, type TransferPlan,
} from "./index";

const me = "me-account", now = "2026-12-24T10:00:00.000Z";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ids = () => {
  let next = 100;
  return () => uuid(next++);
};
const look = { icon: "◈", layout: "list", welcome: "Hola", slowMode: 0, requireReview: false, allowLinks: true, roles: [] } as const;
const message = (id: string, authorId: string, body: string, extra: Partial<SocialMessage> = {}): SocialMessage =>
  ({ id, channelId: "general", authorId, authorName: authorId === me ? "Calin" : "Noa Vega", body, createdAt: now, ...extra });

function world(owner = me): SocialState {
  const state = emptySocialState(me);
  const base = { description: "Un sitio", category: "Rol", art: "role", accent: "violet", visibility: "public" } as const;
  state.profile = { ...state.profile, name: "Calin" };
  state.spaces = [
    { ...base, id: "home", name: "Casa", ownerId: owner, rules: ["Respeto"], presentation: { ...look, roles: [{ id: "bard", name: "Bardo", color: "rose", rank: 20, memberIds: ["noa"] }] } },
    { ...base, id: "other", name: "Taller", ownerId: me, rules: [] },
  ];
  state.memberships = ["home", "other"];
  state.channels = [
    { id: "general", spaceId: "home", name: "Taberna", description: "Para hablar", kind: "roleplay", rules: "1. Sin prisa\n2. Con cariño", theme: { accent: "#ff0066" } },
    { id: "secret", spaceId: "home", name: "Equipo", description: "", access: "invite", memberIds: ["noa"] },
  ];
  state.messages = [message("m1", me, "Hola"), message("m2", "noa", "Buenas, @Calin")];
  const entry = { spaceId: "home", channelId: null, body: "Texto", art: null, createdAt: now } as const;
  state.entries = [
    { ...entry, id: "e1", authorId: me, authorName: "Calin", title: "Mía" },
    { ...entry, id: "e2", authorId: "noa", authorName: "Noa Vega", title: "Suya" },
  ];
  const page: Omit<WikiPage, "id" | "title" | "authorId" | "authorName" | "status"> = { spaceId: "home", categoryId: "c1", summary: "", cover: null, body: "Historia", infobox: [], tags: [], createdAt: now, updatedAt: now };
  state.wikiCategories = [{ id: "c1", spaceId: "home", parentId: null, name: "Mundo", description: "", icon: "map", cover: null, position: 0 }];
  state.wikiPages = [
    { ...page, id: "w1", title: "Reino", authorId: "noa", authorName: "Noa Vega", status: "approved" },
    { ...page, id: "w2", title: "Secreto", authorId: "noa", authorName: "Noa Vega", status: "draft" },
    { ...page, id: "w3", title: "Mapa", authorId: me, authorName: "Calin", status: "approved" },
  ];
  return state;
}
const collect = (state: SocialState, target: ExportTarget, options = exportPresets.all) => {
  const result = collectArchive(state, target, options, archivePeople(state, options.names));
  if (!result.ok) throw result.error;
  return result.value;
};
const titles = (rows: { title: string }[]) => rows.map((row) => row.title);

describe("what each person can take", () => {
  it("gives the whole Space to whoever runs it, without the drafts of others", () => {
    const { lists, rights } = collect(world(), { kind: "space", id: "home" });
    expect(rights.whole).toBe(true);
    expect(titles(lists.entries)).toEqual(["Mía", "Suya"]);
    expect(titles(lists.wikiPages)).toEqual(["Reino", "Mapa"]);
    expect(lists.channels.map((channel) => channel.id)).toEqual(["general", "secret"]);
    expect(lists.spaces[0].roles).toHaveLength(1);
  });
  it("gives a member its own things and the Channels it reads", () => {
    const { lists, conversations } = collect(world("noa"), { kind: "space", id: "home" });
    expect(titles(lists.entries)).toEqual(["Mía"]);
    expect(titles(lists.wikiPages)).toEqual(["Mapa"]);
    expect(conversations.map((item) => item.source)).toEqual(["general"]);
    expect(lists.members).toEqual([]);
    expect(lists.spaces[0].roles).toEqual([]);
  });
  it("never leaves the account id of anyone nor what the team wrote", () => {
    const state = world();
    state.memberReports = [{ id: "r", spaceId: "home", userId: "noa", reason: "denuncia-secreta", createdAt: now }];
    state.moderationActions = [{ id: "a", spaceId: "home", targetId: "noa", actorId: me, kind: "mute", reason: "nota-secreta", createdAt: now, expiresAt: null }];
    state.entries[1].moderation = { reason: "motivo-secreto", actorId: me, expiresAt: null, kind: "hide" };
    const json = JSON.stringify(collect(state, { kind: "space", id: "home" }).lists);
    expect(json).not.toMatch(/secret[oa]"|"noa"/);
    expect(json).toContain('"by":"p1"');
  });
  it("gives an account what it wrote anywhere, also in a Space that it left, and from Channels only its own words", () => {
    const state = world("noa");
    state.messages.push(message("m3", "noa", "Hola", { channelId: "dm:noa" }), message("m4", me, "Buenas", { channelId: "dm:noa" }), message("m5", me, "Adiós", { channelId: "gone" }));
    state.directContacts = [{ userId: "noa", name: "Noa Vega", canSend: false, hasHistory: true }];
    const left = { ...state, memberships: ["other"], spaces: state.spaces.map((space) => (space.id === "home" ? { ...space, visibility: "private" as const } : space)) };
    const { lists, conversations } = collect(left, { kind: "account" });
    expect(titles(lists.entries)).toEqual(["Mía"]);
    expect(titles(lists.wikiPages)).toEqual(["Mapa"]);
    expect(conversations.map(({ source, kind, mine }) => [source, kind, !!mine])).toEqual([["dm:noa", "direct", false], ["general", "channel", true], ["gone", "channel", true]]);
  });
  it("refuses what cannot be read", () => {
    expect(exportRights(world("noa"), { kind: "channel", id: "secret" }).ok).toBe(false);
    expect(exportRights({ ...world(), memberships: [] }, { kind: "space", id: "home" }).ok).toBe(false);
    expect(exportRights(world(), { kind: "chat", id: "dm:nobody" }).ok).toBe(false);
  });
  it("still keeps an archived Channel", () => {
    const state = world();
    state.channels[0].archivedAt = now;
    expect(collect(state, { kind: "space", id: "home" }).lists.channels[0]).toMatchObject({ id: "general", archived: true });
  });
  it("leaves out blocks that have not been paid", () => {
    const state = world();
    const locked = [{ id: "b", type: "locked", props: { title: "Extra", price: 5 }, children: [{ id: "t", type: "text", props: { content: "tesoro" }, children: [] }] }];
    state.entries[1].body = "[nhur:document:v1]\n" + JSON.stringify(locked);
    expect(collect(state, { kind: "space", id: "home" }).lists.entries[1].body).not.toContain("tesoro");
  });
});

describe("the age of whoever makes the copy", () => {
  const rating = { age: 16, reasons: ["gore"] } as const, marked = { rating: { age: rating.age, reasons: [...rating.reasons] } };
  const young = (): SocialState => ({ ...world(), age: { birthDate: "2011-06-01", declaredAt: now } });
  it("leaves out characters, messages and pictures that it cannot open", () => {
    const state = young();
    const image = (id: string, extra = {}) => ({ id, type: "image", props: { url: `media:${uuid(1)}`, alt: "herida", ...extra }, children: [] });
    state.entries[1].body = "[nhur:document:v1]\n" + JSON.stringify([
      image("i1", marked), { id: "g", type: "container", props: { layout: "gallery", images: [{ source: "asset:a" }, { source: "asset:b", caption: "herida", ...marked }] }, children: [] },
    ]);
    state.masks = [{ id: "k", ownerId: "noa", spaceId: "home", name: "Orrin", tagline: "", avatar: null, cover: null, color: "#ffffff", sections: [], updatedAt: now, ...marked }];
    const { lists } = collect(state, { kind: "space", id: "home" });
    expect(lists.masks).toEqual([]);
    expect(exportRights(state, { kind: "mask", id: "k" }).ok).toBe(false);
    expect(lists.entries[1].body).not.toMatch(/herida|asset:b/);
    expect(lists.entries[1].body).toContain("asset:a");
    const people = archivePeople(state, "full"), row = message("x", "noa", "sangre", marked);
    expect(archiveMessage(state, row, exportPresets.all, people, 0)).toBeNull();
    expect(archiveMessage({ ...state, age: { birthDate: "1990-01-01", declaredAt: now } }, row, exportPresets.all, people, 0)).not.toBeNull();
  });
});

describe("messages of a copy", () => {
  const state = world(), all = exportPresets.all;
  const read = (row: SocialMessage, options = all) => archiveMessage(state, row, options, archivePeople(state, options.names), Date.parse(now));
  it("leaves out deleted, hidden, sold and short-lived ones", () => {
    expect(read(message("x", "noa", "", { deletedAt: now, deletedBody: "antes" }))).toBeNull();
    expect(read(message("x", "noa", "una vez", { maxViews: 1 }))).toBeNull();
    expect(read(message("x", "noa", "pago", { unlockPrice: 5 }))).toBeNull();
    expect(read(message("x", "noa", "mañana", { expiresAt: "2026-12-25T10:00:00.000Z" }))).toBeNull();
    expect(read(message("x", me, "mío", { expiresAt: "2026-12-25T10:00:00.000Z" }))).not.toBeNull();
    expect(archiveMessage({ ...state, blocked: ["noa"] }, message("x", "noa", "hola"), all, archivePeople(state, "full"), 0)).toBeNull();
  });
  it("respects the options", () => {
    const row = message("x", "noa", "hola", { reactions: { "✨": [me, "kai"] } });
    expect(read(row)).toMatchObject({ reactions: { "✨": 2 }, at: now });
    expect(read(row, exportPresets.mine)).toBeNull();
    const bare = read(row, { ...all, reactions: false, dates: false })!;
    expect(bare).not.toHaveProperty("reactions");
    expect(bare).not.toHaveProperty("at");
    expect(read(row, { ...all, from: "2026-12-25T00:00:00.000Z" })).toBeNull();
  });
  it("names the file of an attachment", () => {
    const row = read(message("x", me, encodeMedia({ kind: "image", id: uuid(1), name: "foto.png", mime: "image/png", size: 10 })))!;
    expect(row.file).toMatchObject({ ref: `media:${uuid(1)}`, name: "foto.png" });
    expect(filesNamed(JSON.stringify(row))).toEqual([uuid(1)]);
  });
});

describe("initials", () => {
  it("stay the same for one person and differ between two", () => {
    expect(initials("Noa · Cartógrafa")).toBe("N. C.");
    const people = archivePeople(world(), "initials");
    expect(people.of("noa", "Noa Vega").name).toBe("N. V.");
    expect(people.of("nil", "Nil Vidal").name).toBe("N. V. 2");
    expect(people.of("noa", "Noa Vega").name).toBe("N. V.");
    expect(people.of(me, "Calin").name).toBe("Calin");
    expect(people.scrub("Hola @Noa Vega, y @Nadie")).toBe("Hola @N. V., y @Nadie");
  });
});

describe("options", () => {
  it("recognises its starting points and its dates", () => {
    expect(presetOf(exportPresets.light)).toBe("light");
    expect(presetOf({ ...exportPresets.light, dates: false })).toBeNull();
    expect(inRange({ from: now, until: now }, now)).toBe(true);
    expect(inRange({ from: null, until: "2026-12-24T09:59:59.000Z" }, now)).toBe(false);
  });
});

describe("a hostile copy", () => {
  const index = (path: string, packed = 10, size = 10) => [{ path: MANIFEST_PATH, packed: 10, size: 10 }, { path, packed, size }];
  const rejected = (entries: Parameters<typeof checkIndex>[0], size = 100) => !checkIndex(entries, size).ok;
  it("accepts a normal one", () => expect(checkIndex(index("datos/entradas/0001.json"), 100).ok).toBe(true));
  it("rejects one that weighs too much", () => expect(rejected(index("LEEME.txt"), archiveLimits.packed + 1)).toBe(true));
  it("rejects one that grows too much", () => {
    expect(rejected(index("datos/entradas/0001.json", 10, archiveLimits.json + 1))).toBe(true);
    expect(rejected(index("datos/entradas/0001.json", 1000, 20 * 1024 * 1024))).toBe(true);
    const many = Array.from({ length: 220 }, (_, part) => ({ path: `archivos/a${part}.bin`, packed: 10_000_000, size: 10_000_000 }));
    expect(rejected([...index("LEEME.txt"), ...many])).toBe(true);
  });
  it("rejects too many files", () => {
    expect(rejected(Array.from({ length: archiveLimits.files + 1 }, (_, part) => ({ path: `archivos/a${part}`, packed: 1, size: 1 })))).toBe(true);
  });
  it.each(["../fuera.txt", "/etc/passwd", "datos/../x", "C:\\x", "datos\\x", "otros/x", "datos/.oculto", "datos//x", "datos/", "archivos/" + "a".repeat(200)])("rejects the path %s", (path) => {
    expect(isArchivePath(path)).toBe(false);
    expect(rejected(index(path))).toBe(true);
  });
  it("rejects repeated files and copies without an index", () => {
    expect(rejected([...index("LEEME.txt"), { path: "LEEME.txt", packed: 1, size: 1 }])).toBe(true);
    expect(rejected([{ path: "LEEME.txt", packed: 1, size: 1 }])).toBe(true);
  });
  it("rejects other formats and versions", () => {
    expect(readManifest(null).ok).toBe(false);
    expect(readManifest({ ...manifest(), format: "zip" }).ok).toBe(false);
    const later = readManifest({ ...manifest(), format: "nhur-archive/2" });
    expect(!later.ok && later.error.message).toMatch(/Actualiza/);
  });
  it("rejects an index with wrong types or files elsewhere", () => {
    expect(readManifest(manifest()).ok).toBe(true);
    expect(readManifest({ ...manifest(), title: 5 }).ok).toBe(false);
    expect(readManifest({ ...manifest(), counts: { ...manifest().counts, entries: -1 } }).ok).toBe(false);
    expect(readManifest({ ...manifest(), files: { [uuid(1)]: { path: "datos/manifiesto.json", mime: "image/png", size: 1 } } }).ok).toBe(false);
  });
  it("leaves out rows with other types or too long, and keeps the rest", () => {
    const good = collect(world(), { kind: "space", id: "home" }).lists.entries[0];
    const read = readRows("entries", [good, { ...good, title: "x".repeat(121) }, { ...good, body: 3 }, { ...good, by: "noa" }, { ...good, cover: "javascript:alert(1)" }, null]);
    expect(read.ok && read.value).toMatchObject({ rejected: 5, rows: [{ id: "e1" }] });
    expect(readRows("entries", {}).ok).toBe(false);
    const channel = collect(world(), { kind: "space", id: "home" }).lists.channels[0];
    expect(readRows("channels", [{ ...channel, theme: { accent: "red;}" } }, { ...channel, slowMode: 7 }])).toMatchObject({ value: { rejected: 2 } });
  });
  it("reads back everything it writes", () => {
    const { lists } = collect(world(), { kind: "space", id: "home" });
    for (const name of Object.keys(lists) as (keyof typeof lists)[])
      expect(readRows(name, JSON.parse(JSON.stringify(lists[name])))).toMatchObject({ ok: true, value: { rejected: 0 } });
  });
});

function manifest(owner = me): ArchiveManifest {
  return {
    format: ARCHIVE_FORMAT, createdAt: now, target: "space", title: "Casa", madeBy: { id: owner, name: "Calin" }, options: exportPresets.all, files: {}, leftOut: [],
    counts: { spaces: 1, groups: 0, channels: 2, members: 0, entries: 2, comments: 0, wikiCategories: 1, wikiPages: 2, masks: 0, drafts: 0, conversations: 0, messages: 0, files: 0 },
  };
}
const context = (): ImportContext => ({ newId: ids(), now, bodies: { clean: (body) => (body === "roto" ? null : body), draft: (body) => (body === "roto" ? null : body), credit: (body, line) => `${line}\n\n${body}` } });
/** Applies the operations of a plan as the app does. */
function run(state: SocialState, plan: TransferPlan) {
  return plan.steps.reduce((next, step, index) => {
    if ("drafts" in step) return keepDrafts(next, step, index);
    if (stepApplied(next, step.mutation)) return next;
    const result = applyMutation(next, step.mutation);
    if (!result.ok) throw result.error;
    return result.value;
  }, state);
}

describe("importing", () => {
  const copy = (owner?: string): ArchiveContents => ({ manifest: manifest(owner), lists: { ...emptyLists(), ...collect(world(), { kind: "space", id: "home" }).lists } });
  const plan = (contents: ArchiveContents, parts: readonly (typeof importParts)[number][] = importParts) => {
    const result = planSpaceImport(world(), contents, { name: "Casa nueva", visibility: "private", parts: new Set(parts) }, context());
    if (!result.ok) throw result.error;
    return result.value;
  };
  it("rebuilds the Space without publishing in the name of anyone", () => {
    const before = world(), done = run(before, plan(copy()));
    const space = done.spaces.at(-1)!;
    expect(space).toMatchObject({ name: "Casa nueva", ownerId: me, visibility: "private", rules: ["Respeto"] });
    expect(space.presentation!.roles).toMatchObject([{ name: "Bardo", memberIds: [] }]);
    expect(done.channels.filter((channel) => channel.spaceId === space.id && channel.name === "Taberna")).toHaveLength(1);
    expect(done.entries).toEqual(before.entries);
    expect(done.messages).toEqual(before.messages);
    expect(done.drafts.map((draft) => draft.body)).toEqual(["Texto", expect.stringContaining("Escrito por Noa Vega en Casa")]);
    const pages = done.wikiPages!.filter((page) => page.spaceId === space.id);
    expect(pages.every((page) => page.authorId === me)).toBe(true);
    expect(pages.find((page) => page.title === "Reino")).toMatchObject({ status: "draft", infobox: [{ label: "Autoría original", value: "Noa Vega" }] });
    expect(pages.find((page) => page.title === "Mapa")).toMatchObject({ status: "approved" });
  });
  it("credits everything when the copy belongs to another account", () => {
    const { drafts } = run(world(), plan(copy("someone")));
    expect(drafts[0].body).toContain("Escrito por Calin");
  });
  it("brings only what was chosen", () => {
    const done = run(world(), plan(copy(), ["look"]));
    expect(done.drafts).toEqual([]);
    expect(done.channels.filter((channel) => channel.spaceId === done.spaces.at(-1)!.id).map((channel) => channel.name)).toEqual(["General"]);
  });
  it("leaves out unreadable pages and refuses partial copies", () => {
    const contents = copy();
    contents.lists.entries[0].body = "roto";
    expect(plan(contents).stays.join()).toMatch(/no se puede leer/);
    contents.lists.spaces[0].whole = false;
    expect(planSpaceImport(world(), contents, { name: "X", visibility: "private", parts: new Set(importParts) }, context()).ok).toBe(false);
  });
  it("asks for a Space before bringing characters", () => {
    const contents = copy();
    contents.lists.masks = [{ id: "k", spaceId: "home", by: "p1", author: "Noa Vega", name: "Lira", tagline: "", avatar: null, cover: null, color: "#ff0066", sections: [] }];
    const parts = new Set(["masks"] as const);
    expect(planItemsImport(world(), contents, { spaceId: null, parts }, context()).ok).toBe(false);
    const result = planItemsImport(world(), contents, { spaceId: "other", parts }, context());
    if (!result.ok) throw result.error;
    expect(run(world(), result.value).masks).toMatchObject([{ ownerId: me, spaceId: "other", name: "Lira", sections: [{ title: "Autoría original", text: "Noa Vega" }] }]);
  });
  it("points the pictures at the new files and drops the ones that did not come", () => {
    const found = new Map([[uuid(1), `local:${uuid(9)}`]]);
    const body = "[nhur:document:v1]\n" + JSON.stringify([
      { id: "a", type: "image", props: { url: `media:${uuid(1)}` }, children: [] },
      { id: "b", type: "image", props: { url: `media:${uuid(2)}` }, children: [] },
    ]);
    const linked = relinkFiles({ cover: `media:${uuid(2)}`, avatar: `media:${uuid(1)}`, images: [`local:${uuid(1)}`, `local:${uuid(2)}`], body }, found);
    expect(linked).toMatchObject({ cover: null, avatar: `local:${uuid(9)}`, images: [`local:${uuid(9)}`] });
    expect(linked.body).toContain(uuid(9));
    expect(linked.body).not.toContain(uuid(2));
  });
});

describe("moving a Channel", () => {
  const move = (state: SocialState, options: Parameters<typeof planChannelMove>[2]) => planChannelMove(state, "general", options, ids(), now);
  const must = (result: ReturnType<typeof move>) => {
    if (!result.ok) throw result.error;
    return result.value;
  };
  it("turns it into a Space with its look and rules, and invites whoever takes part", () => {
    const before = world(), done = run(before, must(move(before, { kind: "convert", name: "La Taberna", visibility: "private", invite: true })));
    const space = done.spaces.at(-1)!;
    expect(space).toMatchObject({ name: "La Taberna", rules: ["Sin prisa", "Con cariño"], presentation: { theme: { accent: "#ff0066" } } });
    expect(done.channels.find((channel) => channel.id === "general")!.archivedAt).toBe(now);
    expect(done.channelForwards).toMatchObject([{ channelId: "general", toSpaceId: space.id, invited: ["noa"] }]);
    expect(done.messages).toEqual(before.messages);
  });
  it("copies it to another Space and leaves the original alone", () => {
    const before = world(), done = run(before, must(move(before, { kind: "copy", toSpaceId: "other", invite: false })));
    expect(done.channels.at(-1)).toMatchObject({ spaceId: "other", name: "Taberna", kind: "roleplay" });
    expect(done.channels.find((channel) => channel.id === "general")).toEqual(before.channels[0]);
    expect(done.channelForwards).toBeUndefined();
  });
  it("keeps a closed Channel closed", () => {
    const state = world();
    state.channels[0].roleAccess = [{ roleId: "bard", read: true, write: true }];
    expect(run(state, must(move(state, { kind: "move", toSpaceId: "other", invite: false }))).channels.at(-1)!.access).toBe("invite");
  });
  it("needs permission on both sides", () => {
    expect(move(world("noa"), { kind: "convert", name: "X", visibility: "private", invite: false }).ok).toBe(false);
    const state = world();
    state.spaces[1].ownerId = "noa";
    expect(move(state, { kind: "copy", toSpaceId: "other", invite: false }).ok).toBe(false);
  });
  it("goes on after a cut without repeating anything", () => {
    const state = world(), plan = must(move(state, { kind: "convert", name: "La Taberna", visibility: "public", invite: true }));
    const half = run(state, { ...plan, steps: plan.steps.slice(0, 2) });
    const done = run(half, plan);
    expect(done.spaces).toHaveLength(3);
    expect(done.channelForwards).toHaveLength(1);
  });
  it("remembers how far it got, and forgets it at the end", () => {
    const state = world(), started = startTransfer(state, must(move(state, { kind: "copy", toSpaceId: "other", invite: false })));
    expect(transferDone(markTransfer(started, 1))).toBe(1);
    expect(transferDone(startTransfer(markTransfer(started, 1), { ...started.transfers![0], id: "next" }))).toBe(0);
    expect(endTransfer(started).transfers).toEqual([]);
  });
  it("finds the people and splits the rules", () => {
    const state = world();
    expect(channelPeople(state, state.channels[0])).toEqual(["noa"]);
    expect(splitRules("- Una\n\n* Dos")).toEqual(["Una", "Dos"]);
  });
});

describe("following a Channel that moved", () => {
  const moved = (invited: string[], visibility: "public" | "private"): SocialState => {
    const state = world();
    state.memberships = ["home"];
    state.spaces[1] = { ...state.spaces[1], ownerId: "noa", visibility };
    state.channelForwards = [{ channelId: "general", spaceId: "home", toSpaceId: "other", toChannelId: null, toName: "Taller", invited, movedBy: "noa", movedAt: now }];
    return state;
  };
  const follow: SocialMutation = { type: "channel_follow", channelId: "general" };
  it("lets in whoever was invited, or anyone if it is public", () => {
    const entered = applyMutation(moved([me], "private"), follow);
    expect(entered.ok && entered.value.memberships).toEqual(["home", "other"]);
    expect(applyMutation(moved([], "public"), follow).ok).toBe(true);
    expect(applyMutation(moved([], "private"), follow).ok).toBe(false);
  });
  it("stops whoever is banned there", () => {
    const state = moved([me], "public");
    state.moderationActions = [{ id: "a", spaceId: "other", targetId: me, actorId: "noa", kind: "ban", reason: "x", createdAt: now, expiresAt: null }];
    expect(applyMutation(state, follow).ok).toBe(false);
  });
  it("only a member of both can leave the address", () => {
    const state = world("noa");
    const forward = { channelId: "general", spaceId: "home", toSpaceId: "other", toChannelId: null, toName: "Taller", invited: [], movedBy: me, movedAt: now };
    expect(applyMutation(state, { type: "channel_forward", forward }).ok).toBe(false);
    expect(applyMutation(world(), { type: "channel_forward", forward }).ok).toBe(true);
    expect(applyMutation(world(), { type: "channel_forward", forward: { ...forward, invited: [me] } }).ok).toBe(false);
  });
});
