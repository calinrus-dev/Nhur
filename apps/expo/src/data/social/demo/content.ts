import type { Block, BlockType, BlockVote, EntryFormat, SocialComment, SocialEntry, SocialState, WikiCategory, WikiPage } from "@nhur/domain";
import { blocksToText } from "@nhur/blocks";
import { demoPeople as people } from "./people";

type Person = keyof typeof people;
const ago = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

// ── Writing helpers ─────────────────────────────────────────────────────────
type Draft = [type: BlockType, props: Record<string, unknown>, id?: string];
const body = (...blocks: Draft[]) =>
  blocksToText(blocks.map(([type, props, id], index): Block => ({ id: id ?? `b${index + 1}`, type, props, children: [] })));
const p = (content: string): Draft => ["text", { content }];
const lead = (content: string): Draft => ["text", { content, textStyle: "lead" }];
const h2 = (content: string): Draft => ["text", { content, textStyle: "section" }];
const h3 = (content: string): Draft => ["text", { content, textStyle: "subsection" }];
const quote = (text: string, author?: string): Draft => ["quote", { text, ...(author ? { author } : {}) }];
const list = (...items: string[]): Draft => ["list", { items }];
const steps = (...items: string[]): Draft => ["list", { items, ordered: true }];
const note = (content: string, tone?: "success" | "warning" | "danger"): Draft => ["callout", { content, ...(tone ? { tone } : {}) }];
const table = (...rows: string[][]): Draft => ["table", { header: true, sortable: true, rows }];
const gallery = (...images: [asset: string, caption: string][]): Draft =>
  ["container", { layout: "gallery", images: images.map(([asset, caption]) => ({ source: `asset:${asset}`, caption })) }];
const poll = (id: string, question: string, options: string[], extra: Record<string, unknown> = {}): Draft => ["poll", { question, options, ...extra }, id];
const quiz = (id: string, question: string, options: string[], answer: number, explanation: string): Draft => poll(id, question, options, { answers: [answer], explanation });
const link = (url: string, label: string): Draft => ["link", { url, label }];

