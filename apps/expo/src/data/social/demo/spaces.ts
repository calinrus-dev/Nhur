import {
  communityTemplate,
  defaultSpacePresentation,
  themePreset,
  type SocialChannel,
  type SocialEntry,
  type SocialSpace,
  type SocialState,
  type SpacePresentation,
  type SpaceRole,
} from "@nhur/domain";
import { demoPeople as people } from "./people";

type Look = Partial<SpacePresentation>;
const role = (id: string, name: string, color: SpaceRole["color"], rank: number, memberIds: string[], extra: Partial<SpaceRole> = {}): SpaceRole => ({
  id, name, color, rank, memberIds, permissions: [], ...extra,
});

/** Look and counters of the Spaces that `fixtures.ts` creates. */
const looks: Record<string, Pick<SocialSpace, "memberCount" | "onlineCount"> & { presentation: Look }> = {
  pixel: {
    memberCount: 12840,
    onlineCount: 312,
    presentation: {
      theme: { ...themePreset("eight-bit").theme, accent: "#22D3EE", accentAlt: "#FF5DA2", canvas: "#0A0D24", glow: 0.55 },
      tagline: "Mundos enormes, un píxel cada vez",
      cover: "asset:pixel",
      avatar: "asset:valley",
      language: "es",
      tags: ["pixel art", "animación", "retos", "paletas"],
      home: [
        { id: "reto", kind: "announcement", title: "Reto de la semana: 4 colores", text: "Un paisaje, 64 × 64 y solo cuatro colores. Cuelga tu resultado en Bocetos y procesos antes del domingo.", image: "asset:valley" },
        { id: "checkin", kind: "checkin", title: "Ficha diaria" },
        { id: "featured", kind: "featured", title: "En la vitrina", layout: "carousel", entryIds: ["example-valley", "example-pixel-guide"] },
        { id: "channels", kind: "channels" },
        { id: "gallery", kind: "gallery", title: "Escenarios de la comunidad", layout: "carousel", images: ["asset:pixel", "asset:valley", "asset:planet", "asset:dragon"] },
        { id: "latest", kind: "latest", layout: "list" },
        { id: "wiki", kind: "wiki", title: "Manual del pixelista" },
        { id: "members", kind: "members" },
      ],
      levels: { enabled: true, names: ["1 bit", "2 bits", "4 bits", "8 bits", "16 bits", "32 bits", "64 bits", "Sprite", "Animación", "Jefe final"] },
      roles: [
        role("pixel-mentor", "Mentoría", "cyan", 300, [people.artesana.id, people.retro.id], { customColor: "#22D3EE", background: "#6366F1", icon: "wand", shape: "shield", glow: true, permissions: ["review_entries", "publish_global"], publishGlobal: true }),
        role("pixel-jury", "Jurado del reto", "amber", 200, [people.luna.id], { customColor: "#FACC15", background: "#F97316", icon: "trophy", shape: "star" }),
        role("pixel-artist", "Artista", "rose", 50, [people.me.id, people.noa.id], { customColor: "#FF8FBE", background: "#A855F7", icon: "brush", shape: "round" }),
      ],
    },
  },
  role: {
    memberCount: 8430,
    onlineCount: 197,
    presentation: {
      theme: themePreset("tavern").theme,
      tagline: "La puerta de la posada siempre está abierta",
      cover: "asset:dragon",
      avatar: "asset:role",
      language: "es",
      tags: ["rol", "fantasía", "campañas", "escritura"],
      home: [
        { id: "tablon", kind: "announcement", title: "En el tablón de la posada", text: "La campaña del viernes busca dos personas. Trae tu Máscara y pregunta por Noa." },
        { id: "checkin", kind: "checkin", title: "Firma en el libro de huéspedes" },
        { id: "channels", kind: "channels", title: "Dónde ir" },
        { id: "featured", kind: "featured", title: "Crónica destacada", layout: "banner", entryIds: ["example-dragon"] },
        { id: "wiki", kind: "wiki", title: "Lo que se sabe del mundo" },
        { id: "latest", kind: "latest", title: "Crónicas recientes", layout: "list" },
        { id: "members", kind: "members", title: "En la posada" },
      ],
      levels: { enabled: true, names: communityTemplate("roleplay").levels },
      maskTemplates: communityTemplate("roleplay").maskTemplates,
      roles: [
        role("role-master", "Narración", "amber", 400, [people.noa.id, people.kai.id], { customColor: "#F7C66B", background: "#C2410C", icon: "feather", shape: "shield", glow: true, permissions: ["manage_channels", "delete_messages"] }),
        role("role-keeper", "Posadera", "coral", 300, [people.artesana.id], { customColor: "#FB923C", background: "#9F1239", icon: "key", shape: "hexagon", permissions: ["mute_members"] }),
        role("role-party", "Compañía del viernes", "lime", 60, [people.bruma.id, people.vega.id], { customColor: "#A3E635", background: "#15803D", icon: "swords", shape: "banner" }),
      ],
    },
  },
  orbit: {
    memberCount: 5216,
    onlineCount: 88,
    presentation: {
      theme: themePreset("deep-space").theme,
      tagline: "Ideas a medio hacer, buena compañía",
      cover: "asset:planet",
      avatar: "asset:world",
      language: "es",
      tags: ["música", "bocetos", "proyectos", "producción"],
      home: [
        { id: "featured", kind: "featured", title: "En órbita", layout: "carousel", entryIds: ["example-orbit", "example-orbit2"] },
        { id: "checkin", kind: "checkin", title: "Señal diaria" },
        { id: "texto", kind: "text", title: "Cómo empezar", text: "Cuelga algo sin terminar en el Laboratorio y di qué tipo de opinión buscas. Nadie juzga un borrador." },
        { id: "channels", kind: "channels" },
        { id: "latest", kind: "latest", layout: "grid" },
        { id: "members", kind: "members" },
      ],
      levels: { enabled: true, names: ["Polvo estelar", "Meteoro", "Cometa", "Satélite", "Luna", "Planeta", "Gigante gaseoso", "Estrella", "Púlsar", "Supernova"] },
      roles: [
        role("orbit-crew", "Tripulación", "violet", 300, [people.me.id, people.vega.id], { customColor: "#A78BFA", background: "#38BDF8", icon: "rocket", shape: "shield", glow: true, permissions: ["manage_channels", "review_entries"] }),
        role("orbit-sound", "Sonido", "rose", 100, [people.luna.id, people.teo.id], { customColor: "#FB7185", background: "#7C3AED", icon: "headphones", shape: "gem" }),
      ],
    },
  },
};

