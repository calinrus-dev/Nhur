import type { ChannelKind, HomeSection, MaskSection, MaskTemplate } from "../social/features";
import type { Artwork } from "../social/model";
import type { PictureRef } from "../social/theme-spec";

export interface TemplateChannel { name: string; description: string; kind: ChannelKind; icon?: string }
export interface CommunityTemplate {
  id: "roleplay" | "fandom" | "art" | "games" | "music" | "study" | "other";
  name: string;
  hint: string;
  icon: string;
  exampleName: string;
  exampleTagline: string;
  exampleDescription: string;
  category: string;
  art: Artwork;
  cover: PictureRef;
  presetId: string;
  tags: string[];
  rules: string[];
  /** The first Channel of the first group takes the place of the General one that every Space is born with. */
  groups: { name: string; channels: TemplateChannel[] }[];
  home: HomeSection[];
  levels: string[];
  maskTemplates: MaskTemplate[];
}

export const spaceCategories = ["Rol", "Fandom", "Arte", "Juegos", "Música", "Estudio", "Escritura", "Tecnología", "Vida diaria", "Otros"] as const;
export const spaceLanguages = [
  { code: "es", name: "Español" }, { code: "ca", name: "Català" }, { code: "gl", name: "Galego" }, { code: "eu", name: "Euskara" },
  { code: "en", name: "English" }, { code: "pt", name: "Português" }, { code: "fr", name: "Français" }, { code: "it", name: "Italiano" },
  { code: "de", name: "Deutsch" }, { code: "ro", name: "Română" }, { code: "ja", name: "日本語" },
] as const;
export const languageName = (code?: string) => spaceLanguages.find((language) => language.code === code)?.name ?? code;

const text = (id: string, title: string, hint = ""): MaskSection => ({ id, kind: "text", title, text: hint });
const fields = (id: string, title: string, labels: string[]): MaskSection => ({
  id, kind: "fields", title, fields: labels.map((label) => ({ label, value: "" })),
});
const stats = (id: string, title: string, labels: string[], max = 10): MaskSection => ({
  id, kind: "stats", title, stats: labels.map((label) => ({ label, value: Math.round(max / 2), max })),
});
const tags = (id: string, title: string): MaskSection => ({ id, kind: "tags", title, tags: [] });

const characterSheets: MaskTemplate[] = [
  {
    id: "sheet-adventurer", name: "Aventurero", description: "Ficha completa con atributos, equipo e historia.",
    sections: [
      fields("identity", "Identidad", ["Edad", "Linaje", "Oficio", "Origen"]),
      stats("attributes", "Atributos", ["Fuerza", "Destreza", "Mente", "Voluntad", "Carisma"]),
      text("look", "Apariencia"), text("story", "Historia"), tags("gear", "Equipo"),
    ],
  },
  {
    id: "sheet-quick", name: "Ficha rápida", description: "Lo justo para entrar en escena.",
    sections: [fields("identity", "En dos líneas", ["Quién es", "Qué busca"]), tags("traits", "Rasgos")],
  },
];
const fanSheet: MaskTemplate = {
  id: "sheet-fan", name: "Personaje original", description: "Tu personaje dentro del universo.",
  sections: [fields("identity", "Datos", ["Alias", "Bando", "Relación con el canon"]), text("story", "Historia"), { id: "looks", kind: "gallery", title: "Galería", images: [] }],
};

