import { encodeMedia, rollDice, rollText, type DiceRequest, type MessageKind, type PictureRef, type PinnedMessage, type SocialMessage, type SocialState } from "@nhur/domain";
import type { LocalSocialState } from "../local-state";
import { demoPeople } from "./people";

type Person = keyof typeof demoPeople;
interface Line {
  who: Person;
  /** Minutes since the previous line. */
  after?: number;
  text?: string;
  kind?: MessageKind;
  mask?: string;
  roll?: { request: DiceRequest; label: string; values: number[] };
  /** Position, in the same scene, of the line it answers. */
  reply?: number;
  love?: Partial<Record<string, Person[]>>;
  mentions?: Person[];
  pin?: Person;
  extra?: Partial<SocialMessage>;
}
/** `ago` is how many minutes ago the last line was said. */
interface Scene { id: string; ago: number; unread?: number; lines: Line[] }

const pictureId = (order: number) => `d0000000-0000-4000-8000-${String(order).padStart(12, "0")}`;
/** Pictures of the sample conversations. They travel with the app instead of being files of the device. */
export const demoPictures: Record<string, PictureRef> = {
  [pictureId(1)]: "asset:pixel",
  [pictureId(2)]: "asset:valley",
  [pictureId(3)]: "asset:planet",
  [pictureId(4)]: "asset:world",
  [pictureId(5)]: "asset:dragon",
};
const picture = (order: number, name: string) => encodeMedia({ kind: "image", id: pictureId(order), name, mime: "image/webp", size: 1 });