const newSpaces: SocialSpace[] = [
  {
    id: "academy", name: "Academia Santa Bruma", category: "Rol", art: "world", accent: "stone", visibility: "public",
    description: "Internado de rol en el que siempre llueve. Hay clases por la mañana, secretos por la noche y una biblioteca que nadie ha terminado de recorrer.",
    ownerId: people.bruma.id, admins: [people.kai.id], moderators: [people.iris.id], memberCount: 2380, onlineCount: 64,
    rules: ["Un personaje por casa hasta el segundo trimestre.", "Pacta antes las escenas de conflicto.", "Los secretos ajenos se descubren jugando, no leyendo fichas."],
    presentation: {
      ...defaultSpacePresentation,
      theme: themePreset("dark-academia").theme,
      tagline: "Aquí las velas se apagan solas",
      cover: "asset:world", avatar: "asset:role", language: "es", tags: ["rol", "misterio", "internado", "academia oscura"],
      home: [
        { id: "aviso", kind: "announcement", title: "Aviso de jefatura", text: "La torre norte queda cerrada hasta nuevo aviso. Quien haya oído el piano de madrugada, que pase por la biblioteca." },
        { id: "checkin", kind: "checkin", title: "Pasar lista" },
        { id: "channels", kind: "channels", title: "Plano del edificio" },
        { id: "featured", kind: "featured", title: "Diario encontrado", layout: "banner", entryIds: ["demo-academy-diary"] },
        { id: "wiki", kind: "wiki", title: "Archivo de la escuela" },
        { id: "members", kind: "members", title: "Alumnado despierto" },
      ],
      levels: { enabled: true, names: ["Matrícula", "Primer curso", "Segundo curso", "Tercer curso", "Último curso", "Prefectura", "Ayudantía", "Claustro", "Decanato", "Fundación"] },
      maskTemplates: communityTemplate("roleplay").maskTemplates,
      roles: [
        role("academy-staff", "Profesorado", "stone", 400, [people.bruma.id, people.kai.id], { customColor: "#D6B48C", background: "#78522F", icon: "book", shape: "shield", permissions: ["manage_channels"] }),
        role("academy-prefect", "Prefectura", "mint", 200, [people.iris.id], { customColor: "#6EE7B7", background: "#0F766E", icon: "medal", shape: "star", permissions: ["mute_members"] }),
        role("academy-owl", "Casa del Búho", "blue", 40, [people.me.id, people.vega.id], { customColor: "#93C5FD", background: "#3730A3", icon: "moon", shape: "banner" }),
      ],
    },
  },
  {
    id: "sector9", name: "SECTOR 9", category: "Rol", art: "pixel", accent: "rose", visibility: "public",
    description: "Ciudad ciberpunk vertical, lluvia ácida y contratos dudosos. Elige distrito, consigue implantes y no te fíes de tu intermediario.",
    ownerId: people.teo.id, moderators: [people.retro.id], memberCount: 6120, onlineCount: 241,
    rules: ["Las traiciones se avisan fuera de personaje.", "Nada de personajes invencibles.", "El contenido adulto no tiene sitio aquí."],
    presentation: {
      ...defaultSpacePresentation,
      theme: themePreset("neon-rain").theme,
      tagline: "Toda la ciudad está en venta",
      cover: "asset:pixel", avatar: "asset:planet", language: "es", tags: ["ciberpunk", "rol", "acción", "hackers"],
      home: [
        { id: "contrato", kind: "announcement", title: "Contrato nº 0417", text: "Recuperar un maletín del nivel 12. Pago al contado. No abrir. No preguntar por qué se mueve." },
        { id: "channels", kind: "channels", title: "Distritos" },
        { id: "checkin", kind: "checkin", title: "Fichar en el turno" },
        { id: "latest", kind: "latest", title: "Señal pirata", layout: "grid" },
        { id: "gallery", kind: "gallery", title: "Cámaras de seguridad", layout: "grid", images: ["asset:pixel", "asset:planet", "asset:world", "asset:valley"] },
        { id: "members", kind: "members", title: "Conexiones activas" },
      ],
      levels: { enabled: true, names: ["Sin registro", "Peatón", "Mensajero", "Contacto", "Mercenario", "Corredor", "Fantasma", "Intermediario", "Señor del distrito", "Leyenda urbana"] },
      maskTemplates: communityTemplate("roleplay").maskTemplates,
      roles: [
        role("sector-fixer", "Intermediario", "rose", 400, [people.teo.id, people.retro.id], { customColor: "#FF5CA3", background: "#7C1FFF", icon: "coins", shape: "hexagon", glow: true, permissions: ["manage_channels"] }),
        role("sector-runner", "Corredor de red", "cyan", 80, [people.kai.id, people.vega.id], { customColor: "#18E0FF", background: "#2563EB", icon: "bolt", shape: "gem", glow: true }),
      ],
    },
  },
  {
    id: "papergarden", name: "Jardín de papel", category: "Arte", art: "role", accent: "coral", visibility: "public",
    description: "Papiroflexia, tinta y caligrafía. Un lugar lento donde cada pliegue cuenta y nadie tiene prisa por acabar.",
    ownerId: people.iris.id, moderators: [people.luna.id], memberCount: 940, onlineCount: 23,
    rules: ["Acredita el diseño de cada modelo.", "Pregunta antes de corregir.", "Las prisas se quedan en la puerta."],
    presentation: {
      ...defaultSpacePresentation,
      theme: themePreset("paper-garden").theme,
      tagline: "Doblar, respirar, doblar",
      cover: "asset:valley", avatar: null, language: "es", tags: ["papiroflexia", "caligrafía", "tinta", "calma"],
      home: [
        { id: "texto", kind: "text", title: "Pliegue del día", text: "Dobla una hoja por la mitad. Ábrela. La línea que queda ya es un dibujo." },
        { id: "featured", kind: "featured", title: "Sobre la mesa", layout: "carousel", entryIds: ["demo-paper-crane"] },
        { id: "checkin", kind: "checkin", title: "Regar el jardín" },
        { id: "channels", kind: "channels", title: "Senderos" },
        { id: "latest", kind: "latest", layout: "list" },
        { id: "members", kind: "members", title: "Paseando ahora" },
      ],
      levels: { enabled: true, names: ["Hoja", "Pliegue", "Doblez", "Barca", "Grulla", "Farolillo", "Linterna", "Biombo", "Jardín", "Mil grullas"] },
      roles: [role("paper-gardener", "Jardinería", "coral", 300, [people.iris.id, people.luna.id], { customColor: "#C8453B", background: "#4F7F6B", icon: "leaf", shape: "round" })],
    },
  },
  {
    id: "margins", name: "Club del Margen", category: "Escritura", art: "world", accent: "amber", visibility: "public",
    description: "Club de lectura con pluma en mano. Un libro al mes, notas al margen y debates que se alargan más que el capítulo.",
    ownerId: people.noa.id, moderators: [people.bruma.id], memberCount: 1675, onlineCount: 41,
    rules: ["Indica hasta qué capítulo llegas antes de comentar.", "Se puede abandonar un libro sin dar explicaciones.", "Cita siempre la edición que lees."],
    presentation: {
      ...defaultSpacePresentation,
      theme: themePreset("parchment").theme,
      tagline: "Se admite escribir en los libros",
      cover: "asset:role", avatar: "asset:dragon", language: "es", tags: ["lectura", "libros", "debate", "escritura"],
      home: [
        { id: "mes", kind: "announcement", title: "Lectura del mes", text: "Elegimos entre tres libros de viajes imposibles. La votación está abierta hasta el domingo." },
        { id: "latest", kind: "latest", title: "Notas al margen", layout: "list" },
        { id: "checkin", kind: "checkin", title: "Marcar la página" },
        { id: "wiki", kind: "wiki", title: "Estantería" },
        { id: "channels", kind: "channels", title: "Mesas de lectura" },
        { id: "members", kind: "members" },
      ],
      levels: { enabled: true, names: ["Portada", "Prólogo", "Primer capítulo", "Nota al pie", "Marcapáginas", "Nudo", "Giro", "Desenlace", "Epílogo", "Clásico"] },
      roles: [role("margin-host", "Anfitrionas", "amber", 300, [people.noa.id, people.bruma.id], { customColor: "#C07A2C", background: "#7C2D12", icon: "quote", shape: "banner", permissions: ["review_entries"] })],
    },
  },
];

