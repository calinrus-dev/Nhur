import type { Catalog } from "../es";

export const shell: Catalog["shell"] = {
  presence: { online: "Online", away: "Away", invisible: "Invisible" },
  status: {
    title: "Your status",
    subtitle: "Shown to anyone who opens your profile",
    presence: "Presence",
    emoji: "Emoji",
    doing: "What you are up to",
    placeholder: "What are you up to?",
    save: "Save",
    clear: "Clear my status",
    ideas: [["🌙", "Drawing"], ["✍️", "Writing"], ["🎲", "In a game"], ["🎧", "Listening to music"], ["📚", "Studying"], ["☕", "Back soon"], ["💬", "Up for a chat"], ["😴", "Resting"]],
  },
  map: {
    global: ["Home brings it together", "What waits for you and what people post. Your Spaces sit next to it."],
    spaces: ["Every Space is a home", "With Channels to talk in, a wiki and its own people."],
    chats: ["Chats are yours", "Private messages, only with people you choose."],
  },
};
