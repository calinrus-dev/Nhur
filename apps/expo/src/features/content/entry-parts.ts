import { coverFocus, entryPlainText, textToBlocks } from "@nhur/blocks";
import { readingMinutes, readQuestion, type Block, type PollQuestion } from "@nhur/domain";
import { documentPictures, type EntryPicture } from "@/blocks/renderer/pictures";

export interface EntryParts {
  blocks: Block[];
  /** First sentences, without headings, tags or the wire format. */
  excerpt: string;
  pictures: EntryPicture[];
  /** Part of the cover that stays in view. */
  focus: number;
  questions: { blockId: string; question: PollQuestion }[];
  link: { url: string; label: string } | null;
  minutes: number;
}
const parsed = new Map<string, EntryParts>();
/** Cards ask for the same bodies again and again while scrolling, so the last ones are kept. */
export function entryParts(body: string): EntryParts {
  const known = parsed.get(body);
  if (known) return known;
  const blocks = textToBlocks(body);
  const prose = blocks.flatMap(({ type, props }) => {
    if (type === "quote") return [String(props.text)];
    if (type !== "text" && type !== "callout") return [];
    return props.textStyle === "section" || props.textStyle === "subsection" ? [] : [String(props.content)];
  });
  const link = blocks.find((block) => block.type === "link");
  const parts: EntryParts = {
    blocks,
    excerpt: prose.join(" ").replace(/(?:^|\s)#[\p{L}\p{N}_-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 320),
    pictures: documentPictures(blocks),
    focus: coverFocus(blocks),
    questions: blocks.flatMap((block) => {
      const question = readQuestion(block);
      return question ? [{ blockId: block.id, question }] : [];
    }),
    link: link ? { url: String(link.props.url), label: String(link.props.label) } : null,
    minutes: readingMinutes(entryPlainText(body)),
  };
  if (parsed.size > 150) parsed.delete(parsed.keys().next().value!);
  parsed.set(body, parts);
  return parts;
}
