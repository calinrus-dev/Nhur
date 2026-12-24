export const shell = {
  presence: { online: "Conectado", away: "Ausente", invisible: "Invisible" },
  status: {
    title: "Tu estado",
    subtitle: "Lo ve quien entra en tu perfil",
    presence: "Presencia",
    emoji: "Emoji",
    doing: "Qué estás haciendo",
    placeholder: "¿En qué andas?",
    save: "Guardar",
    clear: "Quitar mi estado",
    ideas: [["🌙", "Dibujando"], ["✍️", "Escribiendo"], ["🎲", "En partida"], ["🎧", "Con música"], ["📚", "Estudiando"], ["☕", "Ahora vuelvo"], ["💬", "Con ganas de hablar"], ["😴", "Descansando"]] as [string, string][],
  },
  map: {
    global: ["Inicio lo junta todo", "Lo que te espera y lo que publica la gente. Tus Entornos van al lado."],
    spaces: ["Cada Entorno es una casa", "Con sus Canales para hablar, su wiki y su gente."],
    chats: ["Los Chats son tuyos", "Mensajes privados, solo con quien tú eliges."],
  },
};
