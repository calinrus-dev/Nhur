import { emptySocialState, type SocialEntry, type SocialMessage, type SocialState } from "../social/model";
import type { SocialComment } from "../social/features";
import { markConversation, mutedConversations } from "../chat/marks";
import { FILTERS_ACTOR } from "../governance/measures";
import type { MeasureCase, MeasureKind } from "../governance/types";
import type { ChannelForward } from "../portability/types";
import type { AgeRecord, ContentRating, SensitiveReason } from "../safety/types";
import { pushFor, pushTarget, type PushEvent } from "./push";
import lines from "./push-lines.json";

const at = "2026-12-24T10:00:00.000Z", NOON = 12;
const born = (years: number): AgeRecord => ({ birthDate: `${new Date().getUTCFullYear() - years}-01-01`, declaredAt: at });
const mark = (age: ContentRating["age"], ...reasons: SensitiveReason[]): ContentRating => ({ age, reasons });
const say = (extra: Partial<SocialMessage> = {}): SocialMessage =>
  ({ id: "m", channelId: "c", authorId: "ana", authorName: "Ana", body: "El tesoro está en el faro", createdAt: at, ...extra });
const comment = (extra: Partial<SocialComment> = {}): SocialComment =>
  ({ id: "k", target: "entry", targetId: "e", spaceId: "s", parentId: "mine", authorId: "ana", authorName: "Ana", body: "El tesoro está en el faro", createdAt: at, likes: [], ...extra });
const measure = (kind: MeasureKind, extra: Partial<MeasureCase> = {}): MeasureCase =>
  ({ id: "x", spaceId: "s", targetId: "me", targetName: "Yo", byOwner: false, kind, ruleId: null, ruleTitle: "", reason: "Un insulto a Leo", at, expiresAt: null, ...extra });
const forward = (extra: Partial<ChannelForward> = {}): ChannelForward =>
  ({ channelId: "c", spaceId: "s", toSpaceId: "new", toChannelId: null, toName: "Taller", invited: ["me"], movedBy: "ana", movedAt: at, ...extra });
const entry: SocialEntry = { id: "e", spaceId: "s", channelId: null, authorId: "leo", authorName: "Leo", title: "Título", body: "Hola", art: null, createdAt: at };
function world(extra: Partial<SocialState> = {}): SocialState {
  return {
    ...emptySocialState("me"),
    age: born(30),
    spaces: [{ id: "s", name: "Faro", description: "", category: "", art: "role", accent: "cyan", rules: [], visibility: "public", ownerId: "ana" }],
    channels: [{ id: "c", spaceId: "s", name: "General", description: "" }],
    memberships: ["s"],
    conversations: [{ id: "g", name: "Viernes de rol", description: "", spaceId: null, channelId: null, kind: "text", access: "private", ownerId: "ana", participantIds: ["ana", "me", "leo"] }],
    directContacts: [{ userId: "ana", name: "Ana", canSend: true, hasHistory: true }],
    messages: [say({ id: "own", authorId: "me", authorName: "Yo" }), say({ id: "leo", authorId: "leo" })],
    entries: [entry],
    comments: [comment({ id: "mine", parentId: null, authorId: "me" }), comment({ id: "theirs", parentId: null, authorId: "leo" })],
    ...extra,
  };
}
const message = (extra?: Partial<SocialMessage>): PushEvent => ({ kind: "message", message: say(extra) });
const direct = { channelId: "dm:ana" }, named = { mentions: ["me"] }, answer = { replyTo: { id: "own", authorName: "Yo", preview: "Hola" } };
const rated = (rating: ContentRating) => ({ icon: "", layout: "list" as const, welcome: "", slowMode: 0, requireReview: false, allowLinks: true, roles: [], rating });

