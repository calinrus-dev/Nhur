import type { HomeSection, MaskTemplate } from "../social/features";
import type { ThemeSpec } from "../social/theme-spec";
import { themePreset } from "../spaces/presets";
import { communityTemplate, type CommunityTemplate } from "../spaces/templates";
import { maskSheets } from "./sheets";
import type { Pack, Piece, PieceChannel, PieceContents, PieceRole, PieceWikiCategory, PieceWikiPage } from "./types";

// Written like the documents of the editor, which this package cannot import. A test of the app reads them back.
type Line = { type: string; props: Record<string, unknown> };
const page = (...lines: Line[]) => `[nhur:document:v1]\n${JSON.stringify(lines.map((line, index) => ({ id: `b${index + 1}`, ...line, children: [] })))}`;
const p = (content: string): Line => ({ type: "text", props: { content } });
const lead = (content: string): Line => ({ type: "text", props: { content, textStyle: "lead" } });
const h = (content: string): Line => ({ type: "text", props: { content, textStyle: "section" } });
const ul = (...items: string[]): Line => ({ type: "list", props: { items, ordered: false } });
const ol = (...items: string[]): Line => ({ type: "list", props: { items, ordered: true } });
const todo = (...items: string[]): Line => ({ type: "checklist", props: { items: items.map((text, index) => ({ id: String(index), text, done: false })) } });
const note = (content: string): Line => ({ type: "callout", props: { content } });
const table = (...rows: string[][]): Line => ({ type: "table", props: { rows, header: true, sortable: true } });

const wikiPage = (title: string, summary: string, body: string, infobox: string[] = [], tags: string[] = []): PieceWikiPage => ({
  title, summary, body, infobox: infobox.map((label) => ({ label, value: "Por decidir" })), tags, cover: null,
});
const category = (name: string, icon: string, description: string, pages: PieceWikiPage[], children: PieceWikiCategory[] = []): PieceWikiCategory => ({ name, icon, description, cover: null, pages, children });
const role = (name: string, rank: number, from: string, to: string, icon: string, shape: PieceRole["shape"], color: PieceRole["color"]): PieceRole => ({
  name, rank, color, customColor: from, background: to, icon, shape, glow: rank >= 200, permissions: [],
});
const noMasks = { masks: "off", dice: false, media: true, links: true, reactions: true } as const;
const scene = (name: string, description: string, icon: string, topic?: string): PieceChannel => ({
  name, description, icon, kind: "roleplay", ...(topic ? { topic } : {}), features: { masks: "required", dice: true, media: true, links: false, reactions: true },
});

interface House {
  id: string;
  title: string;
  description: string;
  cover: string;
  preset: string;
  theme?: ThemeSpec;
  details: PieceContents["details"];
  tagline: string;
  welcome: string;
  home: Omit<HomeSection, "id">[];
  groups: PieceContents["channels"]["groups"];
  roles: PieceRole[];
  sheets?: MaskTemplate[];
  wiki?: PieceWikiCategory[];
}
const build = ({ id, title, description, cover, preset, theme, details, tagline, welcome, home, groups, roles, sheets = [], wiki = [] }: House): Pack => ({
  id: `house:${id}`,
  title,
  description,
  cover,
  author: "Nhur",
  updatedAt: "2026-12-24T00:00:00.000Z",
  pieces: [
    { kind: "details", name: "Normas y etiquetas", content: details },
    { kind: "theme", name: themePreset(preset).name, content: { theme: { ...themePreset(preset).theme, ...theme } } },
    { kind: "home", name: "Portada", content: { sections: home.map((section, index) => ({ id: `s${index + 1}`, ...section })), cover, tagline, welcome } },
    ...(roles.length ? [{ kind: "roles", name: "Roles", content: { roles } } satisfies Piece] : []),
    { kind: "channels", name: "Canales", content: { groups } },
    ...sheets.map((sheet): Piece => ({ kind: "mask", name: sheet.name, content: { description: sheet.description, sections: sheet.sections } })),
    ...(wiki.length ? [{ kind: "wiki", name: "Wiki", content: { categories: wiki, pages: [] } } satisfies Piece] : []),
  ],
});
const sheets = (...ids: string[]) => maskSheets.filter((sheet) => ids.includes(sheet.id));

