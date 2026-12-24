import { ok, type Failure, type Result } from "@nhur/core";
import { messageImageCount } from "../social/message-content";
import type { SocialMessage, SocialState } from "../social/model";
import { hasSpacePermission } from "../social/roles";
import { FILTERS_ACTOR, isSteward } from "./measures";
import { fits, HOUR, no, put, spaceOf, type Op } from "./shared";
import { filterActions, filterKinds, type FilterAction, type FilterKind, type HeldMessage, type SpaceFilter } from "./types";

export const PAUSE_MINUTES = 10;
export const filterLimits = { list: 200, term: 60, mentions: [2, 50], repetition: [2, 20], newcomer_images: [1, 720] } as const;
/** What each filter does until the Space changes it. They all start off. */
export const defaultFilters: readonly SpaceFilter[] = [
  { kind: "words", on: false, action: "hold", list: [], limit: 1 },
  { kind: "links", on: false, action: "hold", list: ["youtube.com", "youtu.be", "wikipedia.org"], limit: 1 },
  { kind: "mentions", on: false, action: "pause", list: [], limit: 6 },
  { kind: "repetition", on: false, action: "pause", list: [], limit: 4 },
  { kind: "newcomer_images", on: false, action: "hold", list: [], limit: 24 },
];
/** Lists to start from. Each Space edits its own. */
export const wordPacks: readonly { name: string; words: readonly string[] }[] = [
  { name: "Insultos", words: ["gilipollas", "subnormal", "retrasado", "retrasada", "maricón", "zorra", "puta", "hijo de puta", "imbécil", "mátate"] },
  { name: "Timos", words: ["gana dinero rápido", "nitro gratis", "robux gratis", "inversión garantizada", "duplica tus criptos", "verifica tu cuenta aquí", "has ganado un premio"] },
];
/** Rules of the Space with every filter present, in a fixed order. */
export const filtersOf = (state: SocialState, spaceId: string): SpaceFilter[] => {
  const saved = state.spaceFilters?.find((item) => item.spaceId === spaceId)?.filters;
  return defaultFilters.map((filter) => saved?.find((item) => item.kind === filter.kind) ?? filter);
};

