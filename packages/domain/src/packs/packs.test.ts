import { applyMutation, emptySocialState, type SocialMutation, type SocialState } from "../social/model";
import { themePresets } from "../spaces/presets";
import {
  decodePack, encodePack, housePacks, isSharedPicture, packFile, pieceFrom, planOperations, planPieces, previewIds, readPack, readPackFile, rememberCopy, startPacks,
  type PackContent, type Piece, type PieceSource, type PlanOptions, type ReadOptions,
} from "./index";

const me = "me", at = "2026-12-24T10:00:00.000Z";
const foreign: ReadOptions = { picture: isSharedPicture, body: (body) => body };
const media = "media:0b0f5a3e-0000-4000-8000-000000000000";
function world(): SocialState {
  const state = emptySocialState(me);
  const space = { description: "Un sitio", category: "Arte", art: "world", accent: "cyan", rules: ["Sé amable"], visibility: "public" } as const;
  state.spaces = [
    { ...space, id: "mine", name: "Mío", ownerId: me, rules: [...space.rules] },
    { ...space, id: "other", name: "Ajeno", ownerId: "someone", rules: [...space.rules] },
  ];
  state.memberships = ["mine", "other"];
  return state;
}
const newId = previewIds();
const options = (extra: Partial<PlanOptions> = {}): PlanOptions => ({ newId, at, ...extra });
const value = <T>(result: { ok: true; value: T } | { ok: false; error: Error }): T => {
  if (!result.ok) throw result.error;
  return result.value;
};
const run = (state: SocialState, operations: SocialMutation[]) => operations.reduce((now, operation) => value(applyMutation(now, operation)), state);
const plan = (state: SocialState, pieces: Piece[], extra?: Partial<PlanOptions>, spaceId = "mine") => value(planPieces(state, pieces, { spaceId }, options(extra)));
const pack = (pieces: unknown[]): unknown => ({ title: "Prueba", description: "", cover: null, author: "Alguien", pieces });
const channel = (extra: object = {}): Piece => ({ kind: "channel", name: "Taller", content: { name: "Taller", description: "", ...extra } });

describe("packs of the house", () => {
  it("make a whole Space without a single refusal", () => {
    for (const house of startPacks()) {
      const made = value(planPieces(world(), house.pieces, { create: { name: "Nuevo", visibility: "public" } }, options()));
      expect(made.steps.filter((step) => step.problem || step.replaces)).toEqual([]);
      const next = run(world(), planOperations(made)), space = next.spaces.find((item) => item.id === made.spaceId)!;
      const names = next.channels.filter((item) => item.spaceId === space.id).map((item) => item.name);
      expect(new Set(names).size).toBe(names.length);
      if (!names.includes("General")) expect(names.length).toBe(made.steps.filter((step) => step.kind === "channel").length);
      expect(space.presentation?.theme).toBeDefined();
    }
  });
  it("pass the same check as a pack from outside, and survive the trip as a code and as a file", () => {
    for (const { title, description, cover, author, pieces } of housePacks()) {
      const content: PackContent = { title, description, cover, author, pieces };
      const checked = value(readPack(content, foreign));
      expect(value(decodePack(`mira esto: ${encodePack(content)} ¡pruébalo!`, foreign))).toEqual(checked);
      expect(value(readPackFile(packFile(content), foreign))).toEqual(checked);
    }
  });
  it("never give power over the team", () => {
    for (const house of housePacks()) for (const piece of house.pieces) if (piece.kind === "roles") for (const role of piece.content.roles) expect(role.permissions).toEqual([]);
  });
});