// ── Entries ─────────────────────────────────────────────────────────────────
interface Piece {
  id: string; by: Person; space: string | null; channel?: string; format: EntryFormat; hours: number; title: string; body: string;
  tags: string[]; cover?: string; likes: number; category?: string;
}
const pieces: Piece[] = [
  {
    id: "demo-mountain-breath", by: "noa", space: "role", channel: "role-lore", format: "blog", hours: 3, cover: "asset:dragon", likes: 214, category: "Crónica",
    title: "La noche en que la montaña respiró",
    tags: ["Crónica", "Montaña sin nombre", "Rol"],
    body: body(
      lead("Salimos de la posada siendo cinco. Volvimos siendo cinco, pero no las mismas personas, y Barnabé fue el primero en darse cuenta."),
      h2("El camino de la cabra"),
      p("Rowan insistió en ir delante. «Mi cabra conoce el Paso», dijo, y era verdad: la cabra conocía el Paso y no tenía ninguna intención de cruzarlo. Se plantó en el último mojón y miró hacia arriba como quien espera una disculpa.\n\nIlven sacó la brújula. La aguja llevaba tres días señalando la cocina de la posada; esa noche giró despacio y se quedó clavada en la oscuridad que había entre dos picos."),
      quote("Un mapa no dice dónde están las cosas. Dice dónde alguien se atrevió a mirar.", "Ilven Sarne"),
      h2("Lo que había entre los picos"),
      p("La montaña no estaba en ninguno de los mapas de Vael. Tampoco en los de la Torre de los Copistas. Sabela juró que la había dibujado una vez, de pequeña, y que alguien le arrancó la página.\n\nA medianoche la ladera subió un palmo. Luego bajó. Tardamos cuatro de esos movimientos en entender que nos habíamos sentado encima de algo que dormía."),
      note("Aviso de Narración: a partir de aquí la escena toca el miedo a los espacios cerrados. Quien prefiera leer solo el final puede saltar al último apartado.", "warning"),
      h2("La puerta de ceniza"),
      p("Orrin fue quien encontró la puerta. No la abrió: apoyó la mano y se quedó muy quieto. La piedra tenía el calor exacto de un pan recién hecho.\n\nNadie se rio. Nyx quiso cantar para ver si cedía y él negó con la cabeza. «Ya sabe que estamos aquí», dijo. «Lo educado es que decida si quiere recibirnos»."),
      h2("Lo que trajimos"),
      list("Una esquirla de obsidiana que se templa cuando alguien miente.", "Un mapa con un hueco del tamaño de una moneda.", "La certeza de que hay que volver antes del deshielo."),
      p("La próxima sesión es el viernes. Traed vuestra Máscara y algo que no os importe perder."),
    ),
  },
  {
    id: "demo-dithering", by: "artesana", space: "pixel", channel: "pixel-guides", format: "blog", hours: 9, cover: "asset:valley", likes: 386, category: "Guías",
    title: "Dithering sin miedo: cuándo tramar y cuándo parar",
    tags: ["Guía", "Dithering", "PixelArt", "Paletas"],
    body: body(
      lead("Tramar es mezclar dos colores a base de paciencia. Bien usado inventa un tono que no tienes; mal usado llena el dibujo de ruido."),
      h2("Qué problema resuelve"),
      p("Con pocos colores, el salto entre luz y sombra se nota. El dithering coloca píxeles de ambos tonos alternados para que el ojo los mezcle. No añade detalle: añade transición."),
      h2("Los tres patrones que uso"),
      table(["Patrón", "Va bien en", "Cuidado con"], ["Ajedrez", "Cielos y agua", "Bordes curvos"], ["Líneas", "Metal y tela", "Zonas muy pequeñas"], ["Suelto", "Tierra y hojas", "Repetirlo sin querer"]),
      h2("Paso a paso"),
      steps("Bloquea luces y sombras sin tramar nada.", "Elige una sola frontera, la que más ruido haga.", "Trama dos píxeles a cada lado y aléjate de la pantalla.", "Si no notas la mejora a tamaño real, bórralo."),
      note("Trabaja al 100 % cada pocos minutos. Con mucho zoom todo parece necesitar más trama.", "success"),
      h3("Cuándo no hacerlo"),
      p("En sprites animados la trama parpadea entre fotogramas. Ahí es mejor añadir un tono intermedio a la paleta y mantener los bordes limpios."),
      h2("Para practicar"),
      ["checklist", { items: [{ text: "Una esfera con cuatro grises", done: false }, { text: "Un atardecer de 64 × 64", done: false }, { text: "El mismo atardecer con la mitad de trama", done: false }] }],
      p("Colgad los intentos en Bocetos y procesos. Los comento todos, también los que no han salido."),
    ),
  },
  {
    id: "demo-next-palette", by: "me", space: "pixel", channel: "pixel-plaza", format: "poll", hours: 5, likes: 97,
    title: "¿Con qué paleta hacemos el próximo reto?",
    tags: ["Reto", "Paletas"],
    body: body(p("El reto de cuatro colores termina el domingo y toca preparar el siguiente. Gana la más votada el lunes por la mañana."), poll("palette", "Paleta del próximo reto", ["Atardecer en la costa, 6 tonos", "Bosque de noche, 5 tonos", "Caramelo de feria, 8 tonos", "Solo grises, sin piedad"])),
  },
  {
    id: "demo-villain-question", by: "vega", space: "role", channel: "role-tavern", format: "question", hours: 7, likes: 58,
    title: "¿Cómo presentáis a un villano sin que se note que lo es?",
    tags: ["Consejos", "Personajes", "Rol"],
    body: body(p("Es mi primera campaña dirigiendo y quiero que la persona que lleva la botica acabe siendo quien mueve los hilos. Si la hago demasiado amable van a sospechar, y si la hago seca van a sospechar también.\n\n¿Qué os ha funcionado en vuestras mesas?")),
  },
  {
    id: "demo-pixel-quiz", by: "retro", space: "pixel", channel: "pixel-plaza", format: "quiz", hours: 20, likes: 143, cover: "asset:pixel",
    title: "¿Cuánto sabes de pixel art? Cinco preguntas de café",
    tags: ["Cuestionario", "PixelArt"],
    body: body(
      p("Sin prisa y sin buscar en internet. La cuarta tiene trampa."),
      quiz("q1", "¿Qué es un «jaggie»?", ["Un escalón que rompe una línea curva", "Un color fuera de la paleta", "Un tipo de pincel"], 0, "Es el píxel que sobresale en una curva y la hace parecer dentada. Se corrige igualando el largo de los tramos."),
      quiz("q2", "En una isométrica clásica, ¿cuántos píxeles avanza la línea por cada uno que sube?", ["Uno", "Dos", "Tres"], 1, "La proporción 2:1 da líneas limpias y repetibles. Por eso la usan tantos juegos."),
      quiz("q3", "¿Para qué sirve el antialias a mano?", ["Para añadir detalle", "Para suavizar un borde con un tono intermedio", "Para reducir el tamaño del archivo"], 1, "Un tono intermedio en el sitio justo suaviza el borde sin emborronarlo."),
      quiz("q4", "¿Más colores hacen mejor un sprite?", ["Sí, siempre", "Solo si es grande", "No necesariamente"], 2, "Cada color tiene que ganarse su sitio. Muchos de los mejores sprites viven con menos de ocho."),
      quiz("q5", "¿Qué tamaño ayuda a empezar?", ["32 × 32", "512 × 512", "1920 × 1080"], 0, "En un lienzo pequeño cada decisión se ve y terminas antes. Terminar enseña mucho."),
    ),
  },
  {
    id: "demo-four-stages", by: "iris", space: "pixel", channel: "pixel-process", format: "gallery", hours: 26, likes: 271,
    title: "Cuatro escenarios, cuatro horas del día",
    tags: ["Escenarios", "Color", "Proceso"],
    body: body(p("Me propuse no repetir la luz. El que más me costó fue el del valle: a mediodía no hay sombras donde esconderse."), gallery(["pixel", "Amanecer, con la ventana aún encendida"], ["valley", "Mediodía en el valle"], ["dragon", "Última hora, brasas incluidas"], ["planet", "Noche sin una sola nube"])),
  },
  {
    id: "demo-loop-song", by: "luna", space: "orbit", channel: "orbit-music", format: "blog", hours: 14, cover: "asset:planet", likes: 188, category: "Proceso",
    title: "Un bucle no es una canción (todavía)",
    tags: ["Música", "Proceso", "Creación"],
    body: body(
      lead("Tengo una carpeta con ciento doce bucles de ocho compases. Todos suenan bien. Ninguno va a ningún sitio."),
      h2("El problema de lo que ya funciona"),
      p("Un buen bucle te da la recompensa en el segundo cuatro. A partir de ahí añades capas porque añadir es agradable, y cuando te das cuenta llevas una hora escuchando lo mismo con más platos."),
      h2("Lo que me está ayudando"),
      steps("Escribir primero el final, aunque sea feo.", "Quitar la mejor parte durante la mitad de la canción.", "Poner un temporizador y parar cuando suena."),
      quote("Si te gusta mucho, escóndelo. Que tenga que volver.", "Mi profesora de piano"),
      p("Esta semana he terminado una de verdad. Dura dos minutos y le sobra uno, pero tiene un sitio al que llega."),
    ),
  },
  {
    id: "demo-focus-question", by: "teo", space: "orbit", channel: "orbit-lab", format: "question", hours: 31, likes: 44,
    title: "¿Qué ponéis de fondo cuando necesitáis concentraros?",
    tags: ["Música", "Rutinas"],
    body: body(p("Con letra no puedo escribir y en silencio oigo la nevera. Ahora mismo voy alternando lluvia grabada y sintetizadores muy lentos.\n\nBusco cosas nuevas, cuanto más raras mejor.")),
  },
  {
    id: "demo-freesound", by: "teo", space: "orbit", channel: "orbit-lab", format: "link", hours: 46, likes: 76,
    title: "Una biblioteca de sonidos para cuando te faltan truenos",
    tags: ["Recursos", "Sonido"],
    body: body(p("La uso para texturas: puertas, trenes, lluvia sobre chapa. Mirad la licencia de cada sonido antes de publicar nada, porque cambia de uno a otro."), link("https://freesound.org/", "Freesound: grabaciones compartidas con licencia Creative Commons")),
  },
  {
    id: "demo-rumour-poll", by: "noa", space: "role", channel: "role-tavern", format: "poll", hours: 28, cover: "asset:role", likes: 132,
    title: "Votación de la posada: ¿qué rumores seguimos?",
    tags: ["Campaña", "Rol"],
    body: body(p("Hay sitio para dos tramas antes del deshielo. Podéis marcar más de una."), poll("rumour", "Rumores que merecen una visita", ["El faro que se enciende sin farero", "La carta que Rowan se escribió a sí mismo", "El sótano sin escaleras de Barnabé", "La subasta de recuerdos de la Dama de Marea"], { multiple: true })),
  },
  {
    id: "demo-pass-quiz", by: "kai", space: "role", channel: "role-lore", format: "quiz", hours: 52, cover: "asset:valley", likes: 119,
    title: "¿Sobrevivirías al Paso de las Nieblas?",
    tags: ["Cuestionario", "Paso de las Nieblas"],
    body: body(
      p("Todo lo que necesitas está en la wiki. Orrin no se hace responsable de los suspensos."),
      quiz("p1", "La niebla toca el suelo. ¿Qué haces?", ["Encender una antorcha", "Pararte y contar en voz alta", "Correr hacia el último mojón"], 1, "La niebla repite lo que oye con un segundo de retraso. Si el eco llega antes que tu voz, no estás a solas."),
      quiz("p2", "Alguien te llama por tu nombre desde el barranco.", ["Contestas", "Preguntas quién es", "Le pides que diga el suyo"], 2, "Lo que vive en el Paso puede aprender tu nombre, pero no puede inventarse uno."),
      quiz("p3", "¿Qué no debe faltar en la mochila?", ["Sal gruesa", "Un espejo", "Vino caliente"], 0, "La sal marca por dónde has pasado. El vino ayuda, pero no cuenta."),
    ),
  },
  {
    id: "demo-first-sheet", by: "me", space: "role", channel: "role-tavern", format: "blog", hours: 60, cover: "asset:world", likes: 67,
    title: "Mi primera ficha tenía tres páginas. La buena tiene seis líneas",
    tags: ["Personajes", "Escritura", "Consejos"],
    body: body(
      p("Llegué con la genealogía completa de Áster: abuelos, constelaciones favoritas, una alergia. En la primera escena no usé nada de eso."),
      h2("Lo que sí usé"),
      list("Algo que quiere y no puede conseguir sola.", "Algo que oculta y se le nota.", "Una costumbre pequeña que otros puedan señalar."),
      p("Con esas tres líneas cualquiera puede darte una escena. El resto fue apareciendo jugando, y casi todo salió mejor que lo que tenía escrito."),
      note("Si acabas de llegar: deja huecos en la ficha. Los huecos son invitaciones."),
    ),
  },
  {
    id: "demo-houses", by: "bruma", space: "academy", channel: "academy-hall", format: "poll", hours: 17, cover: "asset:world", likes: 84,
    title: "El sombrero está roto: elegid casa a mano alzada",
    tags: ["Academia", "Rol"],
    body: body(p("La directora insiste en que es provisional. Llevamos once años así."), poll("house", "¿Dónde dejas la maleta?", ["Casa del Búho: preguntas a deshora", "Casa del Tejo: raíces y secretos", "Casa de la Lámpara: nadie se queda atrás", "Duermo en la biblioteca"])),
  },
  {
    id: "demo-sector-slang", by: "teo", space: "sector9", channel: "sector-feed", format: "blog", hours: 38, cover: "asset:pixel", likes: 156, category: "Guías",
    title: "Hablar como alguien del nivel 3 en cinco minutos",
    tags: ["Ciberpunk", "Ambientación", "Rol"],
    body: body(
      lead("Si dices «contrato» en el mercado, nadie te contesta. Si dices «recado», te preguntan cuánto pesa."),
      table(["Palabra", "Significa", "Ejemplo"], ["Recado", "Encargo ilegal", "«Tengo un recado para el nivel 12»"], ["Lluvia", "Vigilancia", "«Hoy hay lluvia, muévete por dentro»"], ["Prestado", "Robado", "«El implante es prestado»"], ["Fideos", "Reunión", "«¿Unos fideos a las tres?»"]),
      p("No hace falta usarlo todo. Una palabra por escena basta para que la ciudad suene a ciudad."),
      ["code", { language: "Mensaje interceptado", content: "> recado / nivel 12 / pesa poco\n> hay lluvia hasta las 04:00\n> fideos donde siempre" }],
    ),
  },
  {
    id: "demo-paper-steps", by: "iris", space: "papergarden", channel: "paper-wall", format: "gallery", hours: 74, likes: 93,
    title: "Papeles que perdonan y papeles que no",
    tags: ["Papiroflexia", "Materiales"],
    body: body(p("He doblado el mismo modelo con tres papeles. El orden es de más amable a más cruel."), gallery(["role", "Kraft fino: marca bien y no se rompe"], ["valley", "Algodón: precioso, pero se abre"], ["world", "Seda encolada: un pliegue, una oportunidad"])),
  },
  {
    id: "demo-margin-question", by: "bruma", space: "margins", channel: "margin-table", format: "question", hours: 66, likes: 39,
    title: "¿Subrayáis los libros o es un pecado?",
    tags: ["Lectura", "Manías"],
    body: body(p("Yo escribo a lápiz y muy pequeño, por si el libro se ofende. Mi hermana usa rotulador fluorescente y duerme tranquila."), quote("Un libro sin marcas es un libro que no ha discutido con nadie.", "Nota en un ejemplar de segunda mano")),
  },
  {
    id: "demo-hello-global", by: "vega", space: null, format: "blog", hours: 11, likes: 51,
    title: "Llevo una semana aquí y ya debo dos partidas",
    tags: ["Presentación"],
    body: body(p("Entré buscando una guía para dibujar estrellas y acabé siendo un dragón que cabe en una mochila. No me quejo.\n\nSi alguien más está empezando y le da vergüenza escribir la primera línea: yo fui la persona que saludó en el canal equivocado. Dos veces. Se sobrevive.")),
  },
];
/** Plans of the fictional authors, to see how each one changes what they publish. */
const plans: Partial<Record<Person, SocialEntry["creatorPlan"]>> = { noa: "glow_up", kai: "glow_up", artesana: "glow", retro: "glow" };
const makeEntry = ({ id, by, space, channel, format, hours, title, body, tags, cover, likes, category }: Piece): SocialEntry => ({
  id,
  spaceId: space,
  channelId: channel ?? null,
  authorId: people[by].id,
  authorName: people[by].name,
  title,
  body,
  art: null,
  createdAt: ago(hours),
  format,
  tags,
  likeCount: likes,
  ...(cover ? { cover } : {}),
  ...(category ? { category } : {}),
  ...(plans[by] ? { creatorPlan: plans[by] } : {}),
});
/** Likes of the Entries that other parts of the demonstration create. */
const earlierLikes: Record<string, number> = {
  "example-valley": 248, "example-dragon": 173, "example-orbit": 91, "example-pixel-guide": 320, "example-orbit2": 134,
  "demo-academy-diary": 102, "demo-sector-noodles": 87, "demo-paper-crane": 64, "demo-margin-travel": 48,
};

