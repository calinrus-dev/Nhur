import { catalogDestination } from "@/features/social/content-links";

type CatalogHref = NonNullable<ReturnType<typeof catalogDestination>>;
type TextPart = { text: string; offset: number };

export type SocialTextPart = TextPart & (
  | { kind: "text" | "mention" | "hashtag" }
  | { kind: "external"; href: string }
  | { kind: "catalog"; href: CatalogHref }
);

const candidates =
  /(?:(?:https?|nhur):\/\/|www\.)[^\s<>"“”‘’«»\p{Cc}\p{Cf}]+|[@#][\p{L}\p{M}\p{N}_-]+/giu;
const boundary = /[\s([{'"«“‘¿¡,;.!?]/u;
const terminalPunctuation = /[.,!?;:¿¡…]$/u;
const closingMarks = { ")": "(", "]": "[", "}": "{" } as const;

function trimLink(text: string) {
  const excess = { ")": 0, "]": 0, "}": 0 };
  for (const mark of Object.keys(excess) as (keyof typeof excess)[]) {
    for (const letter of text) {
      if (letter === mark) excess[mark]++;
      else if (letter === closingMarks[mark]) excess[mark]--;
    }
  }
  let end = text.length;
  while (end > 0) {
    const last = text[end - 1];
    if (terminalPunctuation.test(last)) end--;
    else if (last in excess && excess[last as keyof typeof excess]-- > 0) end--;
    else break;
  }
  return text.slice(0, end);
}

function destination(candidate: string, offset: number): SocialTextPart | undefined {
  const text = trimLink(candidate);
  if (text.includes("\\") || /^(?:https?|nhur):\/\/[/:?#]/i.test(text)) return undefined;
  let url: URL;
  try {
    url = new URL(/^www\./i.test(text) ? "https://" + text : text);
  } catch {
    return undefined;
  }
  if (!url.hostname || url.username || url.password) return undefined;
  if (url.protocol === "https:" || url.protocol === "http:") {
    return { kind: "external", text, offset, href: url.href };
  }
  if (url.protocol === "nhur:" && !url.port && !url.hash && !url.pathname.replace(/^\/$/, "")) {
    const params = [...url.searchParams];
    const resource = url.hostname.toLowerCase();
    const href = params.length === 1 && params[0][0] === resource
      ? catalogDestination(resource, params[0][1])
      : undefined;
    if (href) return { kind: "catalog", text, offset, href };
  }
  return undefined;
}

export function socialTextParts(value: string, autoLink = false): SocialTextPart[] {
  const parts: SocialTextPart[] = [];
  let offset = 0;
  for (const match of value.matchAll(candidates)) {
    const token = match[0];
    const index = match.index;
    if (index > 0 && !boundary.test(value[index - 1])) continue;
    const kind = token[0] === "@" ? "mention" : token[0] === "#" ? "hashtag" : undefined;
    const part: SocialTextPart | undefined = kind
      ? { kind, text: token, offset: index }
      : autoLink
        ? destination(token, index)
        : undefined;
    if (!part) continue;
    if (index > offset) parts.push({ kind: "text", text: value.slice(offset, index), offset });
    parts.push(part);
    offset = index + part.text.length;
  }
  if (offset < value.length) parts.push({ kind: "text", text: value.slice(offset), offset });
  return parts;
}
