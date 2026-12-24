import { textToBlocks, visibleBlocksPlainText } from "@nhur/blocks";
import {
  blockUnlocked,
  canReadEntry,
  entryUnlocked,
  type Block,
  type SocialEntry,
  type SocialState,
} from "@nhur/domain";
export function visibleEntryBlocks(
  state: SocialState,
  entry: SocialEntry,
): Block[] {
  if (!entryUnlocked(state, entry) || !canReadEntry(state, entry)) return [];
  const visible = (blocks: Block[]): Block[] =>
    blocks.flatMap((b) =>
      b.type === "locked"
        ? blockUnlocked(state, entry.id, b.id)
          ? visible(b.children ?? [])
          : []
        : [b.children?.length ? { ...b, children: visible(b.children) } : b],
    );
  return visible(textToBlocks(entry.body));
}
export function searchableEntryText(state: SocialState, entry: SocialEntry) {
  const blocks = visibleEntryBlocks(state, entry);
  return blocks.length ? visibleBlocksPlainText(blocks) : "";
}
export function entryImages(state: SocialState, entry: SocialEntry) {
  const images: Block[] = [];
  function visit(blocks: Block[]) {
    for (const b of blocks) {
      if (b.type === "image") images.push(b);
      visit(b.children ?? []);
    }
  }
  visit(visibleEntryBlocks(state, entry));
  return images;
}
export const profileHandle = (name: string) =>
  name
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]/g, "");
function normalizeSearchText(value: string) {
  return value
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/n\u0303|[\u0300-\u036f]/g, (match) =>
      match === "n\u0303" ? "ñ" : "",
    );
}
interface IndexedEntry {
  authorHandle: string;
  authorId: string;
  tags: string;
  fields: string;
  body?: string;
}
type SearchToken =
  | { kind: "mention"; word: string; handle: string }
  | { kind: "tag"; word: string }
  | { kind: "text"; word: string };
/** One search index per immutable account snapshot. Grants change with the snapshot. */
export function entrySearchFor(state: SocialState) {
  const index = new WeakMap<SocialEntry, IndexedEntry>();
  function indexedOf(entry: SocialEntry) {
    let meta = index.get(entry);
    if (!meta) {
      const tags = (entry.tags ?? []).map(normalizeSearchText);
      meta = {
        authorHandle: profileHandle(entry.authorName),
        authorId: entry.authorId.toLocaleLowerCase("es"),
        tags: tags.map((t) => "#" + t).join("\n"),
        fields: [
          normalizeSearchText(entry.title),
          normalizeSearchText(entry.authorName),
          normalizeSearchText(entry.category ?? ""),
          ...tags,
        ].join("\n"),
      };
      index.set(entry, meta);
    }
    return meta;
  }
  function bodyOf(entry: SocialEntry, meta: IndexedEntry) {
    if (meta.body === undefined)
      meta.body = normalizeSearchText(searchableEntryText(state, entry));
    return meta.body;
  }
  return (query: string) => {
    const rawWords = query.trim().split(/\s+/).filter(Boolean);
    const tokens: SearchToken[] = [];
    let invalid = false;
    for (const raw of rawWords) {
      const word = normalizeSearchText(raw);
      if (!word) {
        invalid = true;
        break;
      }
      if (word.startsWith("@")) {
        const handle = profileHandle(word.slice(1));
        if (!handle) {
          invalid = true;
          break;
        }
        tokens.push({ kind: "mention", word, handle });
      } else if (word.startsWith("#")) {
        if (!word.replace(/^#+/, "")) {
          invalid = true;
          break;
        }
        tokens.push({ kind: "tag", word });
      } else {
        tokens.push({ kind: "text", word });
      }
    }
    return (entry: SocialEntry) => {
      if (!canReadEntry(state, entry)) return false;
      if (invalid) return false;
      if (!tokens.length) return true;
      const meta = indexedOf(entry);
      return tokens.every((token) => {
        if (token.kind === "mention") {
          return (
            meta.authorHandle.includes(token.handle) ||
            meta.authorId.includes(token.handle) ||
            bodyOf(entry, meta).includes(token.word)
          );
        }
        if (token.kind === "tag") {
          return (
            meta.tags.includes(token.word) ||
            bodyOf(entry, meta).includes(token.word)
          );
        }
        return (
          meta.fields.includes(token.word) ||
          bodyOf(entry, meta).includes(token.word)
        );
      });
    };
  };
}
export function matchesContent(state: SocialState, entry: SocialEntry, query: string) {
  return entrySearchFor(state)(query)(entry);
}
export function hasRestrictedBlocks(state: SocialState, entry: SocialEntry) {
  const walk = (blocks: Block[]): boolean =>
    blocks.some(
      (b) =>
        (b.type === "locked" && !blockUnlocked(state, entry.id, b.id)) ||
        walk(b.children ?? []),
    );
  return walk(textToBlocks(entry.body));
}
