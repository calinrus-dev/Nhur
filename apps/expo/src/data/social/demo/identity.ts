import { localDay, type MaskSection, type MemberTitle, type ProfileCard, type SpaceProfile, type SocialMask, type SocialState } from "@nhur/domain";
import { demoPeople } from "./people";

type Person = keyof typeof demoPeople;
interface Local { bio: string; reputation: number; streak: number; titles?: MemberTitle[]; followers?: number }

const gold = "#F5B942", rose = "#F472B6", sky = "#38BDF8", leaf = "#4ADE80", violet = "#A78BFA", ember = "#FB7185";

const people: Record<Person, Local> = {
  me: { bio: "Dibujo de noche y escribo cuando llueve.", reputation: 245, streak: 4 },
  artesana: { bio: "Escenarios pequeños con mucha luz. Pregunta sin miedo por las paletas.", reputation: 2450, streak: 31, followers: 1284, titles: [{ text: "Maestra del dithering", color: sky }] },
  noa: { bio: "Cartógrafa de mundos que aún no existen. Dirijo campañas los viernes.", reputation: 5600, streak: 64, followers: 3120, titles: [{ text: "Narradora", color: gold }, { text: "Guardiana del mapa", color: leaf }] },
  retro: { bio: "8 bits, paciencia infinita y café frío.", reputation: 1320, streak: 12, followers: 640, titles: [{ text: "Archivista", color: violet }] },
  luna: { bio: "Hago bucles hasta que uno me hace llorar.", reputation: 880, streak: 9, followers: 915, titles: [{ text: "Oído fino", color: rose }] },
  kai: { bio: "Juego al antagonista con cariño. Siempre pactamos antes.", reputation: 610, streak: 6, followers: 388 },
  iris: { bio: "Tinta, acuarela y personajes con secretos.", reputation: 1750, streak: 18, followers: 2046, titles: [{ text: "Ilustradora de la posada", color: ember }] },
  bruma: { bio: "Entro poco, leo todo.", reputation: 95, streak: 2, followers: 57 },
  teo: { bio: "Sintetizadores de segunda mano y ciencia ficción lenta.", reputation: 390, streak: 3, followers: 212 },
  vega: { bio: "Recién llegada. Busco compañía para una primera aventura.", reputation: 40, streak: 1, followers: 19 },
};
const nicknames: Record<string, Partial<Record<Person, string>>> = {
  pixel: { me: "PixelViajero" },
  orbit: { me: "LunaEco_Fan" },
};

/**
 * Public card of each person: what they keep on top, what they wear and the mood of their page.
 * Nobody wears more than their plan in `content.ts` allows, apart from the bubbles, which anyone can buy.
 */
