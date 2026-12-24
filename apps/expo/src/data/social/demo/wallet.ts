import { blocksToText } from "@nhur/blocks";
import type { SocialEntry } from "@nhur/domain";

/** Paid Entry of a fictional creator, to try unlocking and sending support. */
export const sampleSupportEntry = (createdAt: string): SocialEntry => ({
  id: "demo-lx-kit",
  spaceId: "pixel",
  channelId: null,
  authorId: "example-retro",
  authorName: "RetroPix",
  title: "Kit de creación · ejemplo LX",
  body: blocksToText([
    { id: "intro", type: "text", props: { content: "Una plantilla compartida para organizar un proyecto creativo.", fontSize: 20 }, children: [] },
    { id: "tasks", type: "checklist", props: { items: [{ id: "one", text: "Definir el objetivo", done: false }, { id: "two", text: "Compartir el primer avance", done: false }] }, children: [] },
    { id: "support", type: "donation", props: { title: "Apoya el siguiente recurso", goal: 100 }, children: [] },
  ]),
  kind: "template",
  audience: "global",
  unlockPrice: 10,
  creatorPlan: "glow",
  art: null,
  createdAt,
});

/** Company for the previews of a look, so that the difference has something to stand next to. */
export const previewCompany = {
  before: "Vega Astral",
  after: "Bruma",
  question: "¿Quién abre la escena de esta noche?",
  answer: "Yo. Guardadme sitio junto al fuego.",
} as const;