describe("who is told, and where it leads", () => {
  test.each<[string, PushEvent, string, string, object]>([
    ["a direct", message(direct), "Ana", "El tesoro está en el faro", { to: "chat", id: "dm:ana", message: "m" }],
    ["a mention", message(named), "Ana te mencionó en General · Faro", "El tesoro está en el faro", { to: "chat", id: "c", message: "m" }],
    ["an answer, also with a mention", message({ ...answer, ...named }), "Ana te respondió en General · Faro", "El tesoro está en el faro", { to: "chat", id: "c", message: "m" }],
    ["a mention in a group", message({ ...named, channelId: "g" }), "Ana te mencionó en Viernes de rol", "El tesoro está en el faro", { to: "chat", id: "g", message: "m" }],
    ["a character", message({ ...named, mask: { id: "k", name: "Nara", avatar: null, color: "#ffffff" } }), "Nara te mencionó en General · Faro", "El tesoro está en el faro", { to: "chat", id: "c", message: "m" }],
    ["an answer to a comment", { kind: "comment", comment: comment() }, "Ana respondió a tu comentario", "El tesoro está en el faro", { to: "entry", id: "e", comment: "k" }],
    ["an answer on a wall", { kind: "comment", comment: comment({ target: "profile", targetId: "leo" }) }, "Ana respondió a tu comentario", "El tesoro está en el faro", { to: "wall", id: "leo", space: "s" }],
    ["a group", { kind: "group", conversationId: "g", byId: "ana" }, "Ana te ha añadido a un grupo", "Viernes de rol", { to: "chat", id: "g" }],
    ["a Space", { kind: "move", forward: forward() }, "Ana te invita a un Entorno", "El Canal General ahora es un Entorno: «Taller».", { to: "chat", id: "c" }],
    ["a measure", { kind: "measure", measure: measure("mute") }, "Faro ha silenciado tus mensajes", "Lee el motivo y pide una revisión si no estás de acuerdo.", { to: "measure", id: "x" }],
    ["its appeal", { kind: "measure", measure: measure("ban", { appeal: { text: "No fui yo", at, decision: { outcome: "lifted", reply: "Tenías razón", at } } }) }, "Han respondido a tu recurso en Faro", "Toca para leer la respuesta.", { to: "measure", id: "x" }],
  ])("%s", (_name, event, title, body, target) => {
    const push = pushFor(world(), event, NOON);
    expect(push).toMatchObject({ title, body, target });
    expect(pushTarget(JSON.parse(JSON.stringify(push!.target)))).toEqual(target);
  });

  test.each<[string, PushEvent]>([
    ["what is said to nobody", message()],
    ["what is said to a group", message({ channelId: "g" })],
    ["a mention of someone else", message({ mentions: ["leo"] })],
    ["an answer to someone else", message({ replyTo: { id: "leo", authorName: "Leo", preview: "Hola" } })],
    ["what I say", message({ ...named, ...answer, authorId: "me" })],
    ["what was deleted", message({ ...named, deletedAt: at })],
    ["a comment that answers nobody", { kind: "comment", comment: comment({ parentId: null }) }],
    ["a comment that answers someone else", { kind: "comment", comment: comment({ parentId: "theirs" }) }],
    ["my own group", { kind: "group", conversationId: "g", byId: "me" }],
    ["a move without an invitation", { kind: "move", forward: forward({ invited: ["leo"] }) }],
    ["a measure about someone else", { kind: "measure", measure: measure("ban", { targetId: "leo" }) }],
    ["the pause of a filter", { kind: "measure", measure: measure("mute", { actorId: FILTERS_ACTOR }) }],
  ])("not %s", (_name, event) => expect(pushFor(world(), event, NOON)).toBeNull());

  const everything = [message(direct), message(named), message(answer), message({ ...named, channelId: "g" }), { kind: "comment", comment: comment() }, { kind: "group", conversationId: "g", byId: "ana" }, { kind: "move", forward: forward() }] as PushEvent[];
  test("nothing from someone who is blocked", () => {
    for (const event of everything) expect(pushFor(world({ blocked: ["ana"] }), event, NOON)).toBeNull();
  });
  test("nothing from a silenced conversation, not even a mention", () => {
    for (const [id, event] of [["c", message(named)], ["c", { kind: "move", forward: forward() }], ["dm:ana", message(direct)], ["g", message({ ...named, channelId: "g" })], ["g", { kind: "group", conversationId: "g", byId: "ana" }]] as [string, PushEvent][]) {
      const silent = markConversation(world(), id, "muted", true);
      expect(silent.ok && mutedConversations(silent.value)).toEqual([id]);
      expect(silent.ok && pushFor(silent.value, event, NOON)).toBeNull();
      expect(silent.ok && pushFor(silent.value, message({ ...named, channelId: id === "c" ? "g" : "c" }), NOON)).not.toBeNull();
    }
  });
  test("nothing from where this account does not get in", () => {
    const [channel] = world().channels;
    expect(pushFor(world({ memberships: [] }), message(named), NOON)).toBeNull();
    expect(pushFor(world({ channels: [{ ...channel, access: "invite", memberIds: ["leo"] }] }), message(named), NOON)).toBeNull();
    expect(pushFor(world({ conversations: [] }), message({ ...named, channelId: "g" }), NOON)).toBeNull();
    expect(pushFor(world({ entries: [{ ...entry, reviewStatus: "hidden" }] }), { kind: "comment", comment: comment() }, NOON)).toBeNull();
  });
  test("a minor is not told anything between ten at night and eight", () => {
    const every = [...everything, { kind: "measure", measure: measure("ban") }] as PushEvent[];
    for (const event of every) {
      expect([21, 22, 3, 7, 8].map((hour) => !!pushFor(world({ age: born(16) }), event, hour))).toEqual([true, false, false, false, true]);
      expect(pushFor(world(), event, 3)).not.toBeNull();
      expect(pushFor(world({ age: { declaredAt: at, refused: true } }), event, NOON)).toBeNull();
    }
  });
});