/** ` two words ` in lower case, without accents nor signs. Loose letters are joined, so «t o n t o» also counts. */
function plainWords(text: string) {
  const words = text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const joined: string[] = [];
  let loose = "";
  for (const word of [...words, ""]) {
    if (word.length === 1) loose += word;
    else {
      if (loose) joined.push(loose);
      loose = "";
      if (word) joined.push(word);
    }
  }
  return ` ${joined.join(" ")} `;
}
/** Whether a term is in there, as such or spelled with loose letters. In «t o n t o y» the neighbour joins the same run, so the run only has to contain it. */
function says(text: string, body: string, term: string) {
  const plain = plainWords(term), joined = plain.replaceAll(" ", "");
  if (!joined) return false;
  const runs = body.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().match(/(?<![\p{L}\p{N}])[\p{L}\p{N}](?:[^\p{L}\p{N}]+[\p{L}\p{N}](?![\p{L}\p{N}]))+/gu) ?? [];
  return text.includes(plain) || (joined.length > 3 && runs.some((run) => run.replace(/[^\p{L}\p{N}]+/gu, "").includes(joined)));
}
const domainsIn = (text: string) => [...text.matchAll(/(?:https?:\/\/|\bwww\.)(?:[^\s/@]*@)?(?:www\.)?([^\s/:?#]+)/gi)].map((match) => match[1].toLowerCase().replace(/\.+$/, ""));

/** What the filters look at. The server and the app build it with `filterSample`. */
export interface FilterSample {
  body: string;
  mentions: number;
  images: number;
  at: string;
  /** Null when nobody knows, and then the person is not a newcomer. */
  joinedAt: string | null;
  /** Earlier messages of the same person in the Space. */
  recent: { body: string; at: string }[];
}
export interface FilterMatch { kind: FilterKind; action: FilterAction; /** The word, the domain or the amount. */ found: string }
/** Every filter that a message sets off. Pure: the server uses the same one before publishing. */
export function evaluateFilters(filters: readonly SpaceFilter[], sample: FilterSample): FilterMatch[] {
  const time = Date.parse(sample.at), text = plainWords(sample.body);
  const look: Record<FilterKind, (filter: SpaceFilter) => string | null> = {
    words: ({ list }) => list.find((word) => says(text, sample.body, word)) ?? null,
    links: ({ list }) => domainsIn(sample.body).find((domain) => !list.some((allowed) => domain === allowed || domain.endsWith(`.${allowed}`))) ?? null,
    mentions: ({ limit }) => (sample.mentions >= limit ? String(sample.mentions) : null),
    repetition: ({ limit }) => {
      if (!text.trim()) return null;
      const equal = 1 + sample.recent.filter((item) => time - Date.parse(item.at) <= 10 * 60_000 && plainWords(item.body) === text).length;
      return equal >= limit ? String(equal) : null;
    },
    newcomer_images: ({ limit }) => (sample.images > 0 && sample.joinedAt && time - Date.parse(sample.joinedAt) < limit * HOUR ? String(sample.images) : null),
  };
  return filters.flatMap((filter) => {
    const found = filter.on ? look[filter.kind](filter) : null;
    return found === null ? [] : [{ kind: filter.kind, action: filter.action, found }];
  });
}
/** The most severe of what they ask for, or null when the message goes through. */
export const filterOutcome = (matches: readonly FilterMatch[]): FilterAction | null =>
  [...filterActions].reverse().find((action) => matches.some((match) => match.action === action)) ?? null;

export function filterSample(state: SocialState, spaceId: string, message: SocialMessage): FilterSample {
  const channels = new Set(state.channels.filter((channel) => channel.spaceId === spaceId).map((channel) => channel.id));
  return {
    body: message.body,
    mentions: message.mentions?.length ?? 0,
    images: messageImageCount(message.body),
    at: message.createdAt,
    joinedAt: state.spaceProfiles?.find((profile) => profile.spaceId === spaceId && profile.userId === message.authorId)?.joinedAt ?? null,
    recent: state.messages.filter((item) => item.authorId === message.authorId && item.id !== message.id && !item.deletedAt && channels.has(item.channelId)).map((item) => ({ body: item.body, at: item.createdAt })),
  };
}
/** Whether an edit would say what the Space filters. The rest of the filters look at what is sent, and this was already sent. */
export function editFiltered(state: SocialState, spaceId: string, message: SocialMessage, body: string): boolean {
  const space = spaceOf(state, spaceId);
  if (!space || isSteward(state, space, message.authorId)) return false;
  const spoken = filtersOf(state, spaceId).filter(({ kind }) => kind === "words" || kind === "links");
  return ["hold", "pause"].includes(filterOutcome(evaluateFilters(spoken, filterSample(state, spaceId, { ...message, body }))) ?? "");
}
/** Publishes a message that already passed every other check, unless a filter withholds it. The team is never filtered. */
export function publishFiltered(state: SocialState, spaceId: string, message: SocialMessage): SocialState {
  const space = spaceOf(state, spaceId), published = { ...state, messages: put(state.messages, message) };
  if (!space || isSteward(state, space, message.authorId)) return published;
  const matches = evaluateFilters(filtersOf(state, spaceId), filterSample(state, spaceId, message));
  const action = filterOutcome(matches);
  if (!action) return published;
  const held: HeldMessage = { id: message.id, spaceId, message, action, reasons: matches.map(({ kind, found }) => ({ kind, found })), at: message.createdAt };
  const next = { ...(action === "flag" ? published : state), heldMessages: put(state.heldMessages, held) };
  if (action !== "pause") return next;
  const expiresAt = new Date(Date.parse(message.createdAt) + PAUSE_MINUTES * 60_000).toISOString(), reason = "Pausa automática de diez minutos. El equipo mirará tu mensaje.";
  const pause = { id: `pause:${message.id}`, spaceId, targetId: message.authorId, reason, expiresAt };
  return {
    ...next,
    moderationActions: put(state.moderationActions, { ...pause, actorId: FILTERS_ACTOR, kind: "mute", createdAt: message.createdAt }),
    measureCases: put(state.measureCases, { ...pause, targetName: message.authorName, actorId: FILTERS_ACTOR, byOwner: false, kind: "mute", ruleId: null, ruleTitle: "", at: message.createdAt }),
  };
}

export function saveFilters(state: SocialState, { spaceId, filters }: Op<"filters_save">): Result<SocialState, Failure> {
  const space = spaceOf(state, spaceId);
  if (!space || !hasSpacePermission(state, space, "manage_space")) return no("Necesitas permiso para cambiar los filtros.");
  if (new Set(filters.map((filter) => filter.kind)).size !== filters.length || filters.some((filter) => !filterKinds.includes(filter.kind) || !filterActions.includes(filter.action)))
    return no("Hay un filtro que no se puede usar.");
  for (const { kind, list, limit } of filters) {
    if (list.length > filterLimits.list || list.some((term) => !fits(term, 1, filterLimits.term))) return no("Una lista admite hasta 200 elementos de 60 caracteres.");
    const range = kind === "words" || kind === "links" ? null : filterLimits[kind];
    if (range && (!Number.isSafeInteger(limit) || limit < range[0] || limit > range[1])) return no("Revisa la cantidad del filtro.");
  }
  const clean = filters.map((filter) => ({ ...filter, list: [...new Set(filter.list.map((term) => term.trim().toLowerCase()))] }));
  return ok({ ...state, spaceFilters: put(state.spaceFilters, { id: spaceId, spaceId, filters: clean }) });
}