// ── Comments ────────────────────────────────────────────────────────────────
interface Said { by: Person; text: string; hours: number; likes?: Person[]; replies?: Omit<Said, "replies">[] }
const conversations: Record<string, Said[]> = {
  "demo-mountain-breath": [
    { by: "iris", text: "La página arrancada de Sabela. No estaba preparada para que volviera a salir.", hours: 2.6, likes: ["noa", "kai", "vega", "me"], replies: [
      { by: "noa", text: "Llevaba guardándola desde la segunda sesión 😌", hours: 2.4, likes: ["iris", "kai"] },
      { by: "kai", text: "Orrin sabe algo y no lo va a decir hasta que le den de cenar.", hours: 2.1, likes: ["iris", "artesana"] },
    ] },
    { by: "retro", text: "La cabra tenía razón. La cabra siempre tiene razón.", hours: 2.2, likes: ["noa", "vega", "luna", "kai", "me"] },
    { by: "vega", text: "Gracias por el aviso antes de la escena de la puerta. Se agradece mucho poder saltar al final.", hours: 1.4, likes: ["noa", "iris"] },
    { by: "me", text: "Áster se apunta a volver. Lleva un frasco y cero sentido común.", hours: 0.8, likes: ["noa"] },
  ],
  "demo-dithering": [
    { by: "vega", text: "Lo de mirarlo al 100 % cada pocos minutos me ha salvado un cielo entero.", hours: 8, likes: ["artesana", "retro", "me"], replies: [{ by: "artesana", text: "¡Enséñalo! Los cielos son lo más agradecido para empezar.", hours: 7.5, likes: ["vega"] }] },
    { by: "retro", text: "Añadiría un patrón: el que haces sin querer a las dos de la mañana y al día siguiente resulta que funciona.", hours: 6.2, likes: ["artesana", "luna", "iris"] },
    { by: "noa", text: "¿En mapas lo usarías para el relieve o solo para el agua?", hours: 4.1, replies: [{ by: "artesana", text: "Para el agua sin dudar. En el relieve prefiero líneas, se lee mejor en pequeño.", hours: 3.9, likes: ["noa"] }] },
  ],
  "demo-villain-question": [
    { by: "noa", text: "Dale un problema real y deja que el grupo la ayude. Cuando se descubra todo, lo que duele no es que mintiera, sino que parte era verdad.", hours: 6.4, likes: ["vega", "kai", "iris", "me", "bruma"], replies: [
      { by: "vega", text: "Ay. Me encanta y me da miedo a la vez. Ya sé qué problema es.", hours: 6, likes: ["noa"] },
      { by: "kai", text: "Y pacta los límites antes. Una traición bien avisada fuera de personaje se disfruta el doble.", hours: 5.5, likes: ["noa", "vega"] },
    ] },
    { by: "bruma", text: "Que tenga razón en algo importante antes que nadie. La gente deja de mirar a quien acierta.", hours: 5.1, likes: ["vega", "noa", "teo"] },
    { by: "artesana", text: "Barnabé hizo un descuento sospechoso en la sesión dos y nadie dijo nada. Solo lo comento.", hours: 3.2, likes: ["noa", "vega", "retro"] },
  ],
  "demo-next-palette": [
    { by: "luna", text: "Solo grises, sin piedad. No acepto preguntas.", hours: 4.2, likes: ["retro", "me"] },
    { by: "artesana", text: "Caramelo de feria tiene un rosa que pide a gritos un algodón de azúcar.", hours: 3.7, likes: ["iris"] },
  ],
  "demo-four-stages": [
    { by: "artesana", text: "La ventana encendida al amanecer. Ese píxel cuenta la historia entera.", hours: 25, likes: ["iris", "retro", "luna", "me"] },
    { by: "teo", text: "¿Usaste la misma paleta base en los cuatro?", hours: 22, replies: [{ by: "iris", text: "Compartían seis tonos y cada uno tenía dos propios.", hours: 21, likes: ["teo", "artesana"] }] },
  ],
  "demo-loop-song": [
    { by: "teo", text: "Lo de escribir primero el final me lo llevo. Tengo doscientos bucles y una sola coda.", hours: 12, likes: ["luna", "me"] },
    { by: "retro", text: "«Le sobra uno» es la frase más honesta que he leído sobre producir música.", hours: 10, likes: ["luna"], replies: [{ by: "luna", text: "Es que le sobra uno de verdad jajaja", hours: 9.6, likes: ["retro", "teo"] }] },
  ],
  "demo-focus-question": [
    { by: "luna", text: "Grabaciones de estaciones de tren vacías. Hay algo en el eco que me deja pensar.", hours: 29, likes: ["teo", "vega"] },
    { by: "me", text: "Bandas sonoras de juegos antiguos: están hechas para acompañar sin pedir atención.", hours: 27, likes: ["teo", "retro", "luna"] },
  ],
  "demo-first-sheet": [
    { by: "noa", text: "«Los huecos son invitaciones» se va directo al tablón de la posada.", hours: 57, likes: ["me", "kai", "iris"] },
    { by: "kai", text: "La alergia la vamos a usar. Te aviso.", hours: 55, likes: ["me", "noa"] },
  ],
  "demo-pixel-quiz": [{ by: "vega", text: "Cuatro de cinco. Caí en la trampa con todas las de la ley.", hours: 17, likes: ["retro"] }],
  "demo-hello-global": [{ by: "bruma", text: "El canal equivocado es donde se conoce a la mejor gente.", hours: 9, likes: ["vega", "me", "noa"] }],
  "demo-rumour-poll": [{ by: "artesana", text: "Barnabé pide que conste que el sótano no existe y que está perfectamente ventilado.", hours: 26, likes: ["noa", "kai", "vega", "me"] }],
  "demo-margin-question": [{ by: "noa", text: "Lápiz blando y sin remordimientos. Mis libros prestados vuelven con más opiniones de las que llevaban.", hours: 61, likes: ["bruma", "iris"] }],
  "example-dragon": [{ by: "iris", text: "Voto por el bosque petrificado, aunque solo sea por dibujarlo.", hours: 90, likes: ["noa"] }],
  "example-valley": [{ by: "luna", text: "Esa luz merece banda sonora. Me pongo con ello.", hours: 96, likes: ["artesana", "me"] }],
};
const wikiConversations: Record<string, Said[]> = {
  "wiki-ilven": [
    { by: "kai", text: "Falta contar lo de la brújula y la cocina.", hours: 40, likes: ["noa"], replies: [{ by: "noa", text: "Todo a su tiempo. La brújula tiene su propia página.", hours: 39, likes: ["kai", "iris"] }] },
  ],
  "wiki-linterna": [{ by: "vega", text: "¿El guiso se puede pedir para llevar? Pregunta un dragón.", hours: 30, likes: ["artesana", "noa", "me"] }],
};
function speak(target: SocialComment["target"], targetId: string, spaceId: string | null, said: Said[]): SocialComment[] {
  const row = ({ by, text, hours, likes = [] }: Omit<Said, "replies">, id: string, parentId: string | null): SocialComment => ({
    id, target, targetId, spaceId, parentId, authorId: people[by].id, authorName: people[by].name, body: text, createdAt: ago(hours), likes: likes.map((person) => people[person].id),
  });
  return said.flatMap((item, index) => {
    const id = `${targetId}-c${index + 1}`;
    return [row(item, id, null), ...(item.replies ?? []).map((reply, place) => row(reply, `${id}-r${place + 1}`, id))];
  });
}