const cards: Partial<Record<Person, ProfileCard>> = {
  me: {
    pronouns: "él / elle",
    status: { emoji: "🌙", text: "Dibujando cielos" },
    cover: "asset:valley",
    links: [{ label: "Mi galería", url: "https://example.com/galeria" }],
    cosmetics: { name: "plain", frame: "none", aura: "none" },
    pins: [
      { kind: "mask", id: "mask-mine-aster" },
      { kind: "entry", id: "demo-first-sheet" },
      { kind: "quote", text: "Llegué por los píxeles y me quedé por la gente." },
      { kind: "space", id: "pixel" },
      { kind: "image", picture: "asset:planet", caption: "Boceto de anoche" },
      { kind: "wiki", id: "wiki-vael" },
      { kind: "link", label: "Mi galería", url: "https://example.com/galeria" },
    ],
  },
  artesana: {
    pronouns: "ella",
    status: { emoji: "🎨", text: "Abierta a revisar paletas esta tarde" },
    photo: "asset:pixel",
    cover: "asset:valley",
    theme: { accent: "#22D3EE", accentAlt: "#FF5DA2", backdrop: "grid" },
    links: [{ label: "Paletas", url: "https://example.com/paletas" }],
    cosmetics: { name: "neon", frame: "orbit", aura: "sparks", bubble: "bubble-terminal" },
    pins: [
      { kind: "entry", id: "demo-dithering" },
      { kind: "wiki", id: "wiki-px-hue" },
      { kind: "image", picture: "asset:valley", caption: "64 × 64, cuatro colores" },
      { kind: "mask", id: "mask-barnabe" },
      { kind: "quote", text: "La sombra no es negra. Es la hora del día que has elegido." },
    ],
  },
  noa: {
    pronouns: "ella",
    status: { emoji: "🧭", text: "Campaña el viernes, quedan dos sitios" },
    photo: "asset:world",
    cover: "asset:dragon",
    theme: { accent: "#F7C66B", accentAlt: "#2DD4BF", backdrop: "embers", font: "fantasy" },
    links: [{ label: "Mapas", url: "https://example.com/mapas" }],
    cosmetics: { name: "gold", frame: "flame", aura: "sparks", bubble: "bubble-medieval" },
    pins: [
      { kind: "entry", id: "demo-mountain-breath" },
      { kind: "mask", id: "mask-ilven" },
      { kind: "wiki", id: "wiki-montana" },
      { kind: "space", id: "role" },
      { kind: "quote", text: "Un mapa es una promesa. Procuro cumplirlas tarde y bien.", author: "Ilven Sarne" },
      { kind: "wiki", id: "wiki-brujula" },
    ],
  },
  retro: {
    status: { emoji: "💾", text: "Rescatando cartuchos" },
    cover: "asset:pixel",
    theme: { accent: "#A78BFA", accentAlt: "#4ADE80", backdrop: "stars", font: "pixel", corners: "sharp" },
    cosmetics: { name: "frost", frame: "ring", aura: "none", bubble: "bubble-orbit" },
    pins: [
      { kind: "entry", id: "demo-pixel-quiz" },
      { kind: "wiki", id: "wiki-px-size" },
      { kind: "mask", id: "mask-rowan" },
    ],
  },
  luna: {
    pronouns: "ella / elle",
    status: { emoji: "🎧", text: "En bucle, literalmente" },
    photo: "asset:planet",
    cover: "asset:planet",
    theme: { accent: "#F472B6", accentAlt: "#A78BFA", backdrop: "nebula" },
    cosmetics: { name: "gradient", frame: "none", aura: "bubbles" },
    pins: [
      { kind: "quote", text: "Si el silencio encaja, déjalo en la mezcla." },
      { kind: "entry", id: "demo-loop-song" },
      { kind: "mask", id: "mask-nyx" },
      { kind: "space", id: "orbit" },
    ],
  },
  kai: {
    status: { emoji: "🔥", text: "Preparando una traición con consentimiento" },
    cover: "asset:dragon",
    theme: { accent: "#F97316", accentAlt: "#EF4444", backdrop: "embers" },
    cosmetics: { name: "ember", frame: "ring", aura: "storm", bubble: "bubble-ember" },
    pins: [
      { kind: "mask", id: "mask-orrin" },
      { kind: "wiki", id: "wiki-paso" },
      { kind: "entry", id: "demo-pass-quiz" },
    ],
  },
  iris: {
    pronouns: "ella",
    status: { emoji: "🖋️", text: "Encargos cerrados hasta enero" },
    photo: "asset:role",
    cover: "asset:role",
    theme: { accent: "#FB7185", accentAlt: "#F9A8D4", backdrop: "petals", font: "serif" },
    cosmetics: { name: "gradient", frame: "laurel", aura: "none", bubble: "bubble-glass" },
    pins: [
      { kind: "image", picture: "asset:role", caption: "Sabela, versión final" },
      { kind: "entry", id: "demo-four-stages" },
      { kind: "mask", id: "mask-sabela" },
      { kind: "entry", id: "demo-paper-steps" },
      { kind: "wiki", id: "wiki-copistas" },
    ],
  },
  bruma: {
    cover: "asset:valley",
    theme: { accent: "#94A3B8", accentAlt: "#60A5FA", backdrop: "rain" },
    cosmetics: { name: "plain", frame: "none", aura: "none" },
    pins: [{ kind: "quote", text: "Leer también es estar." }, { kind: "mask", id: "mask-marea" }],
  },
  teo: {
    pronouns: "él",
    status: { emoji: "🎛️", text: "Soldando un filtro" },
    cover: "asset:world",
    theme: { accent: "#38BDF8", accentAlt: "#A3E635", backdrop: "waves", font: "mono" },
    cosmetics: { name: "gradient", frame: "none", aura: "none" },
    pins: [
      { kind: "entry", id: "demo-sector-slang" },
      { kind: "link", label: "Freesound", url: "https://freesound.org" },
      { kind: "mask", id: "mask-unidad7" },
    ],
  },
  vega: {
    status: { emoji: "🌱", text: "Primera semana aquí" },
    cover: "asset:planet",
    cosmetics: { name: "gradient", frame: "laurel", aura: "bubbles" },
    pins: [{ kind: "entry", id: "demo-hello-global" }, { kind: "mask", id: "mask-tizon" }],
  },
};