const packs = (): Pack[] => [
  build({
    id: "fantasy", title: "Rol de fantasía", cover: "asset:dragon", preset: "tavern",
    description: "Una posada, un mundo por explorar y todo lo que hace falta para la primera escena.",
    tagline: "Cada nombre es un juramento", welcome: "Deja la capa junto al fuego y cuéntanos de dónde vienes.",
    details: {
      description: "Rol escrito en un mundo creado entre todos. Trae tu personaje y encuentra compañía.", category: "Rol", art: "role",
      tags: ["rol", "fantasía", "escritura"], levels: communityTemplate("roleplay").levels,
      rules: [
        "Acuerda los límites de cada escena con quienes participan antes de empezarla.",
        "Tu personaje es tuyo y el de los demás es suyo: no decidas lo que hacen ni lo que sienten.",
        "Lo que pasa en la historia se queda en la historia.",
        "Si una escena deja de ser divertida, se para sin dar explicaciones.",
        "Lo que cambia el mundo para todos se propone antes en la mesa.",
      ],
    },
    home: [
      { kind: "announcement", title: "Se busca compañía", text: "Crea tu Máscara, da una vuelta por la posada y busca escena. La primera puede empezar hoy." },
      { kind: "checkin", title: "Firma en el libro de huéspedes" }, { kind: "channels" }, { kind: "wiki", title: "El mundo" },
      { kind: "latest", title: "Crónicas recientes", layout: "list" }, { kind: "members", title: "Junto al fuego" },
    ],
    groups: [
      { name: "La posada", channels: [
        { name: "Bienvenida", description: "Preséntate y resuelve dudas.", kind: "text", icon: "home", topic: "¿Qué personaje traes?", features: noMasks },
        { name: "Buscar escena", description: "Di qué te apetece jugar y con cuánta gente.", kind: "text", icon: "users", features: noMasks },
        { name: "Fuera de personaje", description: "Charla sin Máscara.", kind: "text", icon: "chat", features: noMasks },
      ] },
      { name: "El mundo", channels: [
        scene("Plaza mayor", "Escenas abiertas: cualquiera puede entrar.", "castle", "Es día de mercado y alguien ha perdido algo valioso."),
        scene("El camino viejo", "Viajes, encuentros y emboscadas.", "map", "Ha dejado de llover. Hay huellas en el barro."),
        scene("Las ruinas", "Peligro de verdad. Ten los dados a mano.", "sword", "La puerta estaba cerrada ayer."),
      ] },
      { name: "La mesa", channels: [
        { name: "Tablón de misiones", description: "Encargos y partidas con fecha.", kind: "announcements", icon: "scroll", roles: [{ role: "Narración", read: true, write: true }] },
        { name: "Partida en directo", description: "Sesiones de viva voz.", kind: "voice", icon: "dice" },
      ] },
    ],
    roles: [
      role("Narración", 250, "#F2B84B", "#B4541A", "scroll", "shield", "amber"), role("Cronista", 120, "#9FD8CB", "#3E7C8A", "feather", "banner", "mint"),
      role("Aventura", 40, "#E08A2E", "#7A3B12", "sword", "hexagon", "coral"),
    ],
    sheets: sheets("fantasy", "creature", "faction"),
    wiki: [
      category("Empieza aquí", "compass", "Lo que conviene leer antes de la primera escena.", [
        wikiPage("El mundo en cinco minutos", "Lo imprescindible para entrar en escena.", page(
          lead("Una frontera olvidada, un camino que nadie arregla y una posada que nunca cierra."),
          h("Qué sabe todo el mundo"), ul("La magia existe, cuesta y deja marca.", "Hay tres poderes que no se fían entre sí: el gremio, el templo y las casas antiguas.", "De las ruinas del norte se vuelve con oro o no se vuelve."),
          h("Qué queda por escribir"), p("Todo lo demás. Si tu personaje viene de un sitio que no existe, abre su página en Lugares y ya existirá."),
          note("Cambiad esta página cuanto queráis: es un punto de partida, no la ley."),
        ), [], ["guía"]),
        wikiPage("Tu primera escena", "De la idea a la primera respuesta.", page(
          ol("Crea tu Máscara con la ficha que más te guste.", "Pasa por Buscar escena y di en una frase qué te apetece.", "Elige un Canal del mundo y ponte la Máscara en el compositor.", "Describe dónde estás, qué haces y algo a lo que los demás puedan responder."),
          h("Un ejemplo"), { type: "quote", props: { text: "Deja la espada sobre la barra, demasiado fuerte. —Busco a quien vendió este mapa. Está mal.", author: "Un buen comienzo" } },
        ), [], ["guía"]),
      ]),
      category("Lugares", "map", "Ciudades, caminos y sitios a los que no hay que ir.", [
        wikiPage("Plantilla de lugar", "Cópiala para contar un sitio nuevo.", page(
          lead("Una frase con lo primero que se nota al llegar."), h("Cómo es"), p("Qué se ve, qué se oye y a qué huele."), h("Quién vive aquí"), ul("Alguien que manda", "Alguien que lo sabe todo", "Alguien que quiere irse"),
          h("Qué se puede encontrar"), p("Un problema, un rumor y un secreto."),
        ), ["Región", "Habitantes", "Peligro"], ["plantilla"]),
      ]),
      category("Facciones", "shield", "Quién tiene el poder y quién lo quiere.", [
        wikiPage("Plantilla de facción", "Cópiala para un gremio, una casa o una orden.", page(
          lead("Qué quieren, en una frase."), h("Cómo se reconocen"), p("Colores, gestos y contraseñas."), h("Aliados y enemigos"), table(["Con quién", "Cómo se llevan"], ["El gremio", ""], ["El templo", ""]), h("Cómo se entra"), p("Y cómo se sale, si se puede."),
        ), ["Sede", "Lidera", "Lema"], ["plantilla"]),
      ]),
      category("Reglas de la casa", "dice", "Dados, magia y cómo se decide lo que pasa.", [
        wikiPage("Dados", "Cuándo se tira y qué significa.", page(
          p("Se tira cuando fallar también sería interesante. Quien narra dice la dificultad antes de tirar."), table(["Dificultad", "Resultado en 1d20"], ["Fácil", "8 o más"], ["Difícil", "13 o más"], ["Casi imposible", "18 o más"]),
          ul("Con un 20 sale mejor de lo esperado.", "Con un 1 la historia se complica, pero nunca se acaba."),
        ), [], ["reglas"]),
      ]),
    ],
  }),
  build({
    id: "scifi", title: "Ciencia ficción", cover: "asset:planet", preset: "deep-space",
    description: "Una nave con más años que tripulación, un puente, una bodega y una señal que no debería estar ahí.",
    tagline: "Señal recibida. Origen: desconocido", welcome: "Identifícate en la esclusa. El café está donde siempre.",
    details: {
      description: "Rol y relatos a bordo de una nave que siempre necesita una reparación más.", category: "Rol", art: "world", tags: ["ciencia ficción", "rol", "espacio"],
      levels: ["Polizón", "Recluta", "Tripulante", "Técnico", "Especialista", "Piloto", "Oficial", "Navegante", "Comandante", "Leyenda del sector"],
      rules: [
        "Pregunta antes de herir, romper o matar algo que lleva otra persona.", "La tecnología ayuda a la escena, no la resuelve sola.", "Separa siempre lo que sabes tú de lo que sabe tu personaje.",
        "Avisa del contenido sensible antes de escribirlo.", "Se puede parar cualquier escena con decir «corto».",
      ],
    },
    home: [
      { kind: "announcement", title: "Parte de situación", text: "Reactor al 82 %. Una señal repetida desde un sector vacío. Se necesita tripulación en el puente." },
      { kind: "channels", title: "Cubiertas" }, { kind: "checkin", title: "Fichar en la esclusa" }, { kind: "wiki", title: "Archivo de a bordo" }, { kind: "latest", title: "Bitácora", layout: "list" }, { kind: "members", title: "Tripulación" },
    ],
    groups: [
      { name: "Esclusa", channels: [
        { name: "Llegadas", description: "Preséntate y pide destino.", kind: "text", icon: "rocket", features: noMasks },
        { name: "Sala común", description: "Charla fuera de personaje.", kind: "text", icon: "chat", features: noMasks },
        { name: "Órdenes del día", description: "Misiones y fechas.", kind: "announcements", icon: "megaphone", roles: [{ role: "Mando", read: true, write: true }] },
      ] },
      { name: "La nave", channels: [
        scene("Puente", "Decisiones, rumbos y malas noticias.", "compass", "La señal se repite cada cuarenta y un segundos."),
        scene("Máquinas", "Todo lo que no debería hacer ese ruido.", "bolt"),
        scene("Bodega", "Contrabando, conversaciones y sombras.", "layers", "Hay una caja de más en el inventario."),
      ] },
      { name: "Exterior", channels: [scene("Misión de campo", "Planetas, estaciones y paseos sin gravedad.", "stars"), { name: "Canal de radio", description: "Partidas de viva voz.", kind: "voice", icon: "radio" }] },
    ],
    roles: [role("Mando", 250, "#6D7CFF", "#C58BFF", "star", "shield", "violet"), role("Ciencia", 120, "#5CE1E6", "#2A6FDB", "potion", "hexagon", "cyan"), role("Tripulación", 40, "#8D99C6", "#3C4675", "rocket", "round", "blue")],
    sheets: sheets("scifi", "faction"),
    wiki: [
      category("Manual de a bordo", "book", "Para quien acaba de embarcar.", [
        wikiPage("La nave", "Dónde está cada cosa y qué falla.", page(
          lead("Una carguera de largo recorrido con tres dueños anteriores y ninguna factura."), h("Cubiertas"), table(["Cubierta", "Qué hay", "Qué falla"], ["1", "Puente y mando", "El asiento del copiloto"], ["2", "Camarotes y comedor", "La luz, a ratos"], ["3", "Bodega y máquinas", "Casi todo"]),
          h("Tres cosas que todos saben"), ul("El ordenador de a bordo contesta con retraso, como si pensara.", "Nadie duerme en el camarote 9.", "La deuda se paga este mes."),
        ), ["Clase", "Matrícula", "Tripulación"], ["nave"]),
        wikiPage("Cómo escribir un parte", "Para contar una misión en la bitácora.", page(
          ol("Fecha y lugar.", "Qué se buscaba.", "Qué se encontró.", "Qué no va a poner nadie en el informe oficial."), note("Un parte se publica como Entrada. Así queda en la portada para quien no estuvo."),
        ), [], ["guía"]),
      ]),
      category("Carta estelar", "stars", "Mundos, estaciones y rutas.", [
        wikiPage("Plantilla de mundo", "Cópiala para cada planeta o estación.", page(
          lead("Lo primero que se ve desde la órbita."), h("Al aterrizar"), p("Aire, gravedad y quién sale a recibir."), h("Qué se compra y qué se calla"), p("Un recurso, una ley absurda y un rumor."), h("Peligros"), ul("El evidente", "El que nadie menciona"),
        ), ["Sector", "Atmósfera", "Población"], ["plantilla"]),
      ]),
      category("Especies y máquinas", "bot", "Quién más hay ahí fuera.", [
        wikiPage("Plantilla de especie", "Cópiala para una especie o un modelo.", page(lead("Cómo se la reconoce entre una multitud."), h("Cómo se comunica"), p(""), h("Qué valora"), p(""), h("Malentendidos habituales"), ul("Un gesto que ofende", "Una palabra que no se traduce")), ["Origen", "Vida media", "Trato"], ["plantilla"]),
      ]),
    ],
  }),
  build({
    id: "academy", title: "Academia", cover: "asset:role", preset: "dark-academia",
    description: "Casas, clases y pasillos con secretos. Para rol escolar con uniforme, magia o las dos cosas.",
    tagline: "El toque de queda es una sugerencia", welcome: "Recoge tu horario en secretaría y elige casa antes de cenar.",
    details: {
      description: "Una academia con demasiadas escaleras y muy pocas respuestas. Rol de estudiantes, profesorado y secretos.", category: "Rol", art: "role", tags: ["rol", "academia", "misterio"],
      levels: ["Solicitud", "Primer curso", "Segundo curso", "Tercer curso", "Delegación", "Prefectura", "Matrícula de honor", "Tutoría", "Cátedra", "Retrato en el pasillo"],
      rules: [
        "Respeta el ritmo de los demás: nadie tiene que estar siempre conectado.", "Las rivalidades son entre personajes, nunca entre personas.", "Nada de romance ni de contenido sexual con personajes menores.",
        "Un secreto se puede descubrir, pero avisa antes a quien lo escribió.", "Cada casa cuida de sus nuevos.",
      ],
    },
    home: [
      { kind: "announcement", title: "Aviso de secretaría", text: "Matrícula abierta. Elige casa, prepara tu ficha y busca el aula 3. El profesorado niega que haya un aula 4." },
      { kind: "checkin", title: "Pasar lista" }, { kind: "channels", title: "El campus" }, { kind: "featured", title: "Tablón de honor", layout: "carousel" }, { kind: "wiki", title: "Biblioteca" },
      { kind: "latest", title: "La gaceta", layout: "list" }, { kind: "members", title: "Compañeros de curso" },
    ],
    groups: [
      { name: "Secretaría", channels: [
        { name: "Matrícula", description: "Preséntate y elige casa.", kind: "text", icon: "file", topic: "¿En qué casa te ves?", features: noMasks },
        { name: "Sala de estudiantes", description: "Charla fuera de personaje.", kind: "text", icon: "chat", features: noMasks },
        { name: "Tablón", description: "Horarios, fiestas y castigos.", kind: "announcements", icon: "megaphone", roles: [{ role: "Profesorado", read: true, write: true }] },
      ] },
      { name: "El campus", channels: [scene("Aulas", "Clases, exámenes y notas que pasan de mano en mano.", "book"), scene("Patio", "Encuentros abiertos.", "leaf"), scene("Pasillos de noche", "Después del toque de queda.", "moon", "Una luz se mueve en la torre.")] },
      { name: "Casas", channels: [scene("Sala de la Garza", "Solo para la casa de la Garza.", "feather"), scene("Sala del Zorro", "Solo para la casa del Zorro.", "paw"), scene("Sala del Roble", "Solo para la casa del Roble.", "leaf")].map((channel, index) => ({ ...channel, access: "invite" as const, roles: [{ role: ["Casa de la Garza", "Casa del Zorro", "Casa del Roble"][index], read: true, write: true }] })) },
    ],
    roles: [
      role("Profesorado", 250, "#D9B26F", "#6B4A2B", "book", "shield", "amber"), role("Casa de la Garza", 60, "#9CC4E4", "#38618C", "feather", "banner", "blue"),
      role("Casa del Zorro", 60, "#F08A5D", "#8C2F39", "paw", "banner", "coral"), role("Casa del Roble", 60, "#9BC184", "#3B6044", "leaf", "banner", "mint"),
    ],
    sheets: sheets("academy"),
    wiki: [
      category("Guía del estudiante", "book", "Lo que nadie explica el primer día.", [
        wikiPage("Las tres casas", "Para elegir sin arrepentirse.", page(
          table(["Casa", "Valora", "Se le da mal"], ["Garza", "La paciencia y las buenas preguntas", "Decidirse"], ["Zorro", "El ingenio y las salidas de emergencia", "Pedir permiso"], ["Roble", "La lealtad y cumplir lo dicho", "Cambiar de idea"]),
          p("Pide tu casa en Matrícula. El equipo te da su rol y se abre su sala."),
        ), [], ["guía"]),
        wikiPage("Horario y vida en el campus", "Qué pasa cada semana.", page(
          table(["Día", "Mañana", "Tarde"], ["Lunes", "Historia prohibida", "Club"], ["Miércoles", "Práctica", "Biblioteca"], ["Viernes", "Examen sorpresa, como siempre", "Fiesta o castigo"]), note("No hay que escribir todos los días. El horario sirve para encontrarse."),
        ), [], ["guía"]),
      ]),
      category("Asignaturas y clubes", "star", "Qué se aprende y dónde se escapa la gente.", [
        wikiPage("Plantilla de asignatura", "Cópiala para cada clase o club.", page(lead("Qué se aprende de verdad."), h("Quién la da"), p(""), h("Para aprobar"), todo("Entregar el trabajo", "Sobrevivir a la práctica", "No mencionar lo del año pasado")), ["Aula", "Profesorado", "Dificultad"], ["plantilla"]),
      ]),
      category("Secretos", "key", "Rumores que alguien debería confirmar.", [
        wikiPage("Rumores del curso", "Apunta uno y deja que otra persona lo investigue.", page(ul("La torre tiene una ventana más por fuera que por dentro.", "Un retrato cambia de postura los jueves.", "Alguien contesta a las cartas del buzón cerrado.")), [], ["misterio"]),
      ]),
    ],
  }),
  build({
    id: "art", title: "Estudio de arte", cover: "asset:valley", preset: "paper-garden",
    description: "Una mesa común, paredes para colgar obra y un reto cada semana.",
    tagline: "Enseña también los bocetos", welcome: "Coge una silla. Aquí lo que está a medias también se enseña.",
    details: {
      description: "Un taller para compartir procesos, pedir opinión y dibujar en compañía.", category: "Arte", art: "pixel", tags: ["ilustración", "procesos", "retos"], levels: communityTemplate("art").levels,
      rules: [
        "Comparte obra tuya, o di de quién es.", "Si la imagen está hecha con IA, dilo.", "Opina solo cuando te lo pidan, sobre la obra y con una idea para mejorarla.", "No uses la obra de otra persona sin su permiso, tampoco para calcar o entrenar.", "Avisa del contenido sensible.",
      ],
    },
    home: [
      { kind: "featured", title: "En la pared", layout: "carousel" }, { kind: "text", title: "El reto de la semana", text: "Tres colores, una sola luz y veinte minutos. Cuélgalo en Retos con el tiempo que has tardado." },
      { kind: "latest", title: "Recién colgado", layout: "grid" }, { kind: "channels", title: "El taller" }, { kind: "checkin", title: "Un trazo al día" }, { kind: "members" },
    ],
    groups: [
      { name: "El taller", channels: [
        { name: "La mesa común", description: "Charla mientras se dibuja.", kind: "text", icon: "brush", features: noMasks },
        { name: "Bocetos", description: "A medias también vale.", kind: "gallery", icon: "edit", features: noMasks },
        { name: "Obra terminada", description: "Para mirar despacio.", kind: "gallery", icon: "gallery", features: noMasks },
        { name: "Pide opinión", description: "Di qué te preocupa de la pieza.", kind: "text", icon: "eye", topic: "¿Qué quieres que miremos: color, anatomía, composición?", features: noMasks },
      ] },
      { name: "Retos y recursos", channels: [
        { name: "Retos", description: "Uno por semana, sin premios ni prisa.", kind: "gallery", icon: "trophy", features: noMasks },
        { name: "Recursos", description: "Pinceles, paletas, referencias y guías.", kind: "text", icon: "book", features: noMasks },
        { name: "Dibujamos juntos", description: "Voz de fondo mientras cada cual trabaja.", kind: "voice", icon: "headphones" },
      ] },
    ],
    roles: [role("Comisariado", 200, "#C8453B", "#7A2620", "gallery", "banner", "coral"), role("Acepta encargos", 90, "#4F7F6B", "#28493C", "palette", "gem", "mint"), role("Aprendiendo", 20, "#D8A657", "#9C6B30", "edit", "round", "amber")],
    wiki: [
      category("Aprender", "book", "Guías hechas por quien está aquí.", [
        wikiPage("Cómo pedir y dar opinión", "Para que sirva de algo.", page(
          h("Al pedirla"), ul("Di qué buscabas.", "Señala lo que no te convence.", "Aclara si quieres ideas o solo compañía."), h("Al darla"), ol("Empieza por lo que funciona, con detalle.", "Elige una sola cosa que cambiarías.", "Explica por qué y enseña cómo."),
        ), [], ["guía"]),
        wikiPage("Plantilla de tutorial", "Cópiala para contar cómo lo haces.", page(lead("Qué sabrá hacer quien llegue al final."), h("Qué hace falta"), todo("Herramienta", "Referencia", "Tiempo"), h("Paso a paso"), ol("Primero", "Después", "Al final"), h("El fallo más común"), p("")), ["Técnica", "Nivel", "Tiempo"], ["plantilla"]),
      ]),
      category("Retos", "trophy", "Los de antes y las ideas para los próximos.", [
        wikiPage("Ideas para retos", "Elige una o añade la tuya.", page(ul("Un personaje solo con triángulos", "La misma escena de día y de noche", "Dibuja lo que tienes a la izquierda", "Un cartel para un sitio que no existe", "Diez manos en diez minutos")), [], ["retos"]),
      ]),
    ],
  }),
  build({
    id: "books", title: "Club de lectura", cover: "asset:world", preset: "parchment",
    description: "Una lectura en común cada mes, Canales sin destripes y una estantería que crece.",
    tagline: "Un capítulo más y apago la luz", welcome: "Coge sitio en el sofá. ¿Qué estás leyendo ahora?",
    details: {
      description: "Leemos lo mismo a la vez, o cada cual lo suyo, y luego lo comentamos sin estropearle el final a nadie.", category: "Escritura", art: "world", tags: ["libros", "lectura", "recomendaciones"],
      levels: ["Dedicatoria", "Prólogo", "Primer capítulo", "Marcapáginas", "Nudo", "Nota al margen", "Giro", "Desenlace", "Epílogo", "Edición ilustrada"],
      rules: ["Avisa de los destripes y di hasta qué capítulo llegas.", "Se puede abandonar un libro sin dar explicaciones.", "Se discute el libro, no a quien le ha gustado.", "No compartas copias sin permiso de su autor o editorial."],
    },
    home: [
      { kind: "announcement", title: "La lectura del mes", text: "Todavía por elegir. Propón un libro en ¿Qué leemos? y votamos entre todos." },
      { kind: "checkin", title: "Hoy he leído" }, { kind: "channels" }, { kind: "latest", title: "Reseñas", layout: "list" }, { kind: "wiki", title: "La estantería" }, { kind: "members", title: "En el sofá" },
    ],
    groups: [
      { name: "El salón", channels: [
        { name: "El sofá", description: "Charla y lecturas de cada cual.", kind: "text", icon: "book", topic: "¿Por qué página vas?", features: noMasks },
        { name: "¿Qué leemos?", description: "Propuestas para el próximo mes.", kind: "text", icon: "poll", features: noMasks },
        { name: "Recomendaciones", description: "Pide un libro según lo que te apetezca.", kind: "text", icon: "gift", features: noMasks },
      ] },
      { name: "Lectura del mes", channels: [
        { name: "Hasta la mitad", description: "Sin contar nada de la segunda parte.", kind: "text", icon: "bookmark", features: noMasks },
        { name: "Libro terminado", description: "Aquí ya se puede hablar del final.", kind: "text", icon: "eyeOff", rules: "Aquí se cuenta todo. Entra cuando hayas acabado el libro.", features: noMasks },
        { name: "Tertulia", description: "Una tarde de voz al terminar.", kind: "voice", icon: "headphones" },
      ] },
    ],
    roles: [role("Anfitriones", 200, "#AB6E35", "#5E3A1A", "crown", "shield", "amber"), role("Escribe reseñas", 90, "#8E7CC3", "#4B3B78", "feather", "banner", "violet"), role("Lectura del mes", 30, "#6FA08B", "#37574A", "bookmark", "round", "mint")],
    wiki: [
      category("Lecturas", "books", "Lo que hemos leído juntos.", [
        wikiPage("Plantilla de libro", "Cópiala para cada lectura.", page(
          lead("De qué va, sin contar de más."), h("Calendario"), table(["Fecha", "Hasta dónde"], ["Semana 1", ""], ["Semana 2", ""], ["Semana 4", "Final"]), h("Para comentar"), ul("¿Con qué personaje te irías de viaje?", "¿Qué habrías cambiado?", "¿A quién se lo regalarías?"),
        ), ["Autoría", "Año", "Páginas"], ["plantilla"]),
      ]),
      category("Guías", "compass", "Para llevar el club entre todos.", [
        wikiPage("Cómo elegimos el libro", "Un mes, una votación.", page(ol("Durante una semana, cualquiera propone uno.", "Se publica una Entrada con la encuesta.", "Gana el más votado. El segundo entra directo en la siguiente."), note("Buscad que se encuentre en bibliotecas y que no pase de 400 páginas.")), [], ["guía"]),
      ]),
    ],
  }),
  build({
    id: "cafe", title: "Café entre amigos", cover: "asset:pixel", preset: "honey",
    description: "Pequeño, tranquilo y sin deberes. Para un grupo que ya se conoce o que quiere conocerse.",
    tagline: "Lo de siempre, por favor", welcome: "Pasa, que está recién hecho.",
    details: {
      description: "Un rincón para contarnos el día, compartir fotos y quedar.", category: "Vida diaria", art: "pixel", tags: ["amigos", "charla", "vida diaria"],
      levels: ["De paso", "Primera taza", "Cara conocida", "Mesa junto a la ventana", "Lo de siempre", "Taza propia", "Llave del local", "De la casa", "Receta secreta", "Foto en la pared"],
      rules: ["Trata a los demás como en tu propia mesa.", "Lo que se cuenta aquí se queda aquí.", "Pide permiso antes de compartir fotos de alguien."],
    },
    home: [
      { kind: "checkin", title: "El café de hoy" }, { kind: "channels", title: "Mesas" }, { kind: "latest", title: "En la pizarra", layout: "list" }, { kind: "members", title: "Quién anda por aquí" },
    ],
    groups: [
      { name: "", channels: [
        { name: "La barra", description: "Para contar el día.", kind: "text", icon: "chat", topic: "¿Qué tal ha ido hoy?", features: noMasks },
        { name: "Fotos", description: "Lo que ves tú.", kind: "gallery", icon: "camera", features: noMasks },
        { name: "Planes", description: "Quedadas, películas y viajes.", kind: "text", icon: "calendar", features: noMasks },
        { name: "Música de fondo", description: "Una canción cada vez.", kind: "text", icon: "music", features: noMasks },
        { name: "Mesa grande", description: "Para hablar un rato.", kind: "voice", icon: "headphones" },
      ] },
    ],
    roles: [role("De la casa", 100, "#F2A541", "#B5651D", "heart", "round", "amber")],
    wiki: [category("Cosas nuestras", "heart", "Lo que siempre se acaba preguntando.", [wikiPage("Cumpleaños y manías", "Para acertar con el regalo.", page(table(["Quién", "Cuándo", "Le gusta", "Mejor no"], ["", "", "", ""])), [], ["nosotros"])])],
  }),
];

/** Starting points of always that no pack of the house covers, in the same shape. */
const fromTemplate = (template: CommunityTemplate, title: string): Pack => build({
  id: template.id, title, description: template.hint, cover: template.cover, preset: template.presetId, tagline: template.id === "other" ? "" : template.exampleTagline, welcome: "",
  details: { description: template.exampleDescription, category: template.category, art: template.art, rules: template.rules, tags: template.tags, levels: template.levels },
  home: template.home.map(({ id: _id, ...section }) => section), groups: template.groups, roles: [], sheets: template.maskTemplates,
});

// Built on first use: the looks come from a folder that imports this one through the operations.
let house: Pack[] | undefined, start: Pack[] | undefined;
export const housePacks = (): Pack[] => (house ??= packs());
/** What a new Space can begin with. */
export const startPacks = (): Pack[] =>
  (start ??= [...housePacks(), fromTemplate(communityTemplate("fandom"), "Fandom"), fromTemplate(communityTemplate("games"), "Juegos"), fromTemplate(communityTemplate("music"), "Música"), fromTemplate(communityTemplate("other"), "Casi en blanco")]);
export const housePack = (id: string) => startPacks().find((pack) => pack.id === id);