// ── Votes ───────────────────────────────────────────────────────────────────
/** Choices of each person, in the order of the options. */
const ballots: [entryId: string, blockId: string, choices: Partial<Record<Person, number[]>>][] = [
  ["demo-next-palette", "palette", { artesana: [2], retro: [1], luna: [3], iris: [2], noa: [0], teo: [3], vega: [2], bruma: [1] }],
  ["demo-rumour-poll", "rumour", { kai: [1, 2], iris: [3], vega: [0, 2], bruma: [3], artesana: [0], retro: [1, 3], teo: [2] }],
  ["demo-houses", "house", { kai: [1], iris: [0], vega: [2], noa: [0], luna: [2], teo: [3], me: [0] }],
  ["demo-pixel-quiz", "q1", { vega: [0], luna: [0], teo: [2] }],
  ["demo-pixel-quiz", "q2", { vega: [1], luna: [1] }],
  ["demo-pixel-quiz", "q3", { vega: [1] }],
  ["demo-pixel-quiz", "q4", { vega: [0] }],
  ["demo-pixel-quiz", "q5", { vega: [0] }],
];
const votes: BlockVote[] = ballots.flatMap(([entryId, blockId, choices]) =>
  (Object.entries(choices) as [Person, number[]][]).map(([person, chosen]) => ({ entryId, blockId, userId: people[person].id, choices: chosen, votedAt: ago(2) })));