const d20 = (modifier: number): DiceRequest => ({ count: 1, sides: 20, modifier });
const scenes: Scene[] = [
  {
    id: "role-tavern", ago: 6, unread: 3,
    lines: [
      { who: "noa", text: "Escena abierta en la posada. Entrad con vuestra Máscara cuando queráis; si algo os incomoda, usad /ooc y lo cambiamos.", kind: "ooc", pin: "noa" },
      { who: "noa", after: 6, kind: "narration", text: "La lluvia lleva tres noches sin descanso. En **La Linterna Torcida** arde un único fuego, y cada vez que se abre la puerta las sombras tardan un poco más de la cuenta en volver a su sitio.", pin: "noa", love: { "🔥": ["kai", "iris", "luna"], "👏": ["artesana"] } },
      { who: "artesana", after: 4, mask: "mask-barnabe", text: "Pasad, pasad. El guiso está caliente y las preguntas, por esta noche, son gratis." },
      { who: "artesana", after: 1, mask: "mask-barnabe", text: "coloca tres cuencos sobre la barra, aunque solo hay dos personas a la vista", kind: "action", love: { "👀": ["kai", "noa"] } },
      { who: "kai", after: 5, mask: "mask-orrin", text: "Has puesto uno de más, viejo." },
      { who: "artesana", after: 2, mask: "mask-barnabe", text: "No. *Tú* has contado uno de menos.", reply: 4, love: { "❤️": ["noa", "luna", "iris"], "😮": ["kai"] } },
      { who: "iris", after: 7, mask: "mask-sabela", text: "levanta la vista del cuaderno. La última página que ha escrito todavía está húmeda, y ella no recuerda haber cogido la pluma", kind: "action" },
      { who: "iris", after: 1, mask: "mask-sabela", text: "Aquí pone que alguien llama a la puerta. Dos golpes, una pausa, un golpe." },
      { who: "noa", after: 3, kind: "narration", text: "Dos golpes.\n\nUna pausa.\n\nUn golpe.", love: { "😮": ["iris", "kai", "luna", "artesana"], "🔥": ["kai"] } },
      { who: "kai", after: 2, mask: "mask-orrin", roll: { request: d20(4), label: "Percepción junto a la puerta", values: [15] } },
      { who: "noa", after: 3, text: "Con 19 lo oyes bien, @Kai Umbral: al otro lado no respira nadie, pero el suelo cruje como si alguien cambiara el peso de pie. ||No es una persona: es la propia posada, que quiere que abráis.||", mentions: ["kai"], reply: 9 },
      { who: "luna", after: 6, mask: "mask-nyx", text: "Puedo cantarle a la cerradura. Bajito. A veces contestan." },
      { who: "luna", after: 1, mask: "mask-nyx", roll: { request: d20(6), label: "Canto a la cerradura", values: [20] }, love: { "🎉": ["noa", "kai", "iris", "artesana"], "🔥": ["kai", "iris"] } },
      { who: "luna", after: 1, text: "Veinte natural. No me lo creo, estoy gritando en el salón", kind: "ooc", love: { "😂": ["noa", "iris", "kai"] } },
      { who: "noa", after: 5, kind: "narration", text: "La cerradura no se abre: *responde*. Repite la melodía una octava más abajo, con una voz que Nyx conoció de niña y que no debería estar aquí. En la barra, el tercer cuenco ya está vacío." },
      { who: "kai", after: 4, mask: "mask-orrin", text: "Que nadie toque ese cuenco." },
      { who: "kai", after: 1, mask: "mask-orrin", roll: { request: { count: 2, sides: 6, modifier: 3 }, label: "Aguantar el fuego de las manos", values: [4, 2] } },
      { who: "iris", after: 3, mask: "mask-sabela", text: "Orrin… en la página siguiente estás tú. Y no llevas la puerta a tu espalda. La llevas *delante*.", reply: 15, love: { "😮": ["noa"] } },
    ],
  },
  {
    id: "role-lore", ago: 190,
    lines: [
      { who: "noa", kind: "narration", text: "Al norte de la posada hay una montaña que nadie recuerda haber visto antes. Esta mañana ha amanecido un poco más cerca.", love: { "🔥": ["kai", "iris"] } },
      { who: "kai", after: 6, mask: "mask-orrin", text: "Ayer desde esta ventana se veía el molino. ¿Alguien más se acuerda del molino?" },
      { who: "iris", after: 4, mask: "mask-sabela", text: "Lo tengo dibujado. *Pasa la página.* Lo tenía.", reply: 1, love: { "😮": ["noa", "kai"] } },
      { who: "noa", after: 8, mask: "mask-ilven", text: "La brújula ha dejado de girar. Señala hacia arriba. Quien quiera venir, que coja abrigo: queda sitio en la cuerda." },
    ],
  },
  {
    id: "pixel-plaza", ago: 3, unread: 2,
    lines: [
      { who: "retro", text: "Buenos días. Queda abierto el reto de la semana: **un paisaje, 64 × 64 y solo cuatro colores**. Se cierra el domingo.", pin: "retro", love: { "🔥": ["artesana", "luna", "vega"], "❤️": ["me"] } },
      { who: "artesana", after: 8, text: "Voy a por un faro de noche. Dos azules, un crema y el naranja de la ventana." },
      { who: "me", after: 4, text: "Me encanta la idea. Yo haré una estación de tren con niebla." },
      { who: "artesana", after: 1, text: "Entonces nos vemos en el andén 🚉", reply: 2, love: { "❤️": ["me"] } },
      { who: "vega", after: 12, text: "¡Hola! Acabo de llegar. ¿Se puede participar siendo principiante?" },
      { who: "retro", after: 2, text: "Se debe. Empieza por la guía de cuatro colores y pregunta lo que quieras, @Vega Astral.\nnhur:/entry?id=demo-dithering", mentions: ["vega"], reply: 4, love: { "❤️": ["vega", "artesana", "me"] } },
      { who: "vega", after: 1, text: "🥹💜" },
      { who: "me", after: 6, text: "Primer boceto terminado. La niebla son dos tramas de puntos superpuestas y nada más.", extra: { bubble: "bubble-orbit" } },
      { who: "luna", after: 3, extra: { bubble: "bubble-beach" }, text: "Eso explica por qué parece que se mueve. Qué maravilla.", reply: 7, love: { "🔥": ["me", "retro"] } },
      { who: "retro", after: 9, text: "Consejo rápido para tramas: si dudas entre dos patrones, quédate con el que se ve bien *al alejarte de la pantalla*." },
      { who: "artesana", after: 4, text: "[nhur:sticker]spark" },
      { who: "luna", after: 11, text: "He puesto música a tu estación, @PixelViajero. Son ocho segundos, pero tiene tren.", mentions: ["me"] },
      { who: "luna", text: "[nhur:audio-demo]", love: { "🎶": ["artesana", "retro"] } },
    ],
  },
  {
    id: "pixel-process", ago: 95,
    lines: [
      { who: "artesana", text: "Tres pruebas de luz para el mismo valle. ¿Con cuál os quedáis?" },
      { who: "artesana", text: picture(2, "Valle al amanecer") },
      { who: "artesana", text: picture(1, "Valle en píxeles") },
      { who: "artesana", text: picture(4, "Valle de noche"), love: { "😍": ["me", "retro", "luna"], "🔥": ["bruma"] } },
      { who: "bruma", after: 15, text: "Llevo dos semanas leyendo en silencio y hoy me he atrevido con mi primer árbol. Gracias a todos." },
      { who: "artesana", after: 2, text: "Ese árbol tiene más carácter que mi primer año entero.", reply: 4, love: { "❤️": ["bruma", "me", "retro", "luna"] } },
      { who: "me", after: 10, text: "¿Alguien usa paleta con un solo color cálido? Busco ejemplos." },
      { who: "retro", after: 6, text: "Mira cualquier escena de taberna: todo frío menos la lámpara. El ojo va solo." },
    ],
  },
  {
    id: "orbit-lab", ago: 34, unread: 1,
    lines: [
      { who: "teo", text: "He rescatado un sintetizador de 1983 de un contenedor. Le faltan dos teclas y toda la dignidad." },
      { who: "luna", after: 3, text: "O sea, suena **perfecto**." },
      { who: "teo", after: 1, text: "Suena a nevera enamorada.", extra: { bubble: "bubble-terminal" }, love: { "😂": ["luna", "me", "retro"] } },
      { who: "me", after: 9, text: "Necesito esa nevera para la escena final del corto. ¿Me grabas un minuto?" },
      { who: "teo", after: 4, text: "Hecho. Esta tarde lo dejo aquí, con zumbido y todo.", reply: 3 },
      { who: "retro", after: 22, text: "Propuesta: viernes de *cosas a medias*. Cada quien trae algo sin acabar y otra persona lo continúa.", pin: "luna", love: { "🔥": ["luna", "teo", "me"], "👏": ["artesana"] } },
      { who: "luna", after: 5, text: "Yo traigo un estribillo sin canción." },
    ],
  },
  {
    id: "orbit-music", ago: 60 * 7,
    lines: [
      { who: "luna", text: "Pregunta seria: ¿qué hacéis cuando un bucle os gusta demasiado para terminarlo?" },
      { who: "teo", after: 6, text: "Le quito algo cada día hasta que me duele. Ahí paro." },
      { who: "luna", after: 2, text: "Eso es lo más triste y útil que he leído hoy.", reply: 1, love: { "❤️": ["teo", "me"] } },
    ],
  },
  {
    id: "academy-library", ago: 48, unread: 2,
    lines: [
      { who: "bruma", kind: "narration", text: "En la biblioteca de Santa Bruma solo queda encendida la lámpara de la última mesa. El reloj marca las once y diez. Lleva marcándolas desde el lunes." },
      { who: "iris", after: 5, text: "Si el piano vuelve a sonar, esta vez subo a la torre." },
      { who: "me", after: 4, mask: "mask-mine-aster-academy", text: "cierra el libro sin hacer ruido y guarda la llave en la manga", kind: "action", love: { "👀": ["iris", "bruma"] } },
      { who: "me", after: 1, mask: "mask-mine-aster-academy", roll: { request: d20(2), label: "Sigilo entre las estanterías", values: [11] } },
      { who: "bruma", after: 6, text: "Con 13 llegas a la escalera. El último peldaño está mojado, y hoy no ha llovido." },
      { who: "iris", after: 3, text: "Te sigo a dos pasos. Y si pregunta jefatura, nunca hemos hablado." },
    ],
  },
  {
    id: "dm:example-artesana", ago: 12, unread: 1,
    lines: [
      { who: "me", text: "¡Claro que sí! Me apetece mucho hacer algo juntos." },
      { who: "artesana", after: 14, text: "Genial. Había pensado en una ciudad flotante: yo hago las casas y tú los cielos." },
      { who: "me", after: 3, text: "Trato hecho. ¿Paleta de atardecer o de tormenta?", love: { "❤️": ["artesana"] } },
      { who: "artesana", after: 30, text: "Tormenta. Siempre tormenta ⛈️" },
      { who: "artesana", after: 1, text: "¿Te viene bien vernos mañana a las siete y empezamos el boceto?" },
    ],
  },
  {
    id: "dm:example-noa", ago: 60 * 3,
    lines: [
      { who: "noa", text: "He leído la ficha de Áster. Lo del fragmento de estrella en el frasco es una puerta enorme para la campaña." },
      { who: "me", after: 9, text: "¿Demasiado? Puedo rebajarlo." },
      { who: "noa", after: 2, text: "Ni se te ocurra. ||La montaña que nadie recuerda cayó del mismo cielo.||", reply: 1, love: { "😮": ["me"] } },
      { who: "me", after: 1, text: "No voy a dormir esta noche." },
      { who: "noa", after: 5, text: "Te dejo el arranque para que lo leas con calma:\n\nLa caravana lleva nueve días subiendo y el mapa dice que debería haber llegado al octavo. Nadie lo menciona. El guía cuenta los pasos en voz baja, las mulas no quieren beber del arroyo y, cada amanecer, hay una tienda más en el campamento de las que se montaron la noche anterior.\n\nÁster lo nota la primera porque el frasco pesa distinto. No más: distinto. Como si lo que lleva dentro se hubiera girado para mirar hacia arriba.\n\nEsa noche la nieve cae sin ruido. Alguien pregunta quién ha encendido la hoguera de la cumbre y todos se vuelven a mirar, y todos la ven, y ninguno recuerda que la montaña tuviera cumbre. El guía cierra el cuaderno. *«Aquí se acaban mis pasos»*, dice, y se sienta a esperar como quien espera un carruaje.\n\n¿Qué haces?", love: { "🔥": ["me"] } },
    ],
  },
  {
    id: "dm:example-kai", ago: 60 * 26,
    lines: [
      { who: "kai", text: "Para la próxima escena quiero que Orrin discuta con Áster. ¿Te parece bien si se pone borde?" },
      { who: "me", after: 20, text: "Perfecto. Límite: nada de humillarla delante de todos." },
      { who: "kai", after: 3, text: "Anotado. Será una discusión con respeto y muchas chispas 🔥", love: { "👏": ["me"] } },
    ],
  },
  {
    id: "dm:example-retro", ago: 60 * 50,
    lines: [
      { who: "me", text: "Ya tengo la paleta: cuatro tonos de niebla." },
      { who: "retro", after: 12, text: "La he probado en mi pantalla vieja y aguanta. Eso es buena señal." },
      { who: "retro", text: "[nhur:sticker]coffee" },
    ],
  },
];
const minute = 60_000;