const day = (ago: number) => localDay(new Date(Date.now() - ago * 86_400_000));

function profiles(state: SocialState): SpaceProfile[] {
  const rows = state.spaceProfiles ?? [];
  const added = state.spaces.flatMap((space, spaceIndex) =>
    (Object.keys(people) as Person[]).flatMap((key, index): SpaceProfile[] => {
      const userId = demoPeople[key].id;
      if (rows.some((row) => row.userId === userId && row.spaceId === space.id)) return [];
      if (key === "me" && !state.memberships.includes(space.id)) return [];
      const person = people[key];
      // The same person weighs differently in each Space, always the same way.
      const share = [1, 0.55, 0.3][(index + spaceIndex) % 3];
      return [{
        userId,
        spaceId: space.id,
        name: nicknames[space.id]?.[key] ?? "",
        avatar: null,
        cover: null,
        bio: person.bio,
        titles: share === 1 ? (person.titles ?? []) : [],
        joinedAt: new Date(Date.UTC(2026, (index + spaceIndex) % 8, 3 + index * 2)).toISOString(),
        reputation: Math.round(person.reputation * share),
        streak: Math.max(1, Math.round(person.streak * share)),
        lastCheckIn: day(1),
        pinnedEntryIds: [],
        ...(person.followers !== undefined && { followerCount: person.followers }),
        ...(key !== "me" && spaceIndex === 0 && { card: cards[key] }),
      }];
    }),
  );
  return [...rows, ...added];
}

const text = (id: string, title: string, body: string): MaskSection => ({ id, kind: "text", title, text: body });
const fields = (id: string, title: string, values: Record<string, string>): MaskSection => ({
  id, kind: "fields", title, fields: Object.entries(values).map(([label, value]) => ({ label, value })),
});
const stats = (id: string, title: string, values: Record<string, number>): MaskSection => ({
  id, kind: "stats", title, stats: Object.entries(values).map(([label, value]) => ({ label, value, max: 100 })),
});
const tags = (id: string, title: string, values: string[]): MaskSection => ({ id, kind: "tags", title, tags: values });
const gallery = (id: string, title: string, images: string[]): MaskSection => ({ id, kind: "gallery", title, images });

