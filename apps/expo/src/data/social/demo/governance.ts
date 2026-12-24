import type { MeasureCase, Proposal, SocialMessage, SocialState } from "@nhur/domain";
import { demoPeople as people } from "./people";

const HOUR = 3_600_000, DAY = 24 * HOUR;
/** Something to decide in each part of the government of a Space. Dates count from the first opening, so nothing arrives expired. */
export const governanceDemo = (state: SocialState): SocialState => {
  const now = Date.now(), at = (time: number) => new Date(now + time).toISOString();
  const withdrawn: SocialMessage = {
    id: "demo-withdrawn", channelId: "pixel-plaza", authorId: people.kai.id, authorName: people.kai.name,
    body: "Eso lo hace un niño de cinco años con los ojos cerrados.", createdAt: at(-26 * HOUR),
  };
  const seller = { id: "example-seller", name: "Cursos Relámpago" };
  const advert: SocialMessage = {
    id: "demo-advert", channelId: "pixel-plaza", authorId: seller.id, authorName: seller.name,
    body: "¡Últimas plazas! Aprende a dibujar en tres días con mi curso. Hoy, a mitad de precio. Pedidme el enlace.", createdAt: at(-2 * HOUR),
  };
  const held: SocialMessage = {
    id: "demo-held", channelId: "pixel-plaza", authorId: people.bruma.id, authorName: people.bruma.name,
    body: "He subido el proceso entero aquí: https://ejemplo.net/bruma", createdAt: at(-HOUR),
  };
  const before = { member: true, staff: null, roleIds: [] };
  const cases: MeasureCase[] = [
    {
      id: "demo-case-kai", spaceId: "pixel", targetId: people.kai.id, targetName: people.kai.name, actorId: people.retro.id, byOwner: false, kind: "mute", ruleId: "pixel-respect", ruleTitle: "Da opiniones con respeto",
      reason: "Te burlaste de una persona que enseñaba su primer dibujo. Aquí se opina sobre el trabajo.", at: at(-25 * HOUR), expiresAt: at(6 * DAY), before,
      content: { kind: "message", id: withdrawn.id, excerpt: withdrawn.body, kept: withdrawn },
      appeal: { text: "Era una broma con un amigo, él también se rio. Entiendo que desde fuera suene mal, pero una semana me parece mucho.", at: at(-20 * HOUR) },
    },
    {
      id: "demo-case-me", spaceId: "academy", targetId: state.ownerId, targetName: state.profile.name, actorId: people.iris.id, byOwner: false, kind: "warn", ruleId: "rule-2", ruleTitle: "Pacta antes las escenas de conflicto.",
      reason: "Empezaste un duelo en la Biblioteca sin hablarlo antes con la otra persona. La próxima vez, escríbele primero.", at: at(-3 * DAY), expiresAt: null, before,
    },
  ];
  const proposals: Proposal[] = [
    {
      id: "demo-vote-palette", spaceId: "pixel", authorId: people.artesana.id, authorName: people.artesana.name, title: "Reto del mes de enero", detail: "Gana el tema con más votos y lo anunciamos en Novedades.",
      options: ["Ciudades bajo el agua", "Un personaje en 16 × 16", "Animales imposibles"], change: { kind: "other" }, createdAt: at(-DAY), closesAt: at(3 * DAY), quorum: 5, binding: false, tally: [4, 7, 2],
    },
    {
      id: "demo-vote-channel", spaceId: "academy", authorId: people.vega.id, authorName: people.vega.name, title: "Abrir el Canal Invernadero", detail: "Las escenas de botánica se pierden en la Biblioteca.",
      options: ["Sí", "No"], change: { kind: "channel", channelId: "5f0c1a52-7c0d-4f6e-9d0b-2a6c4f1b8e31", name: "Invernadero", description: "Plantas que no deberían moverse." }, createdAt: at(-2 * DAY), closesAt: at(5 * DAY), quorum: 10, binding: false, tally: [8, 3],
    },
    {
      id: "demo-vote-done", spaceId: "academy", authorId: people.kai.id, authorName: people.kai.name, title: "¿Turnos de 24 o de 48 horas?", detail: "", options: ["24 horas", "48 horas"], change: { kind: "other" },
      createdAt: at(-12 * DAY), closesAt: at(-9 * DAY), quorum: 10, binding: false, tally: [9, 17], result: { winner: 1, reason: "decided", at: at(-9 * DAY) },
    },
  ];
  const rules = [
    { id: "pixel-credit", title: "Comparte lo tuyo o acredita a su autor", detail: "Si no sabes de quién es, dilo.", example: "«Paleta de RetroPix, dibujo mío»." },
    { id: "pixel-respect", title: "Da opiniones con respeto", detail: "Habla del dibujo, no de quien lo hizo." },
    { id: "pixel-private", title: "No compartas información privada de otras personas", detail: "" },
  ];
  const academy = state.spaces.find((space) => space.id === "academy")?.rules ?? [];
  return {
    ...state,
    messages: [...state.messages, { ...withdrawn, body: "", deletedAt: at(-25 * HOUR), deletedBy: people.retro.id, moderationReason: cases[0].reason }, advert],
    spaces: state.spaces.map((space) => (space.id === "pixel" ? { ...space, rules: rules.map((rule) => (rule.detail ? `${rule.title}: ${rule.detail}` : rule.title)) } : space)),
    charters: [
      { id: "pixel", spaceId: "pixel", version: 1, rules, note: "", at: at(-40 * DAY), previous: [] },
      {
        id: "academy", spaceId: "academy", version: 2, rules: academy.map((title, index) => ({ id: `rule-${index + 1}`, title, detail: "" })), note: "Había dudas sobre los secretos.", at: at(-DAY),
        previous: [{ version: 1, rules: academy.slice(0, 2).map((title, index) => ({ id: `rule-${index + 1}`, title, detail: "" })), at: at(-90 * DAY) }],
      },
    ],
    charterAcceptances: [{ id: `academy:${state.ownerId}`, spaceId: "academy", userId: state.ownerId, version: 1, at: at(-80 * DAY) }],
    moderationActions: [...(state.moderationActions ?? []), { id: cases[0].id, spaceId: "pixel", targetId: people.kai.id, actorId: people.retro.id, kind: "mute", reason: cases[0].reason, createdAt: cases[0].at, expiresAt: cases[0].expiresAt }],
    measureCases: cases,
    measureLog: [
      { id: "demo-log-1", spaceId: "academy", kind: "mute", ruleTitle: "Pacta antes las escenas de conflicto.", day: at(-6 * DAY).slice(0, 10), days: 7, outcome: "reduced" },
      { id: "demo-log-2", spaceId: "academy", kind: "remove", ruleTitle: "Un personaje por casa hasta el segundo trimestre.", day: at(-15 * DAY).slice(0, 10), days: 0, outcome: "lifted" },
      { id: "demo-log-3", spaceId: "academy", kind: "ban", ruleTitle: "", day: at(-31 * DAY).slice(0, 10), days: null, outcome: "standing" },
    ],
    memberReports: [
      ...(state.memberReports ?? []),
      // Its author has deleted the message, so it is only here and not in the Channel that everyone opens first.
      { id: "demo-report-threat", spaceId: "pixel", userId: people.vega.id, userName: people.vega.name, reason: "Me lo escribió después de perder el reto. Lo ha borrado, pero no quiero que se repita.", category: "threat", excerpt: "Como vuelvas a presentarte, te vas a arrepentir.", createdAt: at(-HOUR) },
      { id: "demo-report-seller", spaceId: "pixel", userId: seller.id, userName: seller.name, reason: "Pone el mismo anuncio en todos los Canales.", category: "spam", messageId: advert.id, channelId: advert.channelId, excerpt: advert.body, createdAt: at(-HOUR) },
    ],
    memberNotes: [{ id: "demo-note-kai", spaceId: "pixel", userId: people.kai.id, authorId: people.retro.id, body: "Hablé con él por privado en noviembre. Responde bien si se le explica.", at: at(-35 * DAY) }],
    spaceFilters: [{
      id: "pixel", spaceId: "pixel",
      filters: [
        { kind: "words", on: false, action: "hold", list: [], limit: 1 }, { kind: "links", on: true, action: "hold", list: ["youtube.com", "lospec.com"], limit: 1 },
        { kind: "mentions", on: true, action: "pause", list: [], limit: 6 }, { kind: "repetition", on: true, action: "pause", list: [], limit: 4 }, { kind: "newcomer_images", on: false, action: "hold", list: [], limit: 24 },
      ],
    }],
    heldMessages: [{ id: held.id, spaceId: "pixel", message: held, action: "hold", reasons: [{ kind: "links", found: "ejemplo.net" }], at: held.createdAt }],
    proposals,
    successions: [{ id: "orbit", spaceId: "orbit", heirIds: [state.ownerId], at: at(-60 * DAY) }],
  };
};
