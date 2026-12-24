import type { IconName } from "@/ui";
import type { BlockKind } from "./document";

export const kindInfo: Record<BlockKind, { label: string; hint: string; icon: IconName; words?: string; /** What to type to get it. */ keys?: string }> = {
  text: { label: "Texto", hint: "Un párrafo", icon: "type", words: "parrafo" },
  section: { label: "Sección", hint: "Título grande, sale en el índice", icon: "heading", words: "titulo encabezado h1", keys: "#" },
  subsection: { label: "Subsección", hint: "Título dentro de una sección", icon: "heading", words: "subtitulo encabezado h2", keys: "##" },
  list: { label: "Lista", hint: "Puntos sueltos", icon: "list", words: "puntos viñetas", keys: "-" },
  ordered: { label: "Lista numerada", hint: "Pasos en orden", icon: "listOrdered", words: "numeros pasos", keys: "1." },
  checklist: { label: "Tareas", hint: "Con casillas para marcar", icon: "listChecks", words: "casillas pendientes", keys: "[]" },
  quote: { label: "Cita", hint: "Una frase con su autoría", icon: "quote", words: "frase autor", keys: ">" },
  callout: { label: "Aviso", hint: "Destaca con su icono y su color", icon: "info", words: "nota destacado consejo recuadro", keys: "!" },
  code: { label: "Código", hint: "Con letra de ancho fijo", icon: "code", keys: "```" },
  separator: { label: "Separador", hint: "Una pausa entre partes", icon: "separator", words: "linea division", keys: "---" },
  image: { label: "Imagen", hint: "Con pie y encuadre", icon: "image", words: "foto" },
  gallery: { label: "Galería", hint: "Mosaico, carrusel o comparación", icon: "images", words: "fotos imagenes carrusel mosaico comparar antes despues" },
  video: { label: "Vídeo", hint: "De YouTube o Vimeo", icon: "video", words: "youtube vimeo" },
  audio: { label: "Audio", hint: "Una canción, un tema o tu voz", icon: "music", words: "musica cancion sonido voz podcast" },
  file: { label: "Archivo", hint: "Para abrir o descargar", icon: "attach", words: "documento descarga pdf adjunto" },
  link: { label: "Enlace", hint: "Una tarjeta que lleva a otra web", icon: "link", words: "web url tarjeta marcador" },
  page: { label: "Entrada o wiki", hint: "Una tarjeta que lleva a otra página", icon: "book", words: "pagina relacionada articulo" },
  mask: { label: "Ficha de Máscara", hint: "Un personaje con sus datos", icon: "mask", words: "personaje rol oc" },
  toggle: { label: "Desplegable", hint: "Guarda lo que hay debajo", icon: "chevronRight", words: "plegar acordeon toggle", keys: "+" },
  spoiler: { label: "Texto oculto", hint: "Avisa antes de abrirse", icon: "eyeOff", words: "spoiler secreto" },
  tabs: { label: "Pestañas", hint: "Varias caras en el mismo sitio", icon: "folder", words: "solapas" },
  columns: { label: "Columnas", hint: "Lado a lado si caben", icon: "columns", words: "dos tres cuatro" },
  table: { label: "Tabla", hint: "Con tipos, orden, filtro y totales", icon: "table", words: "base datos hoja" },
  toc: { label: "Índice", hint: "Se hace solo con tus títulos", icon: "scrollText", words: "contenido sumario" },
  group: { label: "Grupo", hint: "Bloques dentro de un recuadro", icon: "layers" },
  poll: { label: "Encuesta", hint: "Pregunta y cuenta los votos", icon: "poll", words: "votar" },
  quiz: { label: "Pregunta con respuesta", hint: "Con una respuesta correcta", icon: "quiz", words: "cuestionario test" },
  dice: { label: "Tirada de dados", hint: "Quien lee puede tirarlos", icon: "dice", words: "rol azar d20" },
  progress: { label: "Progreso", hint: "Una barra hacia una meta", icon: "trending", words: "barra porcentaje meta" },
  countdown: { label: "Cuenta atrás", hint: "Hasta una fecha y una hora", icon: "timer", words: "fecha evento tiempo reloj" },
  locked: { label: "Contenido LX", hint: "Se desbloquea con LX", icon: "lock", words: "pago" },
  donation: { label: "Apoyo", hint: "Recibe LX para un proyecto", icon: "heart", words: "donar" },
};
export const kindGroups: { label: string; kinds: BlockKind[] }[] = [
  { label: "Escribir", kinds: ["text", "section", "subsection", "list", "ordered", "checklist", "quote", "callout", "code", "separator"] },
  { label: "Mostrar", kinds: ["image", "gallery", "video", "audio", "file", "link", "page", "mask"] },
  { label: "Ordenar", kinds: ["toggle", "spoiler", "tabs", "columns", "table", "toc"] },
  { label: "Participar", kinds: ["poll", "quiz", "dice", "progress", "countdown", "donation", "locked"] },
];
/** What only makes sense on the page itself: it counts votes or payments, or lists its sections. */
export const pageOnly: BlockKind[] = ["poll", "quiz", "donation", "locked", "toc"];
/** For searching: without accents or capitals. */
export const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Best first: the name starts like that, one of its words does, or something it is also called. */
export function searchKinds(query: string, allowed: (kind: BlockKind) => boolean): BlockKind[] {
  const wanted = plain(query.trim());
  const rank = (kind: BlockKind) => {
    const { label, words = "" } = kindInfo[kind], name = plain(label);
    if (name.startsWith(wanted)) return 0;
    if (name.split(" ").some((word) => word.startsWith(wanted))) return 1;
    return plain(words).split(" ").some((word) => word.startsWith(wanted)) ? 2 : 3;
  };
  return kindGroups
    .flatMap((group) => group.kinds)
    .filter((kind) => allowed(kind))
    .map((kind) => ({ kind, rank: rank(kind) }))
    .filter((item) => item.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.kind);
}
/** Written blocks turn into each other without losing their words. */
export const convertible: BlockKind[] = ["text", "section", "subsection", "list", "ordered", "checklist", "toggle", "quote", "callout", "code", "spoiler"];