// ── Wiki ────────────────────────────────────────────────────────────────────
const category = (id: string, spaceId: string, parentId: string | null, position: number, name: string, icon: string, cover: string | null, description: string): WikiCategory => ({
  id, spaceId, parentId, position, name, icon, cover: cover && `asset:${cover}`, description,
});
const categories: WikiCategory[] = [
  category("wiki-cat-people", "role", null, 0, "Personajes", "users", "role", "Quién es quién en el valle, contado por quienes lo interpretan."),
  category("wiki-cat-party", "role", "wiki-cat-people", 0, "Compañía del viernes", "swords", "dragon", "Quienes cruzaron el Paso y volvieron."),
  category("wiki-cat-folk", "role", "wiki-cat-people", 1, "Gente del valle", "user", "valley", "Vecinos, comerciantes y personas a las que conviene saludar."),
  category("wiki-cat-places", "role", null, 1, "Lugares", "map", "valley", "Del puerto a la montaña que no sale en los mapas."),
  category("wiki-cat-north", "role", "wiki-cat-places", 0, "El norte", "compass", "dragon", "Más allá del último mojón."),
  category("wiki-cat-factions", "role", null, 2, "Facciones", "shield", "world", "Gremios, torres y otras formas de ponerse de acuerdo."),
  category("wiki-cat-items", "role", null, 3, "Objetos y reliquias", "gem", "planet", "Cosas que alguien quiso esconder."),
  category("wiki-cat-basics", "pixel", null, 0, "Fundamentos", "book", "pixel", "Lo que conviene saber antes de abrir el lienzo."),
  category("wiki-cat-tools", "pixel", null, 1, "Herramientas", "palette", "valley", "Programas, formatos y atajos."),
];
interface Lore {
  id: string; space: string; category: string | null; by: Person; title: string; summary: string; cover?: string; hours: number;
  infobox: Record<string, string>; tags: string[]; body: string; status?: WikiPage["status"]; note?: string;
}
const lore: Lore[] = [
  {
    id: "wiki-ilven", space: "role", category: "wiki-cat-party", by: "noa", title: "Ilven Sarne", cover: "asset:valley", hours: 44,
    summary: "Cartógrafa itinerante. Dibuja lugares que aún no existen y luego los encuentra.",
    infobox: { Origen: "Puerto de Vael", Edad: "34", Oficio: "Cartógrafa", Afiliación: "Compañía del viernes", Lleva: "La Brújula de lo Perdido" },
    tags: ["cartografía", "Vael", "compañía"],
    body: body(
      p("Ilven dibujó su primer mapa con carbón en la pared de la cocina y acertó la ruta de un barco que todavía no había zarpado. Desde entonces los gremios la contratan y la vigilan a partes iguales."),
      h2("Personalidad"),
      p("Escucha más de lo que habla. Cuando algo no encaja dobla la esquina del mapa, y quienes viajan con ella han aprendido a contar esquinas."),
      h2("La montaña"),
      p("Busca la montaña que nadie recuerda. Encontró su propia letra en un mojón del Paso de las Nieblas, fechada diez años antes de su primera visita."),
      quote("Todo camino miente un poco. Yo los escucho.", "Ilven Sarne"),
      h2("Relaciones"),
      list("Rowan Medialuna: su guía, su peor influencia.", "Sabela Tintanegra: comparten el mismo recuerdo arrancado.", "El Gremio de Mareas: le deben dinero y prefieren no hablarlo."),
    ),
  },
  {
    id: "wiki-orrin", space: "role", category: "wiki-cat-party", by: "kai", title: "Orrin de la Ceniza", cover: "asset:dragon", hours: 70,
    summary: "Mercenario retirado que repara tejados y finge que no sabe pelear.",
    infobox: { Origen: "Las Fraguas Hundidas", Edad: "Aparenta 40", Oficio: "Techador", Debilidad: "El olor a pan recién hecho", Estado: "Vivo, a regañadientes" },
    tags: ["fuego", "compañía", "Fraguas Hundidas"],
    body: body(
      p("Vendió espada y llama a tres coronas distintas hasta que una ciudad entera pagó su último contrato. Llegó a La Linterna Torcida un invierno, arregló una gotera sin que nadie se lo pidiera y se quedó."),
      h2("El fuego"),
      p("No lo lanza: lo contiene. Cuando pierde la calma, las velas de la sala se inclinan hacia él."),
      note("Kai pide pactar cualquier escena que toque el incendio de las Fraguas.", "warning"),
      h2("Su sombra"),
      p("Pesa más que él y a veces se mueve tarde. Nadie se lo ha comentado dos veces."),
    ),
  },
  {
    id: "wiki-sabela", space: "role", category: "wiki-cat-party", by: "iris", title: "Sabela Tintanegra", cover: "asset:role", hours: 96,
    summary: "Iluminadora de grimorios. Lo que pinta se queda, así que pregunta dos veces antes de pintar.",
    infobox: { Origen: "Torre de los Copistas", Edad: "22", Oficio: "Iluminadora", Familiar: "Punto, un borrón", Afiliación: "Ninguna, ya no" },
    tags: ["tinta", "magia", "compañía", "Copistas"],
    body: body(
      p("Escapó de la torre con los dedos manchados y un libro que se escribe solo. Cada página nueva narra algo que todavía no ha pasado."),
      h2("La tinta negra"),
      p("Dibuja lo que necesita y lo saca del papel. Una llave dura una hora; una puerta, lo que tarde en secarse."),
      h2("Punto"),
      p("Vive en el margen del cuaderno, come comas y tiene miedo de los secantes."),
    ),
  },
  {
    id: "wiki-barnabe", space: "role", category: "wiki-cat-folk", by: "artesana", title: "Barnabé el Posadero", hours: 120,
    summary: "Primero cenas. Luego le cuentas quién te persigue.",
    infobox: { Edad: "61", Oficio: "Posadero", Sede: "La Linterna Torcida", "Plato estrella": "Guiso de raíz y miel" },
    tags: ["posada", "vecinos"],
    body: body(
      p("Todo el valle ha dormido alguna vez bajo su techo y nadie recuerda haberlo visto llegar. Apunta las deudas en la viga del comedor y las perdona en invierno."),
      h2("Lo que no cuenta"),
      p("Hay una trampilla detrás de los barriles. Dice que da a un sótano, y cuando le preguntan por las escaleras cambia de tema con pan."),
    ),
  },
  {
    id: "wiki-dama", space: "role", category: "wiki-cat-folk", by: "bruma", title: "La Dama de Marea", cover: "asset:planet", hours: 150,
    summary: "Cambia objetos perdidos por recuerdos. Nunca miente, y eso no tranquiliza a nadie.",
    infobox: { Origen: "Bajo el faro apagado", Trato: "Un recuerdo por un objeto", Aparece: "Cuando la niebla toca el suelo" },
    tags: ["mar", "tratos", "faro"],
    body: body(
      p("No es una villana ni una aliada: es un comercio. Quien acude a ella sale con lo que buscaba y con un hueco que tarda semanas en notar."),
      h2("Normas del trato"),
      steps("Ella pone el precio una sola vez.", "El recuerdo lo elige quien compra.", "No hay devoluciones, pero sí segundas visitas."),
      quote("Todo lo que el mar se lleva, lo presta.", "La Dama de Marea"),
    ),
  },
  {
    id: "wiki-linterna", space: "role", category: "wiki-cat-places", by: "artesana", title: "La Linterna Torcida", cover: "asset:role", hours: 52,
    summary: "La posada donde empiezan casi todas las historias y donde se pagan casi todas las deudas.",
    infobox: { Región: "Valle medio", Dueño: "Barnabé", Habitaciones: "Nueve, o diez si llueve", "Conocido por": "No cerrar nunca" },
    tags: ["posada", "valle"],
    body: body(
      p("La linterna de la entrada cuelga ladeada desde la primera noche. Cada vez que alguien la endereza, a la mañana siguiente vuelve a estar torcida."),
      h2("Rincones"),
      list("La viga de las deudas, sobre la mesa larga.", "La habitación diez, que solo aparece con lluvia.", "El tablón, donde los encargos se clavan con tenedores."),
      h2("Costumbres"),
      p("Nadie desenvaina dentro. No hay cartel ni castigo: simplemente, las espadas no salen."),
    ),
  },
  {
    id: "wiki-vael", space: "role", category: "wiki-cat-places", by: "noa", title: "Puerto de Vael", cover: "asset:world", hours: 130,
    summary: "Ciudad de mareas largas, gremios orgullosos y mapas con errores a propósito.",
    infobox: { Región: "Costa oeste", Gobierno: "Consejo de Gremios", Población: "Unas doce mil almas", Clima: "Viento y sal" },
    tags: ["Vael", "gremios", "mar"],
    body: body(
      p("En Vael todo mapa oficial lleva un error firmado. Así se sabe quién copió a quién, y así se hunden cada año dos o tres barcos muy confiados."),
      h2("Barrios"),
      table(["Barrio", "Se va a", "Se evita por"], ["Muelle Alto", "Contratar tripulación", "Los precios"], ["Las Velas", "Comprar telas y rumores", "Los vendedores"], ["Bajamar", "Encontrar lo que nadie vende", "La marea"]),
      h2("El faro apagado"),
      p("Lleva cuarenta años sin farero. Algunas noches se enciende igualmente, siempre hacia tierra."),
    ),
  },
  {
    id: "wiki-paso", space: "role", category: "wiki-cat-north", by: "kai", title: "Paso de las Nieblas", cover: "asset:valley", hours: 84,
    summary: "El único camino al norte. Lo que vive en él aprende nombres.",
    infobox: { Región: "El norte", Travesía: "Dos días, con suerte", Peligro: "Alto", "Mejor época": "Antes del deshielo" },
    tags: ["norte", "niebla", "peligro"],
    body: body(
      p("Los mojones los puso el Gremio de Mareas y ninguno está donde lo dejaron. La niebla repite lo que oye con un segundo de retraso."),
      h2("Consejos de quien ha vuelto"),
      steps("Marca el camino con sal gruesa.", "No contestes si te llaman: pide que digan su nombre.", "Si el eco llega antes que tu voz, siéntate y espera."),
      note("Viajar sin guía es una forma cara de donar el equipaje.", "danger"),
    ),
  },
  {
    id: "wiki-montana", space: "role", category: "wiki-cat-north", by: "noa", title: "La montaña sin nombre", cover: "asset:dragon", hours: 6,
    summary: "No sale en los mapas. Respira cuatro veces por noche.",
    infobox: { Región: "Más allá del Paso", Descubierta: "Este invierno, o hace diez años", Peligro: "Desconocido" },
    tags: ["norte", "misterio", "montaña"],
    body: body(
      p("Apareció entre dos picos una noche de viernes. La ladera sube un palmo y vuelve a bajar, despacio, como el costado de un animal dormido."),
      h2("La puerta de ceniza"),
      p("En la cara este hay una puerta sin bisagras. Está caliente. Orrin fue quien la encontró y quien pidió que no se abriera."),
      h2("Preguntas abiertas"),
      ["checklist", { items: [{ text: "¿Quién escribió los mojones con la letra de Ilven?" }, { text: "¿Qué falta en el hueco del mapa?" }, { text: "¿Qué pasa si despierta?" }] }],
    ),
  },
  {
    id: "wiki-gremio", space: "role", category: "wiki-cat-factions", by: "noa", title: "Gremio de Mareas", hours: 160,
    summary: "Controla las rutas, los peajes y la versión oficial de casi todo.",
    infobox: { Lema: "«Quien traza, cobra»", Sede: "Puerto de Vael", Líder: "Maestra Odile Brann", Rivales: "La Torre de los Copistas" },
    tags: ["Vael", "gremios", "cartografía"],
    body: body(
      p("Empezó como una cooperativa de prácticos del puerto. Hoy ningún barco sale de Vael sin su sello, y ningún mapa sin su error."),
      h2("Rangos"),
      table(["Rango", "Función"], ["Sonda", "Mide y calla"], ["Práctico", "Guía barcos"], ["Trazador", "Dibuja la versión oficial"], ["Maestra", "Decide qué se borra"]),
    ),
  },
  {
    id: "wiki-copistas", space: "role", category: "wiki-cat-factions", by: "iris", title: "Torre de los Copistas", cover: "asset:world", hours: 175,
    summary: "Guardan todos los libros del mundo. No dicen cuántos han cambiado.",
    infobox: { Lema: "«Lo escrito, fue»", Sede: "Una torre sin puerta", Fundación: "Año borrado", Rivales: "Gremio de Mareas" },
    tags: ["Copistas", "magia", "libros"],
    body: body(
      p("Se entra a los siete años y se sale cuando se termina el libro asignado. La mayoría de los libros no tienen última página."),
      h2("El voto"),
      p("Copiar sin leer. Quien lee lo que copia aparece, tarde o temprano, en el texto."),
      quote("No arrancamos páginas. Las guardamos en otro sitio.", "Regla de la torre"),
    ),
  },
  {
    id: "wiki-brujula", space: "role", category: "wiki-cat-items", by: "noa", title: "La Brújula de lo Perdido", cover: "asset:planet", hours: 36,
    summary: "No señala el norte: señala lo que has perdido y aún quieres.",
    infobox: { Tipo: "Instrumento", Rareza: "Única", Portador: "Ilven Sarne", Paradero: "Su bolsillo izquierdo" },
    tags: ["reliquia", "Vael", "cartografía"],
    body: body(
      p("Parece una brújula corriente de latón. Quien la sostiene ve girar la aguja hacia algo que perdió, siempre que todavía le importe."),
      h2("Propiedades"),
      list("Con dos personas tocándola, señala lo que ambas comparten.", "No funciona con lo que se ha olvidado.", "Tres días antes de la montaña se quedó apuntando a la cocina de la posada."),
      note("Si la aguja se para, no significa que lo hayas encontrado. Significa que has dejado de buscarlo.", "warning"),
    ),
  },
  {
    id: "wiki-obsidiana", space: "role", category: "wiki-cat-items", by: "kai", title: "Obsidiana estelar", hours: 58,
    summary: "Piedra negra que se templa cuando alguien miente cerca.",
    infobox: { Tipo: "Mineral", Rareza: "Muy rara", Origen: "La montaña sin nombre", Valor: "Una casa, o una amistad" },
    tags: ["reliquia", "montaña", "norte"],
    body: body(
      p("Guarda dentro puntos de luz que no coinciden con ningún cielo conocido. Áster asegura que falta una estrella y que sabe cuál es."),
      h2("Usos"),
      list("Jueces y prestamistas la llevan en un anillo.", "En una partida de cartas es de pésima educación.", "Molida, sirve de tinta. Sabela no ha querido explicar para qué."),
    ),
  },
  {
    id: "wiki-aster", space: "role", category: "wiki-cat-party", by: "me", title: "Áster Vahl", cover: "asset:world", hours: 4, status: "submitted",
    summary: "Astrónoma sin observatorio. Lleva una estrella en un frasco y busca a quién devolvérsela.",
    infobox: { Origen: "Las Islas Bajas", Edad: "25", Oficio: "Astrónoma", Lleva: "Un fragmento de estrella" },
    tags: ["compañía", "estrellas"],
    body: body(
      p("Cayó una estrella en su isla y solo ella la oyó pedir ayuda. Guardó el fragmento en un frasco de mermelada y salió en el primer barco."),
      h2("Personalidad"),
      p("Pregunta demasiado y se disculpa poco. Cuenta estrellas para dormir y se enfada si el total cambia."),
      h2("El fragmento"),
      p("Brilla más cerca de la obsidiana estelar. No sabe si es alegría o miedo."),
    ),
  },
  {
    id: "wiki-faro", space: "role", category: "wiki-cat-places", by: "me", title: "El faro apagado", cover: "asset:planet", hours: 90, status: "rejected",
    note: "¡Muy buen ambiente! Solo falta decir quién fue el último farero, porque lo mencionan en la página de Vael.",
    summary: "Se enciende sin farero y siempre alumbra hacia tierra.",
    infobox: { Región: "Costa oeste", Estado: "Abandonado" },
    tags: ["Vael", "mar", "misterio"],
    body: body(p("Desde el muelle parece una muela rota. De noche, algunas veces, gira."), h2("Lo que vi al desembarcar"), p("Una luz verde, tres segundos. Apuntaba a la posada, que está a dos días de camino.")),
  },
  {
    id: "wiki-px-size", space: "pixel", category: "wiki-cat-basics", by: "retro", title: "Elegir el tamaño del lienzo", cover: "asset:pixel", hours: 200,
    summary: "Menos píxeles son menos decisiones. Empieza pequeño y crece cuando te falte sitio.",
    infobox: { Nivel: "Inicial", "Para empezar": "32 × 32", Lectura: "2 minutos" },
    tags: ["principiantes", "lienzo"],
    body: body(p("El tamaño decide cuánto puedes contar y cuánto vas a tardar."), table(["Tamaño", "Sirve para", "Tiempo"], ["16 × 16", "Iconos y objetos", "Una tarde"], ["32 × 32", "Personajes", "Un día"], ["64 × 64", "Escenas pequeñas", "Varios días"], ["160 × 90", "Escenarios", "Semanas"]), note("Trabaja siempre a tamaño real y amplía solo al exportar.", "success")),
  },
  {
    id: "wiki-px-hue", space: "pixel", category: "wiki-cat-basics", by: "artesana", title: "Cambio de tono en las sombras", cover: "asset:valley", hours: 180,
    summary: "Una sombra no es el mismo color con menos luz: también cambia de temperatura.",
    infobox: { Nivel: "Medio", Relacionado: "Paletas cortas" },
    tags: ["color", "paletas", "luz"],
    body: body(p("Mueve las sombras hacia el azul o el violeta y las luces hacia el amarillo. El dibujo gana aire sin añadir ni un color."), h2("Ejercicio"), steps("Elige un verde medio.", "Baja la luz y gira el tono hacia el azul.", "Sube la luz y gíralo hacia el amarillo.", "Compara con la versión que solo oscurece.")),
  },
  {
    id: "wiki-px-export", space: "pixel", category: "wiki-cat-tools", by: "vega", title: "Exportar sin que se vea borroso", hours: 12, status: "submitted",
    summary: "Por qué tu sprite se emborrona al subirlo y cómo evitarlo.",
    infobox: { Nivel: "Inicial", Formato: "PNG" },
    tags: ["exportar", "principiantes"],
    body: body(p("Al ampliar una imagen, muchos programas suavizan los bordes. En pixel art eso es justo lo que no quieres."), h2("Pasos"), steps("Amplía por un número entero: 2, 4 u 8 veces.", "Elige el método «vecino más próximo».", "Guarda en PNG, nunca en JPG."), p("Si aun así se ve raro, comprueba que quien la muestra no la esté encogiendo.")),
  },
];
const makePage = ({ id, space, category, by, title, summary, cover, hours, infobox, tags, body, status = "approved", note }: Lore): WikiPage => ({
  id,
  spaceId: space,
  categoryId: category,
  title,
  summary,
  cover: cover ?? null,
  body,
  infobox: Object.entries(infobox).map(([label, value]) => ({ label, value })),
  tags,
  authorId: people[by].id,
  authorName: people[by].name,
  status,
  ...(note ? { reviewNote: note } : {}),
  createdAt: ago(hours + 48),
  updatedAt: ago(hours),
});