const channel = (id: string, spaceId: string, position: number, name: string, description: string, kind: SocialChannel["kind"], icon: string): SocialChannel => ({
  id, spaceId, position, name, description, kind, icon,
});
const newChannels: SocialChannel[] = [
  channel("academy-hall", "academy", 0, "Vestíbulo", "Presentaciones y dudas, sin Máscara.", "text", "home"),
  channel("academy-library", "academy", 1, "Biblioteca", "Escenas entre estanterías. Se habla bajo.", "roleplay", "book"),
  channel("academy-tower", "academy", 2, "Torre norte", "Cerrada. En teoría.", "roleplay", "castle"),
  channel("sector-feed", "sector9", 0, "Canal abierto", "Charla fuera de personaje.", "text", "radio"),
  channel("sector-market", "sector9", 1, "Mercado del nivel 3", "Implantes, rumores y fideos.", "roleplay", "store"),
  channel("sector-roofs", "sector9", 2, "Azoteas", "Persecuciones y tratos bajo la lluvia.", "roleplay", "rain"),
  channel("paper-table", "papergarden", 0, "La mesa baja", "Conversación tranquila.", "text", "leaf"),
  channel("paper-wall", "papergarden", 1, "Pared de papel", "Tus modelos y caligrafías.", "gallery", "gallery"),
  channel("margin-table", "margins", 0, "Mesa redonda", "Lo que estamos leyendo.", "text", "book"),
  channel("margin-quotes", "margins", 1, "Subrayados", "Frases propias y notas de lectura.", "text", "quote"),
];

