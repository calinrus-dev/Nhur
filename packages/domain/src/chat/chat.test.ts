import { emptySocialState, type SocialMessage, type SocialState } from "../social/model";
import { encodeMedia } from "../social/message-content";
import { messageRights } from "./access";
import { parseCommand, suggestCommands } from "./commands";
import { rollDice } from "./dice";
import { chatHandlers } from "./handlers";
import { searchMessages } from "./preview";
import { emojiCount, mentionQuery, mentionsIn, parseRichText, plainText } from "./rich-text";
import { callsForMe, chatRows, looseEmojis, rowOfMessage } from "./timeline";

const at = (minute: number) => new Date(2026, 8, 20, 10, minute).toISOString();
const say = (id: string, minute: number, extra: Partial<SocialMessage> = {}): SocialMessage => ({
  id, channelId: "c", authorId: "a", authorName: "Ana", body: "Hola", createdAt: at(minute), ...extra,
});
function world(messages: SocialMessage[], ownerId = "me"): SocialState {
  return {
    ...emptySocialState(ownerId),
    spaces: [{ id: "s", name: "S", description: "", category: "", art: "role", accent: "cyan", rules: [], visibility: "public", ownerId: "boss", moderators: ["mod"] }],
    channels: [{ id: "c", spaceId: "s", name: "C", description: "" }],
    memberships: ["s"],
    messages,
  };
}

