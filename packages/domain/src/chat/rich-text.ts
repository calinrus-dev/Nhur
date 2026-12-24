export interface RichSpan {
  text: string;
  bold?: true;
  italic?: true;
  /** Order of the hidden fragment inside the message, so each one opens on its own. */
  spoiler?: number;
  link?: string;
  mention?: true;
  tag?: true;
}
type Style = Pick<RichSpan, "bold" | "italic" | "spoiler">;

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const trailing = /[.,;:!?)\]}'"»]+$/;
/** Splits a message into styled fragments. `names` are the people mentioned, whose names may have spaces. */
export function parseRichText(body: string, names: readonly string[] = []): RichSpan[] {
  const people = [...names].sort((a, b) => b.length - a.length).map(literal);
  const token = new RegExp(
    [
      "\\|\\|([\\s\\S]+?)\\|\\|",
      "\\*\\*(\\S(?:[\\s\\S]*?\\S)?)\\*\\*",
      "\\*(\\S(?:[^*\\n]*?\\S)?)\\*",
      "((?:https?:\\/\\/|www\\.|nhur:\\/)[^\\s<>\"|*]+)",
      `(@(?:${[...people.map((name) => name + "(?![\\p{L}\\p{N}_])"), "[\\p{L}\\p{N}_][\\p{L}\\p{N}_-]*"].join("|")}))`,
      "(#[\\p{L}\\p{N}_][\\p{L}\\p{N}_-]*)",
    ].join("|"),
    "giu",
  );
  const spans: RichSpan[] = [];
  let hidden = 0;
  const push = (span: RichSpan) => {
    if (span.text) spans.push(span);
  };
  const read = (text: string, style: Style) => {
    let from = 0;
    for (const match of text.matchAll(token)) {
      const [whole, spoiler, bold, italic, link, mention, tag] = match;
      const at = match.index;
      // An address or a hashtag glued to a word, such as `a@b` or `C#`, is plain text.
      if ((mention || tag) && at > 0 && /[\p{L}\p{N}_/]/u.test(text[at - 1])) continue;
      push({ text: text.slice(from, at), ...style });
      from = at + whole.length;
      if (spoiler) read(spoiler, { ...style, spoiler: style.spoiler ?? hidden++ });
      else if (bold) read(bold, { ...style, bold: true });
      else if (italic) read(italic, { ...style, italic: true });
      else if (link) {
        const address = link.replace(trailing, "");
        push({ text: address, ...style, link: /^www/i.test(address) ? "https://" + address : address });
        push({ text: link.slice(address.length), ...style });
      } else if (mention) push({ text: mention, ...style, mention: true });
      else push({ text: tag, ...style, tag: true });
    }
    push({ text: text.slice(from), ...style });
  };
  read(body, {});
  return spans;
}
/** Text without marks, for previews and screen readers. Hidden fragments stay hidden. */
export const plainText = (body: string) =>
  parseRichText(body)
    .map((span) => (span.spoiler === undefined ? (span.link?.startsWith("nhur:") ? "Enlace de Nhur" : span.text) : "▒".repeat(Math.min(6, span.text.length))))
    .join("");

const emoji = /(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*)/gu;
/** How many emojis a message has when it has nothing else, or 0. */
export function emojiCount(body: string) {
  const found = body.match(emoji);
  return found && !body.replace(emoji, "").trim() ? found.length : 0;
}

export interface Mentionable { userId: string; name: string }
/** Accounts whose `@name` appears in the text. */
export const mentionsIn = (body: string, people: readonly Mentionable[]) => {
  const spans = parseRichText(body, people.map((person) => person.name)).filter((span) => span.mention);
  const written = new Set(spans.map((span) => span.text.slice(1).toLocaleLowerCase("es")));
  return people.filter((person) => written.has(person.name.toLocaleLowerCase("es"))).map((person) => person.userId);
};
/** The `@…` being written just before the cursor. */
export function mentionQuery(text: string, cursor: number): { from: number; query: string } | null {
  const match = /(?:^|[\s(¿¡])@([^\s@]{0,30})$/u.exec(text.slice(0, cursor));
  return match ? { from: cursor - match[1].length - 1, query: match[1] } : null;
}
export const foldText = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