describe("what is covered stays covered", () => {
  const secret = /tesoro|faro/;
  const [space] = world().spaces, [channel] = world().channels;
  const shows: SocialState["sensitive"] = { spoiler: "show", violence: "show" };
  test.each<[string, Partial<SocialState>, PushEvent, string]>([
    ["a marked direct", {}, message({ ...direct, rating: mark(0, "spoiler") }), "Mensaje tapado · Destripe"],
    ["a mark that this device shows", { sensitive: shows }, message({ ...direct, rating: mark(0, "spoiler") }), "Mensaje tapado · Destripe"],
    ["a marked mention", {}, message({ ...named, rating: mark(16, "violence") }), "Mensaje tapado · +16 · Violencia"],
    ["a Channel with a mark", { channels: [{ ...channel, rating: mark(16, "violence") }] }, message(named), "Mensaje tapado · +16 · Violencia"],
    ["a Space with a mark, and the one of the message", { spaces: [{ ...space, presentation: rated(mark(16, "violence")) }] }, message({ ...answer, rating: mark(0, "spoiler") }), "Mensaje tapado · +16 · Violencia · Destripe"],
    ["the comments of a marked Entry", { entries: [{ ...entry, rating: mark(0, "spoiler") }] }, { kind: "comment", comment: comment() }, "Mensaje tapado · Destripe"],
  ])("%s", (_name, extra, event, body) => {
    const push = pushFor(world(extra), event, NOON)!;
    expect(push.body).toBe(body);
    expect(push.title + push.body).not.toMatch(secret);
  });
  test("what is not for this age is not even announced", () => {
    const adult = mark(18, "violence"), older = mark(16, "violence");
    for (const event of [message({ ...direct, rating: adult }), message({ ...named, rating: adult })]) expect(pushFor(world(), event, NOON)).toBeNull();
    expect(pushFor(world({ age: born(15) }), message({ ...direct, rating: older }), NOON)).toBeNull();
    expect(pushFor(world({ age: undefined }), message({ ...direct, rating: older }), NOON)).toBeNull();
    expect(pushFor(world({ age: born(15), channels: [{ ...channel, rating: older }] }), message(named), NOON)).toBeNull();
    const closed = { ...space, id: "new", presentation: rated(adult) };
    expect(pushFor(world({ spaces: [space, closed] }), { kind: "move", forward: forward() }, NOON)).toBeNull();
  });
  test("hidden fragments do not travel", () => {
    expect(pushFor(world(), message({ ...direct, body: "Fue ||el tesoro|| del ||faro||" }), NOON)!.body).not.toMatch(secret);
    expect(pushFor(world(), { kind: "comment", comment: comment({ body: "Fue ||el tesoro||" }) }, NOON)!.body).not.toMatch(secret);
  });
  test("a measure does not tell its reason", () => {
    for (const kind of ["remove", "warn", "mute", "kick", "ban"] as const) {
      const push = pushFor(world(), { kind: "measure", measure: measure(kind, { content: { kind: "message", id: "own", excerpt: "El tesoro" } }) }, NOON)!;
      expect(push.title + push.body).not.toMatch(/insulto|Leo|tesoro/);
    }
  });
});

// The server says the same: scripts/push-backend.test.mjs reads this table too.
test.each(lines)("says $says", ({ body, says }) => expect(pushFor(world(), message({ ...direct, body }), NOON)!.body).toBe(says));
test("rolls and long texts fit in one line", () => {
  expect(pushFor(world(), message({ ...direct, kind: "roll", body: "-", roll: { formula: "1d20", dice: [17], sides: 20, modifier: 0, total: 17, label: "Ataque" } }), NOON)!.body).toBe("🎲 Ataque · 1d20 = 17");
  expect(pushFor(world(), message({ ...direct, body: "a".repeat(4000) }), NOON)!.body).toBe("a".repeat(179) + "…");
});

test("what comes back from the phone is not trusted", () => {
  for (const data of [null, "chat", {}, { to: "chat" }, { to: "chat", id: 7 }, { to: "chat", id: "x".repeat(161) }, { to: "settings", id: "a" }, { to: "entry", id: "e" }]) expect(pushTarget(data)).toBeNull();
  expect(pushTarget({ to: "chat", id: "c", message: 3, url: "https://a.es" })).toEqual({ to: "chat", id: "c" });
});