interface Sheet { id: string; owner: Person; space?: string; name: string; tagline: string; color: string; avatar: string; cover: string; sections: MaskSection[] }
const sheets: Sheet[] = [
  {
    id: "mask-ilven", owner: "noa", name: "Ilven Sarne", tagline: "Todo camino miente un poco. Yo los escucho.", color: "#2DD4BF", avatar: "asset:valley", cover: "asset:world",
    sections: [
      fields("datos", "Datos", { Edad: "34", Origen: "Puerto de Vael", Oficio: "Cartógrafa itinerante", Lleva: "Una brújula que señala lo que has perdido" }),
      stats("stats", "Capacidades", { Orientación: 95, Astucia: 70, Aguante: 55, Diplomacia: 62 }),
      text("historia", "Historia", "Dibujó su primer mapa con carbón en la pared de la cocina y acertó la ruta de un barco que aún no había zarpado. Desde entonces los gremios la contratan y la vigilan a partes iguales.\n\nBusca la montaña que nadie recuerda. Sospecha que ella sí estuvo allí."),
      tags("rasgos", "Rasgos", ["paciente", "curiosa", "evasiva", "leal", "mala cocinera"]),
      gallery("galeria", "Cuaderno", ["asset:world", "asset:valley", "asset:dragon"]),
    ],
  },
  {
    id: "mask-orrin", owner: "kai", name: "Orrin de la Ceniza", tagline: "Juré no volver a arder. Juré muchas cosas.", color: "#F97316", avatar: "asset:dragon", cover: "asset:dragon",
    sections: [
      fields("datos", "Datos", { Edad: "Aparenta 40", Origen: "Las Fraguas Hundidas", Oficio: "Mercenario retirado", Debilidad: "El olor a pan recién hecho" }),
      stats("stats", "Capacidades", { Fuerza: 88, Fuego: 92, Autocontrol: 34, Carisma: 48 }),
      text("historia", "Historia", "Su sombra pesa más que él y a veces se mueve tarde. Vendió espada y llama a tres coronas distintas hasta que una ciudad entera pagó su último contrato.\n\nAhora repara tejados en la posada y finge que no sabe pelear."),
      tags("rasgos", "Rasgos", ["brusco", "protector", "culpa antigua", "manos calientes"]),
    ],
  },
  {
    id: "mask-sabela", owner: "iris", name: "Sabela Tintanegra", tagline: "Si lo pinto, se queda. Ten cuidado con lo que pides.", color: "#C084FC", avatar: "asset:role", cover: "asset:valley",
    sections: [
      fields("datos", "Datos", { Edad: "22", Origen: "Torre de los Copistas", Oficio: "Iluminadora de grimorios", Familiar: "Un borrón llamado Punto" }),
      stats("stats", "Capacidades", { Hechicería: 81, Precisión: 90, Sigilo: 58, Temple: 40 }),
      text("historia", "Historia", "Escapó de la torre con los dedos manchados y un libro que se escribe solo. Cada página nueva narra algo que todavía no ha pasado, y la última siempre aparece arrancada."),
      tags("rasgos", "Rasgos", ["meticulosa", "sarcástica", "insomne", "compasiva"]),
      gallery("galeria", "Láminas", ["asset:role", "asset:planet"]),
    ],
  },
  {
    id: "mask-barnabe", owner: "artesana", name: "Barnabé el Posadero", tagline: "Primero cenas. Luego me cuentas quién te persigue.", color: "#EAB308", avatar: "asset:pixel", cover: "asset:role",
    sections: [
      fields("datos", "Datos", { Edad: "61", Oficio: "Dueño de La Linterna Torcida", "Plato estrella": "Guiso de raíz y miel", Secreto: "Guarda un sótano sin escaleras" }),
      stats("stats", "Capacidades", { Cocina: 98, Intuición: 84, Oído: 76, Carrera: 12 }),
      text("historia", "Historia", "Todo el valle ha dormido alguna vez bajo su techo y nadie recuerda haberlo visto llegar. Apunta las deudas en la viga del comedor y las perdona en invierno."),
      tags("rasgos", "Rasgos", ["hospitalario", "chismoso", "terco", "buen juez"]),
    ],
  },
  {
    id: "mask-nyx", owner: "luna", name: "Nyx Campanilla", tagline: "Canto bajito para que las puertas no se asusten.", color: "#F472B6", avatar: "asset:planet", cover: "asset:planet",
    sections: [
      fields("datos", "Datos", { Edad: "Diecinueve lunas", Especie: "Hada de umbral", Instrumento: "Caja de música sin manivela", Teme: "Las habitaciones sin eco" }),
      stats("stats", "Capacidades", { Encanto: 93, Agilidad: 86, Fuerza: 8, Memoria: 45 }),
      text("historia", "Historia", "Abre cerraduras cantando, pero cada puerta que abre le cuesta un recuerdo pequeño. Lleva una lista en la muñeca para no olvidar a sus amigos."),
      tags("rasgos", "Rasgos", ["alegre", "olvidadiza", "valiente a ratos", "colecciona botones"]),
    ],
  },
  {
    id: "mask-unidad7", owner: "teo", name: "Vera-7", tagline: "He calculado el riesgo. Voy igualmente.", color: "#38BDF8", avatar: "asset:world", cover: "asset:planet",
    sections: [
      fields("datos", "Datos", { Modelo: "Autómata de prospección", Activada: "Hace 212 años", Función: "Catalogar ruinas", Anomalía: "Sueña" }),
      stats("stats", "Sistemas", { Análisis: 96, Blindaje: 72, Empatía: 51, Batería: 37 }),
      text("historia", "Registro", "Despertó bajo un glaciar con la orden de volver a una base que ya no existe. Ha decidido que la posada cuenta como base hasta nuevo aviso."),
      tags("rasgos", "Rasgos", ["literal", "atenta", "curiosa", "humor seco"]),
    ],
  },
  {
    id: "mask-rowan", owner: "retro", name: "Rowan Medialuna", tagline: "No soy un héroe. Tengo el horario completo.", color: "#4ADE80", avatar: "asset:valley", cover: "asset:pixel",
    sections: [
      fields("datos", "Datos", { Edad: "27", Oficio: "Mensajero de montaña", Montura: "Una cabra con opiniones", Ruta: "Vael ↔ Paso de las Nieblas" }),
      stats("stats", "Capacidades", { Velocidad: 89, Puntería: 64, Suerte: 77, Prudencia: 22 }),
      text("historia", "Historia", "Entrega cartas que nadie más quiere llevar. La última va dirigida a él, con su propia letra y fecha de dentro de un año."),
      tags("rasgos", "Rasgos", ["charlatán", "puntual", "temerario", "buen corazón"]),
    ],
  },
  {
    id: "mask-marea", owner: "bruma", name: "La Dama de Marea", tagline: "Todo lo que el mar se lleva, lo presta.", color: "#60A5FA", avatar: "asset:dragon", cover: "asset:valley",
    sections: [
      fields("datos", "Datos", { Edad: "Desconocida", Origen: "Bajo el faro apagado", Trato: "Un recuerdo por un objeto perdido" }),
      stats("stats", "Capacidades", { Misterio: 99, Persuasión: 85, Paciencia: 91, "Tierra firme": 15 }),
      text("historia", "Lo que se cuenta", "Aparece cuando la niebla toca el suelo. No miente nunca, y eso la hace más peligrosa que cualquiera que sí."),
      tags("rasgos", "Rasgos", ["serena", "antigua", "negociadora"]),
    ],
  },
  {
    id: "mask-tizon", owner: "vega", name: "Tizón", tagline: "Pequeño dragón, enormes planes.", color: "#FB7185", avatar: "asset:dragon", cover: "asset:dragon",
    sections: [
      fields("datos", "Datos", { Especie: "Cría de dragón de brasa", Tamaño: "Cabe en una mochila", Tesoro: "Tres cucharas y un dedal" }),
      stats("stats", "Capacidades", { Vuelo: 41, Llamita: 56, Olfato: 82, Obediencia: 9 }),
      tags("rasgos", "Rasgos", ["glotón", "orgulloso", "mimoso"]),
    ],
  },
  {
    id: "mask-mine-aster", owner: "me", name: "Áster Vahl", tagline: "Llegué por el faro y me quedé por la gente.", color: "#818CF8", avatar: "asset:world", cover: "asset:valley",
    sections: [
      fields("datos", "Datos", { Edad: "25", Origen: "Las Islas Bajas", Oficio: "Astrónoma sin observatorio" }),
      stats("stats", "Capacidades", { Saber: 78, Reflejos: 52, Intuición: 69 }),
      text("historia", "Historia", "Cayó una estrella en su isla y solo ella la oyó pedir ayuda. Lleva un fragmento en un frasco y busca a alguien que sepa devolverlo."),
      tags("rasgos", "Rasgos", ["soñadora", "cabezota", "amable"]),
    ],
  },
  {
    id: "mask-mine-pip", owner: "me", space: "pixel", name: "Pip de 16 colores", tagline: "Si no cabe en la paleta, no existe.", color: "#22D3EE", avatar: "asset:pixel", cover: "asset:pixel",
    sections: [
      fields("datos", "Datos", { Mundo: "Cartucho perdido", Oficio: "Guía de niveles secretos" }),
      stats("stats", "Capacidades", { Salto: 90, Nostalgia: 75, Vidas: 30 }),
      tags("rasgos", "Rasgos", ["optimista", "pixelado"]),
    ],
  },
];