/** Entries of every format with their conversations and votes, and the wiki of two Spaces. */
export function contentDemo(state: SocialState): SocialState {
  const entries = [...state.entries.map((entry) => ({ ...entry, likeCount: earlierLikes[entry.id] ?? 0 })), ...pieces.map(makeEntry)];
  const place = new Map(entries.map((entry) => [entry.id, entry.spaceId]));
  const comments = [
    ...Object.entries(conversations).flatMap(([id, said]) => speak("entry", id, place.get(id) ?? null, said)),
    ...Object.entries(wikiConversations).flatMap(([id, said]) => speak("wiki", id, "role", said)),
  ];
  return {
    ...state,
    memberships: [...new Set([...state.memberships, "role"])],
    entries: entries.map((entry) => ({ ...entry, commentCount: comments.filter((comment) => comment.target === "entry" && comment.targetId === entry.id).length })),
    comments: [...(state.comments ?? []), ...comments],
    votes: [...(state.votes ?? []), ...votes],
    likes: [...state.likes, "demo-mountain-breath", "demo-dithering", "demo-hello-global"],
    bookmarks: [...state.bookmarks, "demo-dithering"],
    wikiCategories: [...(state.wikiCategories ?? []), ...categories],
    wikiPages: [...(state.wikiPages ?? []), ...lore.map(makePage)],
  };
}