function perform(state: SocialState, scene: Scene, now: number) {
  const start = now - (scene.ago + scene.lines.reduce((total, line) => total + (line.after ?? 0), 0)) * minute;
  const masks = new Map(state.masks?.map((mask) => [mask.id, mask]));
  const spaceId = state.channels.find((channel) => channel.id === scene.id)?.spaceId;
  const nameOf = (who: Person) =>
    (spaceId && state.spaceProfiles?.find((profile) => profile.spaceId === spaceId && profile.userId === demoPeople[who].id)?.name) || demoPeople[who].name;
  const messages: SocialMessage[] = [], pins: PinnedMessage[] = [];
  let elapsed = 0;
  scene.lines.forEach((line, index) => {
    elapsed += (line.after ?? 0) * minute;
    const id = `demo-${scene.id}-${index + 1}`;
    const mask = line.mask ? masks.get(line.mask) : undefined;
    const values = [...(line.roll?.values ?? [])];
    const roll = line.roll && rollDice(line.roll.request, line.roll.label, () => (values.shift()! - 0.5) / line.roll!.request.sides);
    const quoted = line.reply === undefined ? undefined : messages[line.reply];
    messages.push({
      id,
      channelId: scene.id,
      authorId: demoPeople[line.who].id,
      authorName: nameOf(line.who),
      body: roll ? rollText(roll) : line.text!,
      // One second apart at least, so the order never depends on the identifier.
      createdAt: new Date(start + elapsed + index * 1000).toISOString(),
      ...(roll ? { kind: "roll" as const, roll } : line.kind ? { kind: line.kind } : {}),
      ...(mask ? { mask: { id: mask.id, name: mask.name, avatar: mask.avatar, color: mask.color } } : {}),
      ...(quoted ? { replyTo: { id: quoted.id, authorName: quoted.mask?.name ?? quoted.authorName, preview: quoted.body.replace(/[*|]/g, "").slice(0, 120) } } : {}),
      ...(line.mentions ? { mentions: line.mentions.map((who) => demoPeople[who].id) } : {}),
      ...(line.love ? { reactions: Object.fromEntries(Object.entries(line.love).map(([emoji, who]) => [emoji, who!.map((person) => demoPeople[person].id)])) } : {}),
      ...line.extra,
    });
    if (line.pin) pins.push({ channelId: scene.id, messageId: id, pinnedBy: demoPeople[line.pin].id, pinnedAt: messages[index].createdAt });
  });
  const read = messages.at(-1 - (scene.unread ?? 0))!.createdAt;
  return { messages, pins, read };
}

/** Demonstration data of this feature. Adds to the state and keeps what is already there. */
export const chatDemo = (state: SocialState): SocialState => {
  const now = Date.now();
  const played = scenes
    .filter((scene) => scene.id.startsWith("dm:") || state.channels.some((channel) => channel.id === scene.id))
    .map((scene) => ({ id: scene.id, ...perform(state, scene, now) }));
  const demo: LocalSocialState = {
    ...state,
    messages: [
      // The first samples described their stickers with words.
      ...state.messages.map((message) => (message.body.startsWith("[Sticker:") ? { ...message, body: "[nhur:sticker]orbit" } : message)),
      ...played.flatMap((scene) => scene.messages),
    ],
    pins: [...(state.pins ?? []), ...played.flatMap((scene) => scene.pins)],
    lastRead: { ...(state as LocalSocialState).lastRead, ...Object.fromEntries(played.map((scene) => [scene.id, scene.read])) },
  };
  return demo;
};