function masks(state: SocialState): SocialMask[] {
  const current = state.masks ?? [];
  const added = sheets
    .filter((sheet) => !current.some((mask) => mask.id === sheet.id) && state.spaces.some((space) => space.id === (sheet.space ?? "role")))
    .map(({ owner, space, ...sheet }, index): SocialMask => ({
      ...sheet,
      ownerId: demoPeople[owner].id,
      spaceId: space ?? "role",
      updatedAt: new Date(Date.UTC(2026, 8, 20 - index)).toISOString(),
    }));
  // My own characters also live in every roleplay Space I already belong to, so there is someone to speak as.
  const played = state.spaces.filter(
    (space) => space.id !== "role" && state.memberships.includes(space.id) &&
      state.channels.some((channel) => channel.spaceId === space.id && channel.kind === "roleplay"),
  );
  const aster = added.find((mask) => mask.id === "mask-mine-aster");
  const copies = aster ? played.map((space) => ({ ...aster, id: `${aster.id}-${space.id}`, spaceId: space.id })) : [];
  return [...current, ...added, ...copies];
}

/** Demonstration data of this feature. Adds to the state and keeps what is already there. */
export const identityDemo = (state: SocialState): SocialState => ({
  ...state,
  spaceProfiles: profiles(state),
  masks: masks(state),
  follows: state.follows ?? [demoPeople.noa.id, demoPeople.artesana.id, demoPeople.iris.id],
  profile: {
    ...state.profile,
    card: state.profile.card ?? cards.me,
  },
});