describe("a pack from someone else", () => {
  it("drops what it does not know and the pictures that would not open", () => {
    const read = value(readPack(pack([{ ...channel({ ownerId: "x", cover: media }), id: "evil" }]), foreign));
    expect(read.pieces).toEqual([{ kind: "channel", name: "Taller", content: { name: "Taller", description: "", cover: null } }]);
  });
  it("is refused whole when one part is not valid", () => {
    const home = (section: object) => ({ kind: "home", name: "Inicio", content: { sections: [section], cover: null, tagline: "", welcome: "" } });
    const hostile = [
      [], [{ kind: "admin", name: "x", content: {} }], [{ kind: "__proto__", name: "x", content: {} }],
      [channel({ name: "x".repeat(61) })], [channel({ customColor: "red;" })], [channel({ slowMode: 1e9 })],
      [home({ kind: "links", links: [{ label: "x", url: "javascript:alert(1)" }] })], [home({ kind: "script" })],
      [{ kind: "roles", name: "x", content: { roles: [{ name: "Dios", color: "cyan", rank: 5000 }] } }],
      [{ kind: "roles", name: "x", content: { roles: [{ name: "Dios", color: "cyan", permissions: ["own_server"] }] } }],
      [{ kind: "space", name: "x", content: { pieces: [{ kind: "space", name: "y", content: { pieces: [] } }] } }],
    ];
    for (const pieces of hostile) expect(readPack(pack(pieces), foreign).ok).toBe(false);
    expect(readPack(pack([{ kind: "blocks", name: "x", content: { body: "?" } }]), { ...foreign, body: () => null }).ok).toBe(false);
  });
  it("cannot be a broken or a swollen code", () => {
    const code = encodePack({ title: "x", description: "", cover: null, author: "", pieces: [channel()] });
    for (const text of ["", "nhur-pack:1:", "nhur-pack:1:AAAA", code.slice(0, -20), "nhur-pack:9:AAAA"]) expect(decodePack(text, foreign).ok).toBe(false);
    // One letter, and then pairs of bytes that ask to repeat it 18 times: 340 KB that would become 3 MB.
    const bomb = btoa("\xfea" + "\0\x0f".repeat(7) + ("\xff" + "\0\x0f".repeat(8)).repeat(20_000)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
    expect(decodePack(`nhur-pack:1:${bomb}`, foreign).ok).toBe(false);
  });
});

describe("using pieces in a Space", () => {
  it("names the team permissions of a role and only gives them when asked to", () => {
    const roles: Piece = { kind: "roles", name: "Roles", content: { roles: [{ name: "Jefa", color: "rose", rank: 899, permissions: ["ban_members"] }] } };
    const quiet = plan(world(), [roles]), loud = plan(world(), [roles], { teamPermissions: true });
    expect(quiet.steps[0]).toMatchObject({ permissions: ["ban_members"], operations: [{ role: { permissions: [] } }] });
    expect(loud.steps[0].warning).toContain("vetar");
    expect(loud.steps[0].operations).toMatchObject([{ role: { permissions: ["ban_members"] } }]);
  });
  it("closes a Channel whose roles do not exist there instead of opening it to everybody", () => {
    const limited = channel({ roles: [{ role: "Equipo", read: true, write: true }] });
    const alone = plan(world(), [limited]);
    expect(alone.steps[0].warning).toBeDefined();
    expect(run(world(), planOperations(alone)).channels[0]).toMatchObject({ access: "invite" });
    const role: Piece = { kind: "roles", name: "Roles", content: { roles: [{ name: "equipo", color: "cyan" }] } };
    const together = run(world(), planOperations(plan(world(), [limited, role])));
    expect(together.channels[0].access).toBeUndefined();
    expect(together.channels[0].roleAccess).toHaveLength(1);
  });
  it("says what it replaces, keeps what is there and leaves out what is not wanted", () => {
    const theme = (index: number): Piece => ({ kind: "theme", name: themePresets[index].name, content: { theme: themePresets[index].theme } });
    const state = run(world(), planOperations(plan(world(), [theme(0), channel()])));
    const again = plan(state, [theme(1), channel()]);
    expect(again.steps.map((step) => [step.label, !!step.replaces])).toEqual([["Aspecto", true], ["Canal «Taller 2»", false]]);
    const kept = run(state, planOperations(plan(state, [theme(1), channel()], { skip: ["0"] })));
    expect(kept.spaces.find((space) => space.id === "mine")?.presentation?.theme).toEqual(themePresets[0].theme);
    expect(kept.channels.map((item) => item.name)).toEqual(["Taller", "Taller 2"]);
  });
  it("does nothing without permission, and says why", () => {
    const refused = plan(world(), [channel()], {}, "other");
    expect(refused.steps[0]).toMatchObject({ operations: [], problem: expect.any(String) });
  });
  it("keeps the tree of a wiki and reuses the categories that already exist", () => {
    const page = (title: string) => ({ title, summary: "", body: "Hola", infobox: [], tags: [], cover: null });
    const wiki: Piece = { kind: "wiki", name: "Wiki", content: { pages: [], categories: [{ name: "Lugares", description: "", icon: "map", cover: null, pages: [page("Norte")], children: [{ name: "Ríos", description: "", icon: "waves", cover: null, pages: [page("Lento")], children: [] }] }] } };
    const once = run(world(), planOperations(plan(world(), [wiki])));
    const twice = run(once, planOperations(plan(once, [wiki])));
    expect(twice.wikiCategories?.map((item) => [item.name, !!item.parentId])).toEqual([["Lugares", false], ["Ríos", true]]);
    expect(twice.wikiPages?.map((item) => item.title)).toEqual(["Norte", "Lento", "Norte 2", "Lento 2"]);
  });
});

describe("copying", () => {
  const take = (state: SocialState, source: PieceSource) => pieceFrom(state, source);
  it("takes a whole Space without its people or its identifiers, and it can be made again", () => {
    const made = value(planPieces(world(), housePacks()[0].pieces, { create: { name: "Origen", visibility: "public" } }, options()));
    const state = run(world(), planOperations(made)), role = state.spaces[2].presentation!.roles[0];
    role.memberIds.push(me, "secret-person");
    const piece = value(take(state, { kind: "space", spaceId: made.spaceId })), text = JSON.stringify(piece);
    for (const secret of ["secret-person", role.id, made.spaceId]) expect(text).not.toContain(secret);
    const copy = value(planPieces(world(), [piece], { create: { name: "Copia", visibility: "private" } }, options()));
    expect(copy.steps.filter((step) => step.problem)).toEqual([]);
    expect(copy.steps.map((step) => step.label).slice(1)).toEqual(made.steps.map((step) => step.label).slice(1));
  });
  it("only takes what is yours or what you run", () => {
    const state = world();
    state.channels = [{ id: "c", spaceId: "other", name: "Privado", description: "", access: "invite" }];
    state.masks = [{ id: "m", ownerId: "someone", spaceId: "other", name: "Bruma", tagline: "", avatar: null, cover: null, color: "#112233", updatedAt: at, sections: [{ id: "a", kind: "fields", title: "Datos", fields: [{ label: "Edad", value: "300" }] }] }];
    expect(take(state, { kind: "channel", channelId: "c" }).ok).toBe(false);
    expect(take(state, { kind: "space", spaceId: "other" }).ok).toBe(false);
    expect(take(state, { kind: "mask", maskId: "m", as: "character" }).ok).toBe(false);
    expect(value(take(state, { kind: "mask", maskId: "m", as: "sheet" }))).toMatchObject({ content: { sections: [{ fields: [{ label: "Edad", value: "" }] }] } });
  });
  it("remembers the last twenty, each one once", () => {
    let state = world();
    for (let index = 0; index < 25; index++) state = rememberCopy(state, { id: String(index), at, spaceId: null, piece: channel({ topic: String(index) }) });
    state = rememberCopy(state, { id: "again", at, spaceId: null, piece: channel({ topic: "10" }) });
    expect(state.copies).toHaveLength(20);
    expect(state.copies![0].id).toBe("again");
    expect(state.copies!.filter((copy) => JSON.stringify(copy.piece).includes('"10"'))).toHaveLength(1);
  });
});