it("reads commands, dice and plain text", () => {
  expect(parseCommand("/yo abre la puerta")).toEqual({ kind: "action", body: "abre la puerta" });
  expect(parseCommand("/dado 2d6+3 sigilo")).toEqual({ kind: "roll", request: { count: 2, sides: 6, modifier: 3 }, label: "sigilo" });
  expect(parseCommand("/dado percepción")).toEqual({ kind: "roll", request: { count: 1, sides: 20, modifier: 0 }, label: "percepción" });
  expect(parseCommand("/dado 500d6")).toHaveProperty("problem");
  expect(parseCommand("/dado 2d6x")).toHaveProperty("problem");
  expect(parseCommand("/ooc")).toHaveProperty("problem");
  expect(parseCommand("/etc/hosts")).toEqual({ kind: "text", body: "/etc/hosts" });
  expect(suggestCommands("/na").map((command) => command.name)).toEqual(["narrar"]);
});
it("adds the modifier to the dice", () => {
  const roll = rollDice({ count: 3, sides: 6, modifier: -2 }, "", () => 0.999);
  expect(roll).toEqual({ formula: "3d6-2", dice: [6, 6, 6], sides: 6, modifier: -2, total: 16 });
});
it("styles text without touching addresses", () => {
  expect(parseRichText("**hola** *tú* ||fin **real**|| https://a.es/x_y. #arte a@b")).toEqual([
    { text: "hola", bold: true }, { text: " " }, { text: "tú", italic: true }, { text: " " },
    { text: "fin ", spoiler: 0 }, { text: "real", spoiler: 0, bold: true }, { text: " " },
    { text: "https://a.es/x_y", link: "https://a.es/x_y" }, { text: "." }, { text: " " }, { text: "#arte", tag: true }, { text: " a@b" },
  ]);
  expect(parseRichText("2 * 3 * 4")).toEqual([{ text: "2 * 3 * 4" }]);
  expect(plainText("**a** ||bc||")).toBe("a ▒▒");
});
it("finds people whose names have spaces", () => {
  const people = [{ userId: "n", name: "Noa · Cartógrafa" }, { userId: "k", name: "Kai" }];
  expect(mentionsIn("Hola @noa · cartógrafa y @Kaiser", people)).toEqual(["n"]);
  expect(mentionQuery("ven @ka", 7)).toEqual({ from: 4, query: "ka" });
  expect(mentionQuery("correo@ka", 9)).toBeNull();
});
it("counts messages made only of emojis", () => {
  expect([emojiCount("🔥❤️ 👩‍🚀"), emojiCount("🔥 sí"), emojiCount("12"), emojiCount("🇪🇸")]).toEqual([3, 0, 0, 1]);
});
it("groups a turn by voice and five minutes", () => {
  const mask = { id: "m", name: "Ilven", avatar: null, color: "#FFFFFF" };
  const rows = chatRows([say("1", 0), say("2", 2), say("3", 3, { mask }), say("4", 20, { mask })], "4");
  expect(rows.map((row) => (row.kind === "message" ? [row.id, row.first, row.last] : row.kind))).toEqual([
    "day", ["1", true, false], ["2", false, true], ["3", true, true], "unread", ["4", true, true],
  ]);
});
it("reacts once per person and drops empty reactions", () => {
  const react = (state: SocialState, on: boolean) => chatHandlers.message_react(state, { type: "message_react", messageId: "1", emoji: "🐉", on });
  const first = react(world([say("1", 0)]), true);
  expect(first.ok && first.value.messages[0].reactions).toEqual({ "🐉": ["me"] });
  const last = first.ok && react(first.value, false);
  expect(last && last.ok && last.value.messages[0].reactions).toEqual({});
  expect(chatHandlers.message_react(world([say("1", 0)]), { type: "message_react", messageId: "1", emoji: "hola", on: true }).ok).toBe(false);
});
it("lets the team remove messages of others and forgets their content", () => {
  const remove = (ownerId: string) =>
    chatHandlers.message_delete(
      { ...world([say("1", 0, { reactions: { "🔥": ["me"] } })], ownerId), pins: [{ channelId: "c", messageId: "1", pinnedBy: "mod", pinnedAt: at(1) }] },
      { type: "message_delete", messageId: "1", at: at(5) },
    );
  expect(remove("me").ok).toBe(false);
  const done = remove("mod");
  expect(done.ok && done.value.messages[0]).toMatchObject({ body: "", deletedAt: at(5) });
  expect(done.ok && done.value.messages[0]).not.toHaveProperty("deletedBody");
  expect(done.ok && done.value.pins).toEqual([]);
});
it("edits only own text messages", () => {
  const own = say("1", 0, { authorId: "me" });
  expect(messageRights(world([own]), own).edit).toBe(true);
  expect(messageRights(world([own]), { ...own, kind: "roll" }).edit).toBe(false);
  expect(messageRights(world([own]), say("2", 0)).edit).toBe(false);
});
it("never finds what is hidden", () => {
  const state = world([say("1", 0, { body: "El dragón" }), say("2", 1, { body: "dragon", maxViews: 1 }), say("3", 2, { body: "Vi ||un dragón||" })]);
  expect(searchMessages(state, state.messages, "DRAGON").map((message) => message.id)).toEqual(["1"]);
});
it("joins the bubbles of a turn and stops at a reaction or a loose emoji", () => {
  const rows = chatRows([say("1", 0), say("2", 1, { reactions: { "🔥": ["b"] } }), say("3", 2), say("4", 3, { body: "🔥" }), say("5", 4)]);
  expect(rows.flatMap((row) => (row.kind === "message" ? [row.joined] : []))).toEqual([false, true, false, false, false]);
  expect([looseEmojis(say("1", 0, { body: "🔥🔥" })), looseEmojis(say("1", 0, { body: "🔥", maxViews: 1 }))]).toEqual([2, 0]);
});
it("gathers consecutive pictures in one row", () => {
  const picture = (id: string, minute: number, extra: Partial<SocialMessage> = {}) =>
    say(id, minute, { body: encodeMedia({ kind: "image", id: `00000000-0000-4000-8000-00000000000${id}`, name: id, mime: "image/png", size: 1 }), ...extra });
  const rows = chatRows([picture("1", 0), picture("2", 1), picture("3", 2), picture("4", 3, { maxViews: 1 }), say("5", 4)], "3");
  expect(rows.flatMap((row) => (row.kind === "message" ? [[row.id, row.album?.length ?? 1, row.last]] : []))).toEqual([["1", 2, true], ["3", 1, false], ["4", 1, false], ["5", 1, true]]);
  expect(rowOfMessage(rows, "2")).toBe(1);
});
it("knows when what is unread speaks to me", () => {
  const mine = say("1", 0, { authorId: "me" });
  expect(callsForMe(world([mine, say("2", 1), say("3", 2)]), "c", 2)).toBe(false);
  expect(callsForMe(world([mine, say("2", 1, { mentions: ["me"] }), say("3", 2)]), "c", 1)).toBe(false);
  expect(callsForMe(world([mine, say("2", 1, { mentions: ["me"] }), say("3", 2)]), "c", 2)).toBe(true);
  expect(callsForMe(world([mine, say("2", 1, { replyTo: { id: "1", authorName: "Yo", preview: "Hola" } })]), "c", 1)).toBe(true);
  expect(callsForMe(world([]), "dm:x", 1)).toBe(true);
});
