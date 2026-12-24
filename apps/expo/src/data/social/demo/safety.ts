import { encodeMedia, type Block, type ContentRating, type SocialMessage, type SocialState } from "@nhur/domain";
import { blocksToText } from "@nhur/blocks";
import { demoPeople as people } from "./people";

const mark = (age: ContentRating["age"], ...reasons: ContentRating["reasons"]): ContentRating => ({ age, reasons });
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const image = (id: string, asset: string, caption: string, rating?: ContentRating): Block =>
  ({ id, type: "image", props: { url: `asset:${asset}`, alt: caption, caption, ...(rating ? { rating } : {}) }, children: [] });

const said = (id: string, channelId: string, who: { id: string; name: string }, minutes: number, body: string, rating: ContentRating): SocialMessage =>
  ({ id, channelId, authorId: who.id, authorName: who.name, body, createdAt: ago(minutes), rating });
const messages: SocialMessage[] = [
  said("demo-care-spoiler", "academy-library", people.iris, 40, "Ya he llegado al final del diario: quien tocaba el piano era la propia jefatura.", mark(0, "spoiler")),
  // The picture is one of those that `demoPictures` brings with the app.
  said("demo-care-picture", "pixel-process", people.bruma, 80, encodeMedia({ kind: "image", id: "d0000000-0000-4000-8000-000000000005", name: "Dragón herido", mime: "image/webp", size: 1 }), mark(16, "gore")),
];

const marks: Record<"channels" | "entries" | "masks" | "wikiPages", Record<string, ContentRating>> = {
  channels: { "academy-tower": mark(16, "horror") },
  entries: { "demo-academy-diary": mark(0, "spoiler") },
  masks: { "mask-orrin": mark(16, "violence") },
  // Set by the team of the Space, so its author can only make it stricter.
  wikiPages: { "wiki-dama": { ...mark(0, "distress"), team: true } },
};
const marked = <T extends { id: string }>(rows: T[] | undefined, found: Record<string, ContentRating>) =>
  rows?.map((row) => (found[row.id] ? { ...row, rating: found[row.id] } : row));

/** One example of each case of `docs/AGE.md`. The person of the demonstration is an adult without a check, so +18 is closed. */
export const safetyDemo = (state: SocialState): SocialState => ({
  ...state,
  age: { birthDate: `${new Date().getUTCFullYear() - 28}-01-01`, declaredAt: ago(60 * 24 * 90) },
  spaces: [
    ...state.spaces.map((space) =>
      space.id === "sector9" && space.presentation ? { ...space, presentation: { ...space.presentation, rating: mark(16, "violence", "language") } } : space),
    {
      id: "midnight", name: "La hora de los lobos", category: "Escritura", art: "world", accent: "rose", visibility: "public", ownerId: people.kai.id, memberCount: 312, onlineCount: 9,
      description: "Relato de terror para personas adultas. Se escribe despacio y se avisa antes de cada escena.",
      rules: ["Avisa de lo que trae tu texto.", "Nada de sexo explícito.", "Se puede parar una escena sin dar explicaciones."],
      presentation: { icon: "", layout: "list", welcome: "Deja la luz encendida.", slowMode: 0, requireReview: false, allowLinks: true, roles: [], tagline: "Después de las tres, nadie llama por error", cover: "asset:world", language: "es", tags: ["terror", "relato"], rating: mark(18, "horror", "gore") },
    },
  ],
  channels: [
    ...marked(state.channels, marks.channels)!,
    { id: "midnight-fire", spaceId: "midnight", name: "Junto al fuego", description: "Relatos cortos, de uno en uno.", kind: "text", position: 0, icon: "flame" },
  ],
  entries: [
    ...marked(state.entries, marks.entries)!,
    {
      id: "demo-care-pictures", spaceId: "role", channelId: null, authorId: people.iris.id, authorName: people.iris.name, title: "Dos láminas para la campaña", art: null, format: "blog", createdAt: ago(60 * 30), tags: ["Ilustración"], likeCount: 64,
      body: blocksToText([
        { id: "t1", type: "text", props: { content: "La primera es la llegada al paso. La segunda es la batalla, y por eso va tapada: quien quiera verla solo tiene que tocarla." }, children: [] },
        image("i1", "valley", "El paso, antes de la nevada"),
        image("i2", "dragon", "Lo que esperaba al otro lado", mark(16, "violence", "gore")),
      ]),
    },
    {
      id: "demo-care-midnight", spaceId: "midnight", channelId: "midnight-fire", authorId: people.kai.id, authorName: people.kai.name, title: "La casa que respiraba", art: "world", format: "blog", createdAt: ago(60 * 12), tags: ["Terror"],
      body: "Al principio pensamos que era el viento.\n\nLuego contamos los segundos entre una bocanada y la siguiente, y siempre eran cuatro.",
    },
  ],
  masks: marked(state.masks, marks.masks),
  wikiPages: marked(state.wikiPages, marks.wikiPages),
  messages: [...state.messages, ...messages],
});