export const communityTemplates: CommunityTemplate[] = [
  {
    id: "roleplay", name: "Rol", hint: "Escenas, fichas y mundos propios", icon: "drama",
    exampleName: "La Corte de las Brasas", exampleTagline: "Cada nombre es un juramento", category: "Rol", art: "role", cover: "asset:dragon", presetId: "tavern",
    exampleDescription: "Rol escrito en un mundo creado entre todos. Trae tu personaje y encuentra compañía.",
    tags: ["rol", "fantasía", "escritura"],
    rules: ["Acuerda los límites de cada escena con quienes participan.", "No controles personajes ajenos.", "Lo que ocurre en la historia se queda en la historia."],
    groups: [
      { name: "La posada", channels: [
        { name: "Bienvenida", description: "Preséntate y resuelve dudas.", kind: "text", icon: "home" },
        { name: "Fuera de personaje", description: "Charla sin Máscara.", kind: "text", icon: "chat" },
      ] },
      { name: "El mundo", channels: [
        { name: "Plaza mayor", description: "Escenas abiertas para cualquiera.", kind: "roleplay", icon: "castle" },
        { name: "Tierras salvajes", description: "Expediciones y peligros.", kind: "roleplay", icon: "map" },
      ] },
      { name: "Mesa", channels: [{ name: "Sesión en directo", description: "Partidas de viva voz.", kind: "voice", icon: "dice" }] },
    ],
    home: [
      { id: "welcome", kind: "announcement", title: "Se busca compañía", text: "Crea tu Máscara, léete las normas y pasa por la plaza. La primera escena empieza cuando tú quieras." },
      { id: "checkin", kind: "checkin" }, { id: "channels", kind: "channels" }, { id: "wiki", kind: "wiki", title: "El mundo" },
      { id: "latest", kind: "latest", title: "Crónicas recientes", layout: "list" }, { id: "members", kind: "members" },
    ],
    levels: ["Forastero", "Huésped", "Aprendiz", "Escudero", "Aventurero", "Mercenario", "Explorador", "Caballero", "Capitán", "Héroe"],
    maskTemplates: characterSheets,
  },
  {
    id: "fandom", name: "Fandom", hint: "Una serie, un libro, un universo", icon: "star",
    exampleName: "Archivo Estelar", exampleTagline: "Teorías hasta la madrugada", category: "Fandom", art: "world", cover: "asset:planet", presetId: "deep-space",
    exampleDescription: "Para quienes no pueden dejar de hablar de su historia favorita: teorías, creaciones y noticias.",
    tags: ["fandom", "teorías", "fanart"],
    rules: ["Avisa siempre de los destripes.", "Acredita las obras de otras personas.", "Se debate la historia, no a quien opina."],
    groups: [
      { name: "Encuentro", channels: [
        { name: "Charla general", description: "Todo empieza aquí.", kind: "text", icon: "chat" },
        { name: "Noticias", description: "Lo que se anuncia, ordenado.", kind: "announcements", icon: "megaphone" },
      ] },
      { name: "Creaciones", channels: [
        { name: "Teorías", description: "Con spoilers a partir de aquí.", kind: "text", icon: "sparkles" },
        { name: "Fanart", description: "Dibujos, montajes y cosplay.", kind: "gallery", icon: "image" },
      ] },
    ],
    home: [
      { id: "featured", kind: "featured", title: "Imprescindible", layout: "carousel" }, { id: "checkin", kind: "checkin" },
      { id: "latest", kind: "latest", layout: "list" }, { id: "wiki", kind: "wiki", title: "Enciclopedia" },
      { id: "channels", kind: "channels" }, { id: "members", kind: "members" },
    ],
    levels: ["Curioso", "Espectador", "Seguidor", "Fan", "Teórico", "Coleccionista", "Archivista", "Experto", "Canónico", "Leyenda"],
    maskTemplates: [fanSheet],
  },
  {
    id: "art", name: "Arte", hint: "Procesos, retos y opiniones", icon: "palette",
    exampleName: "Taller Abierto", exampleTagline: "Enseña también los bocetos", category: "Arte", art: "pixel", cover: "asset:valley", presetId: "paper-garden",
    exampleDescription: "Un taller para compartir procesos, pedir opinión y participar en retos semanales.",
    tags: ["ilustración", "procesos", "retos"],
    rules: ["Comparte obra propia o acredita a su autor.", "Opina con respeto y sobre la obra.", "Avisa del contenido sensible."],
    groups: [
      { name: "Taller", channels: [
        { name: "La mesa común", description: "Charla mientras se dibuja.", kind: "text", icon: "brush" },
        { name: "Bocetos", description: "A medias también vale.", kind: "gallery", icon: "edit" },
        { name: "Obra terminada", description: "Lo que ya respira solo.", kind: "gallery", icon: "gallery" },
      ] },
      { name: "Aprender", channels: [{ name: "Recursos", description: "Pinceles, paletas y guías.", kind: "text", icon: "book" }] },
    ],
    home: [
      { id: "featured", kind: "featured", title: "En la pared", layout: "carousel" }, { id: "latest", kind: "latest", title: "Recién colgado", layout: "grid" },
      { id: "checkin", kind: "checkin" }, { id: "channels", kind: "channels" }, { id: "members", kind: "members" },
    ],
    levels: ["Lienzo en blanco", "Garabato", "Boceto", "Línea", "Color base", "Sombra", "Luz", "Detalle", "Obra", "Maestría"],
    maskTemplates: [],
  },
  {
    id: "games", name: "Juegos", hint: "Partidas, equipos y estrategia", icon: "gamepad",
    exampleName: "Sala Recreativa", exampleTagline: "Una más y a dormir", category: "Juegos", art: "pixel", cover: "asset:pixel", presetId: "eight-bit",
    exampleDescription: "Organiza partidas, encuentra equipo y comparte tus mejores jugadas.",
    tags: ["videojuegos", "cooperativo", "partidas"],
    rules: ["Juega limpio y sin insultos.", "Avisa si no puedes ir a una partida.", "Nada de trampas ni venta de cuentas."],
    groups: [
      { name: "Vestíbulo", channels: [
        { name: "Vestíbulo", description: "Pasa, siéntate y habla.", kind: "text", icon: "gamepad" },
        { name: "Buscar equipo", description: "Di a qué, cuándo y con cuántos.", kind: "text", icon: "users" },
      ] },
      { name: "En partida", channels: [
        { name: "Sala 1", description: "Voz para jugar.", kind: "voice", icon: "headphones" },
        { name: "Sala 2", description: "Voz para jugar.", kind: "voice", icon: "headphones" },
      ] },
      { name: "Contenido", channels: [{ name: "Jugadas", description: "Capturas y vídeos.", kind: "gallery", icon: "trophy" }] },
    ],
    home: [
      { id: "welcome", kind: "announcement", title: "Próxima partida", text: "Propón día y juego en Buscar equipo. Quien organiza, elige mapa." },
      { id: "channels", kind: "channels" }, { id: "checkin", kind: "checkin", title: "Ficha diaria" },
      { id: "members", kind: "members", title: "En la sala" }, { id: "latest", kind: "latest", layout: "list" },
    ],
    levels: ["Tutorial", "Nivel fácil", "Nivel normal", "Combo", "Doble combo", "Nivel difícil", "Jefe de zona", "Récord", "Partida perfecta", "Final secreto"],
    maskTemplates: [],
  },
  {
    id: "music", name: "Música", hint: "Escuchar, tocar y producir", icon: "music",
    exampleName: "Frecuencia Violeta", exampleTagline: "Sube el volumen, baja la luz", category: "Música", art: "world", cover: "asset:world", presetId: "vaporwave",
    exampleDescription: "Descubre canciones, comparte lo que produces y organiza escuchas en grupo.",
    tags: ["música", "producción", "escuchas"],
    rules: ["Acredita cada tema.", "Una opinión útil dice qué cambiarías.", "Promociona lo tuyo solo en su Canal."],
    groups: [
      { name: "Escucha", channels: [
        { name: "Cabina", description: "Lo que suena ahora.", kind: "text", icon: "radio" },
        { name: "Descubrimientos", description: "Una canción al día.", kind: "text", icon: "headphones" },
        { name: "Sala de escucha", description: "Escuchas en grupo.", kind: "stage", icon: "volume" },
      ] },
      { name: "Estudio", channels: [{ name: "Maquetas", description: "Pide opinión sobre tus temas.", kind: "text", icon: "mic" }] },
    ],
    home: [
      { id: "featured", kind: "featured", title: "En portada", layout: "carousel" }, { id: "links", kind: "links", title: "Para escuchar", links: [] },
      { id: "channels", kind: "channels" }, { id: "checkin", kind: "checkin" }, { id: "latest", kind: "latest", layout: "list" }, { id: "members", kind: "members" },
    ],
    levels: ["Silencio", "Eco", "Ritmo", "Compás", "Acorde", "Melodía", "Armonía", "Solo", "Cabeza de cartel", "Disco de oro"],
    maskTemplates: [],
  },
  {
    id: "study", name: "Estudio", hint: "Apuntes, dudas y constancia", icon: "book",
    exampleName: "Biblioteca Nocturna", exampleTagline: "Veinticinco minutos más", category: "Estudio", art: "world", cover: "asset:world", presetId: "dark-academia",
    exampleDescription: "Un lugar tranquilo para estudiar en compañía, resolver dudas y mantener el hábito.",
    tags: ["estudio", "apuntes", "constancia"],
    rules: ["Explica el razonamiento, no solo la respuesta.", "Comparte apuntes propios.", "Respeta el silencio de las salas."],
    groups: [
      { name: "Vestíbulo", channels: [
        { name: "Mesa redonda", description: "Objetivos del día y charla.", kind: "text", icon: "calendar" },
        { name: "Dudas", description: "Pregunta sin miedo.", kind: "text", icon: "help" },
      ] },
      { name: "Salas", channels: [
        { name: "Sala de estudio", description: "Micrófonos apagados, cámaras opcionales.", kind: "voice", icon: "timer" },
        { name: "Apuntes", description: "Resúmenes y esquemas.", kind: "text", icon: "file" },
      ] },
    ],
    home: [
      { id: "checkin", kind: "checkin", title: "Hoy también cuenta" }, { id: "text", kind: "text", title: "Cómo funciona", text: "Entra, escribe tu objetivo en la mesa redonda y vuelve a contarnos cómo ha ido." },
      { id: "wiki", kind: "wiki", title: "Apuntes" }, { id: "channels", kind: "channels" }, { id: "latest", kind: "latest", layout: "list" }, { id: "members", kind: "members" },
    ],
    levels: ["Página uno", "Lector", "Oyente", "Estudiante", "Subrayador", "Ayudante", "Investigador", "Tutor", "Catedrático", "Biblioteca viviente"],
    maskTemplates: [],
  },
  {
    id: "other", name: "Otra cosa", hint: "Empieza casi en blanco", icon: "sparkles",
    exampleName: "Un sitio nuestro", exampleTagline: "Todavía por inventar", category: "Otros", art: "world", cover: "asset:planet", presetId: "aurora",
    exampleDescription: "Un lugar para hablar de lo que nos gusta, a nuestro ritmo.",
    tags: [],
    rules: ["Trata a las demás personas con respeto.", "No compartas información privada de nadie."],
    groups: [{ name: "General", channels: [
      { name: "General", description: "Aquí empieza la conversación.", kind: "text", icon: "chat" },
      { name: "Fotos", description: "Lo que ves tú.", kind: "gallery", icon: "camera" },
    ] }],
    home: [
      { id: "checkin", kind: "checkin" }, { id: "channels", kind: "channels" }, { id: "latest", kind: "latest", layout: "list" }, { id: "members", kind: "members" },
    ],
    levels: [],
    maskTemplates: [],
  },
];
export const communityTemplate = (id: string) => communityTemplates.find((template) => template.id === id) ?? communityTemplates[communityTemplates.length - 1];