const entry = (id: string, spaceId: string, channelId: string, author: { id: string; name: string }, title: string, body: string, createdAt: string, art: SocialEntry["art"] = null): SocialEntry => ({
  id, spaceId, channelId, authorId: author.id, authorName: author.name, title, body, createdAt, art, format: "blog",
});
const newEntries: SocialEntry[] = [
  entry("demo-academy-diary", "academy", "academy-library", people.iris, "El diario que alguien dejó en la mesa siete", "No tiene nombre y las últimas páginas están arrancadas. Quien lo escribió contaba los escalones de la torre norte: siempre le salía uno más que la noche anterior.\n\nLo he dejado donde estaba. Esta mañana había una línea nueva.\n\n#Rol #Misterio", "2026-12-20T22:10:00Z", "world"),
  entry("demo-sector-noodles", "sector9", "sector-market", people.teo, "Guía para comer fideos sin que te localicen", "Tres puestos sin cámaras, dos salidas traseras y una cocinera que no pregunta. Si pides el número cuatro, paga antes de sentarte.\n\n#Ciberpunk #Distritos", "2026-12-21T01:30:00Z", "pixel"),
  entry("demo-paper-crane", "papergarden", "paper-wall", people.iris, "Una grulla con papel de envolver", "El papel barato perdona menos y enseña más. Esta me llevó cuarenta minutos y dos intentos.\n\n¿Con qué papel empezasteis?\n\n#Papiroflexia", "2026-12-19T17:45:00Z", "role"),
  entry("demo-margin-travel", "margins", "margin-table", people.noa, "Tres viajes imposibles para elegir lectura", "Una ciudad que cambia de sitio cada noche, un barco que cruza un desierto y un tren sin última parada. Contadme cuál os llama y por qué.\n\n#Lectura", "2026-12-20T09:00:00Z", "world"),
];

/** Look, sections, roles and counters of the demonstration Spaces, and four more to discover. */
export const spacesDemo = (state: SocialState): SocialState => ({
  ...state,
  spaces: [
    ...state.spaces.map((space) => {
      const look = looks[space.id];
      return look ? { ...space, ...look, presentation: { ...defaultSpacePresentation, ...look.presentation } } : space;
    }),
    ...newSpaces,
  ],
  channels: [...state.channels, ...newChannels],
  entries: [...state.entries, ...newEntries],
  memberships: [...state.memberships, "academy"],
});
