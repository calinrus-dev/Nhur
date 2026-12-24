import { applyMutation, emptySocialState, type SocialMutation, type SocialState } from "../social/model";
import { decodeTheme, encodeTheme, isSafeLink, themePresets } from "./index";

const me = "me";
function world(): SocialState {
  const state = emptySocialState(me);
  const space = { description: "d", category: "Arte", art: "world", accent: "cyan", rules: [], visibility: "public" } as const;
  state.spaces = [
    { ...space, id: "mine", name: "Mío", ownerId: me, rules: [] },
    { ...space, id: "other", name: "Ajeno", ownerId: "someone", moderators: [me], rules: [] },
  ];
  state.memberships = ["mine", "other"];
  return state;
}
const run = (state: SocialState, mutation: SocialMutation) => {
  const result = applyMutation(state, mutation);
  if (!result.ok) throw result.error;
  return result.value;
};

describe("theme codes", () => {
  it("brings back every preset, also from the middle of a message", () => {
    for (const { theme } of themePresets) expect(decodeTheme(`mira: ${encodeTheme(theme)} ¿te gusta?`)).toEqual({ ok: true, value: theme });
  });
  it("leaves private pictures out and rejects foreign text", () => {
    const shared = decodeTheme(encodeTheme({ ...themePresets[0].theme, backdropImage: "local:0b0f5a3e-0000-4000-8000-000000000000" }));
    expect(shared.ok && shared.value.backdropImage).toBeNull();
    expect(decodeTheme("nhur-tema:1:rojo").ok).toBe(false);
  });
});

describe("space operations", () => {
  it("merges the presentation and keeps what the change does not name", () => {
    const first = run(world(), { type: "space_update", spaceId: "mine", patch: { presentation: { tagline: "Hola" } } });
    const next = run(first, { type: "space_update", spaceId: "mine", patch: { name: "Nuevo", presentation: { language: "es" } } });
    expect(next.spaces[0]).toMatchObject({ name: "Nuevo", description: "d", presentation: { tagline: "Hola", language: "es", roles: [] } });
  });
  it("needs permission and valid content", () => {
    expect(applyMutation(world(), { type: "space_update", spaceId: "other", patch: { name: "No" } }).ok).toBe(false);
    const home = [{ id: "a", kind: "links" as const, links: [{ label: "x", url: "javascript:alert(1)" }] }];
    expect(applyMutation(world(), { type: "space_update", spaceId: "mine", patch: { presentation: { home } } }).ok).toBe(false);
    expect(isSafeLink("https://user@example.com")).toBe(false);
  });
  it("removes staff duties on leaving and never orphans a Space", () => {
    const next = run(world(), { type: "space_leave", spaceId: "other" });
    expect(next.memberships).toEqual(["mine"]);
    expect(next.spaces[1].moderators).toEqual([]);
    expect(applyMutation(world(), { type: "space_leave", spaceId: "mine" }).ok).toBe(false);
  });
});
