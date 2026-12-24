import { emptySocialState, type SocialState } from "@nhur/domain";
import { channelsDemo } from "./demo/channels";
import { chatDemo } from "./demo/chat";
import { contentDemo } from "./demo/content";
import { governanceDemo } from "./demo/governance";
import { identityDemo } from "./demo/identity";
import { packsDemo } from "./demo/packs";
import { safetyDemo } from "./demo/safety";
import { spacesDemo } from "./demo/spaces";

/** Explicit local demonstration dataset. Never used for authenticated accounts. */
export function demoState(): SocialState {
  const state = emptySocialState("demo-v1");
  state.spaces = [
    {
      id: "pixel",
      name: "Pixel Artists",
      category: "Arte",
      description: "Pixel art: procesos, paletas y recursos.",
      art: "pixel",
      accent: "cyan",
      visibility: "public",
      rules: [
        "Comparte creaciones propias o acredita a su autor.",
        "Da opiniones con respeto y contexto.",
        "No compartas información privada de otras personas.",
      ],
      ownerId: "demo-v1",
      moderators: ["example-retro"],
    },
    {
      id: "role",
      name: "Rol & Aventuras",
      category: "Fantasía",
      description: "Personajes, campañas de rol y escritura compartida.",
      art: "role",
      accent: "amber",
      visibility: "public",
      rules: [
        "Acuerda los límites de la historia con sus participantes.",
        "Usa una Máscara para tu personaje y respeta las de los demás.",
        "Los permisos y las reglas se aplican a la cuenta.",
      ],
      ownerId: "example-noa",
      moderators: ["example-artesana"],
    },
    {
      id: "orbit",
      name: "Órbita creativa",
      category: "Creación",
      description: "Producción musical, bocetos y proyectos creativos.",
      art: "world",
      accent: "violet",
      visibility: "public",
      rules: [
        "Cuida a las personas y sus procesos.",
        "Acredita las referencias.",
        "Comparte sin spam.",
      ],
      ownerId: "example-luna",
      moderators: ["demo-v1"],
    },
  ];
  state.channels = [
    {
      id: "pixel-plaza",
      spaceId: "pixel",
      name: "La plaza",
      description: "Conversación, ideas y descubrimientos.",
    },
    {
      id: "pixel-process",
      spaceId: "pixel",
      name: "Bocetos y procesos",
      description: "Del primer píxel al último detalle.",
      accent: "violet",
    },
    {
      id: "pixel-guides",
      spaceId: "pixel",
      name: "Guías y recursos",
      description: "Lo que aprendimos, para quien venga después.",
    },
    {
      id: "role-tavern",
      spaceId: "role",
      name: "La posada",
      description: "Encuentra a tu próxima compañía de aventuras.",
    },
    {
      id: "role-lore",
      spaceId: "role",
      name: "Historias abiertas",
      description: "Personajes y mundos escritos entre todos.",
      accent: "rose",
    },
    {
      id: "orbit-lab",
      spaceId: "orbit",
      name: "Laboratorio",
      description: "Ensayos, errores y pequeños grandes avances.",
    },
    {
      id: "orbit-music",
      spaceId: "orbit",
      name: "Sonidos y melodías",
      description: "Comparte lo que suena en tu cabeza.",
      accent: "rose",
    },
  ];
  state.memberships = ["pixel", "orbit"];
  state.entries = [
    {
      id: "example-valley",
      spaceId: "pixel",
      channelId: "pixel-process",
      authorId: "example-artesana",
      authorName: "ArtesanaPixel",
      title: "Un pequeño refugio entre las estrellas.",
      body: "Probando una paleta de azules para este nuevo escenario. La luz de las ventanas lo cambia todo.\n\n¿Qué rincón de este universo te gustaría explorar?\n\n#Pixelart #Proceso #Arte",
      art: "pixel",
      createdAt: "2026-09-19T18:00:00Z",
    },
    {
      id: "example-dragon",
      spaceId: "role",
      channelId: "role-lore",
      authorId: "example-noa",
      authorName: "Noa · Cartógrafa",
      title: "El mundo que todavía no tiene mapa.",
      body: 'Al norte de la posada hay una montaña que nadie recuerda haber visto antes. Esta es la primera página de nuestra siguiente aventura.\n\n> "No temas perderte en tierras desconocidas; allí es donde nacen las verdaderas leyendas." — Noa · Cartógrafa\n\n---\n\n- [ ] Explorar el Paso de las Nieblas\n- [ ] Recoger muestras de obsidiana estelar\n- [x] Trazar el primer mapa de ruta\n\n---\n\n[poll: ¿Qué camino tomamos primero?]\n- El sendero de los riscos helados\n- Las cavernas subterráneas de magma\n- El bosque petrificado del este\n[/poll]\n\n#Rol #Historias #Aventura',
      art: "role",
      createdAt: "2026-09-18T16:00:00Z",
    },
    {
      id: "example-orbit",
      spaceId: "orbit",
      channelId: "orbit-lab",
      authorId: "example-retro",
      authorName: "RetroPix",
      title: "Las ideas también necesitan un lugar.",
      body: "Un cuaderno abierto, una melodía a medias y alguien que quiera construir contigo. Comparte el proceso: no hace falta tenerlo todo resuelto.\n\n#Creación #Inspiración",
      art: "world",
      createdAt: "2026-09-17T16:00:00Z",
    },
    {
      id: "example-pixel-guide",
      spaceId: "pixel",
      channelId: "pixel-guides",
      authorId: "example-retro",
      authorName: "RetroPix",
      title: "Paletas para principiantes: empieza con 4 colores.",
      body: "La limitación más hermosa del pixel art es que cuatro colores bien elegidos pueden contar una historia entera.\n\nEsta guía repasa las paletas más usadas y cómo construir la tuya desde cero.\n\n---\n\n1. Elige tu color base\n2. Define un tono de sombra y uno de luz\n3. Reserva el cuarto para el acento\n\n#Guía #PixelArt #Paletas",
      art: null,
      createdAt: "2026-09-20T10:00:00Z",
    },
    {
      id: "example-orbit2",
      spaceId: "orbit",
      channelId: "orbit-music",
      authorId: "example-luna",
      authorName: "LunaEco",
      title: "Loop de 4 segundos que se siente infinito.",
      body: "Empezó como un error de grabación. Ahora es lo mejor que he hecho este mes.\n\nA veces el accidente es el punto de partida.\n\n#Música #Proceso #Creación",
      art: null,
      createdAt: "2026-09-21T08:30:00Z",
    },
  ];
  state.messages = [
    {
      id: "example-message-1",
      channelId: "pixel-plaza",
      authorId: "example-artesana",
      authorName: "ArtesanaPixel",
      body: "¡Bienvenido a la plaza! Este es un chat de ejemplo. Puedes probar el envío y tus mensajes quedarán en este dispositivo.",
      createdAt: "2026-09-19T17:00:00Z",
    },
    {
      id: "example-message-2",
      channelId: "pixel-plaza",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "Hoy el reto es crear un pequeño mundo usando solo cuatro colores. ¿Te apuntas?",
      createdAt: "2026-09-19T17:05:00Z",
    },
    {
      id: "example-message-3",
      channelId: "pixel-plaza",
      authorId: "example-luna",
      authorName: "LunaEco",
      body: "🔥 Me apunto al reto. Ya tengo la paleta preparada.",
      createdAt: "2026-09-19T17:12:00Z",
    },
    {
      id: "example-message-4",
      channelId: "pixel-plaza",
      authorId: "example-artesana",
      authorName: "ArtesanaPixel",
      body: "¡Perfecto! Subid los resultados a #bocetos-y-procesos cuando terminéis ✨",
      createdAt: "2026-09-19T17:18:00Z",
    },
    {
      id: "example-message-4b",
      channelId: "pixel-plaza",
      authorId: "example-noa",
      authorName: "Noa · Cartógrafa",
      body: "Yo estoy probando una perspectiva isométrica para las murallas de la ciudad.",
      createdAt: "2026-09-19T17:25:00Z",
    },
    {
      id: "example-message-4c",
      channelId: "pixel-plaza",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "La perspectiva isométrica 2:1 es la clásica para pixel art limpio.",
      createdAt: "2026-09-19T17:30:00Z",
    },
    {
      id: "example-message-4d",
      channelId: "pixel-plaza",
      authorId: "example-artesana",
      authorName: "ArtesanaPixel",
      body: "[Sticker: 💎 Prisma — Brilla con todo]",
      createdAt: "2026-09-19T17:35:00Z",
    },
    {
      id: "example-message-4e",
      channelId: "pixel-plaza",
      authorId: "example-luna",
      authorName: "LunaEco",
      body: "¿Alguien ha probado exportar la paleta a formato aseprite directamente?",
      createdAt: "2026-09-19T17:42:00Z",
    },
    {
      id: "example-message-4f",
      channelId: "pixel-plaza",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "Sí, en el canal de guías dejamos un script para exportar en .gpl y .ase.",
      createdAt: "2026-09-19T17:48:00Z",
    },
    {
      id: "example-message-4g",
      channelId: "pixel-plaza",
      authorId: "example-artesana",
      authorName: "ArtesanaPixel",
      body: "¡Genial aporte! Esto ahorra muchísimo tiempo de configuración inicial.",
      createdAt: "2026-09-19T17:55:00Z",
    },
    {
      id: "example-message-4h",
      channelId: "pixel-plaza",
      authorId: "example-noa",
      authorName: "Noa · Cartógrafa",
      body: "¿Qué tamaño de lienzo recomendáis para empezar?",
      createdAt: "2026-09-19T18:02:00Z",
    },
    {
      id: "example-message-4i",
      channelId: "pixel-plaza",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "32x32 para sprites e iconos, 64x64 para escenarios sencillos. Menos es más.",
      createdAt: "2026-09-19T18:10:00Z",
    },
    {
      id: "example-message-5",
      channelId: "pixel-process",
      authorId: "example-noa",
      authorName: "Noa · Cartógrafa",
      body: "Acabo de terminar los árboles del nivel 2. El dithering era el paso que le faltaba.",
      createdAt: "2026-09-20T09:30:00Z",
    },
    {
      id: "example-message-6",
      channelId: "pixel-process",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "¿Qué paleta usaste? El contraste se ve increíble.",
      createdAt: "2026-09-20T09:35:00Z",
    },
    {
      id: "example-message-7",
      channelId: "pixel-guides",
      authorId: "example-artesana",
      authorName: "ArtesanaPixel",
      body: "La guía de RetroPix está fijada en el canal. ¡Empezad por ahí!",
      createdAt: "2026-09-20T11:00:00Z",
    },
    {
      id: "example-message-8",
      channelId: "orbit-lab",
      authorId: "example-luna",
      authorName: "LunaEco",
      body: "Hoy probé algo nuevo: componer sin saber el resultado final. Recomendado.",
      createdAt: "2026-09-21T08:00:00Z",
    },
    {
      id: "example-message-9",
      channelId: "orbit-lab",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "🔥 Eso es exactamente lo que hace grande a este espacio.",
      createdAt: "2026-09-21T08:10:00Z",
    },
    {
      id: "example-message-10",
      channelId: "role-tavern",
      authorId: "example-noa",
      authorName: "Noa · Cartógrafa",
      body: "La nueva campaña empieza el viernes. ¿Alguien quiere crear personaje esta semana?",
      createdAt: "2026-09-20T20:00:00Z",
    },
    {
      id: "example-dm-1",
      channelId: "dm:example-artesana",
      authorId: "example-artesana",
      authorName: "ArtesanaPixel",
      body: "¡Hola! Vi que te gustó el escenario de estrellas. ¿Te gustaría colaborar en el siguiente?",
      createdAt: "2026-09-21T09:00:00Z",
    },
    {
      id: "example-dm-2",
      channelId: "dm:example-retro",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "[Sticker: 👾 Glitch Pixel — Modo 8-bit]",
      createdAt: "2026-09-21T09:15:00Z",
    },
    {
      id: "example-dm-3",
      channelId: "dm:example-retro",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "Avisa cuando tengas tu paleta lista y la probamos juntos.",
      createdAt: "2026-09-21T09:16:00Z",
    },
  ];
  state.messages.push(
    {
      id: "example-voice-note",
      channelId: "pixel-plaza",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "[nhur:audio-demo]",
      createdAt: "2026-09-21T10:05:00Z",
    },
    {
      id: "example-new-sticker",
      channelId: "pixel-plaza",
      authorId: "demo-v1",
      authorName: "PixelViajero en la Plaza",
      body: "[nhur:sticker]ghost",
      createdAt: "2026-09-21T10:06:00Z",
    },
  );
  state.profile.name = "Viajero";
  state.profile.bio =
    "Explorando universos uno a uno. Aquí empiezan las buenas ideas.";
  state.profile.interests = "Pixel art, Rol, Música, Creación";
  state.profile.identities = {
    pixel: "PixelViajero",
    "pixel-plaza": "PixelViajero en la Plaza",
    orbit: "LunaEco_Fan",
    glowFrame: "aura_violet",
  };
  state.bookmarks = ["example-dragon"];
  state.likes = ["example-valley", "example-orbit"];
  state.conversations = [
    {
      id: "demo-call-pixel",
      name: "Taller de Pixel",
      description: "Sala de voz y vídeo de demostración",
      kind: "voice",
      access: "public",
      ownerId: state.ownerId,
      spaceId: "pixel",
      channelId: "pixel-plaza",
      participantIds: [state.ownerId],
    },
  ];
  state.messages.push(
    {
      id: "example-reveal-text",
      channelId: "pixel-plaza",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "Este mensaje de ejemplo admite dos aperturas por persona.",
      maxViews: 2,
      createdAt: "2026-09-21T10:07:00Z",
    },
    {
      id: "example-reveal-audio",
      channelId: "pixel-plaza",
      authorId: "example-retro",
      authorName: "RetroPix",
      body: "[nhur:audio-demo]",
      maxViews: 1,
      createdAt: "2026-09-21T10:08:00Z",
    },
  );
  state.entries = state.entries.map((entry) => ({
    ...entry,
    category: entry.id.includes("guide")
      ? "Guías"
      : entry.spaceId === "pixel"
        ? "Arte"
        : "General",
  }));
  // Later features read what earlier ones added.
  return [spacesDemo, channelsDemo, identityDemo, contentDemo, chatDemo, safetyDemo, governanceDemo, packsDemo].reduce(
    (current, extend) => extend(current),
    state,
  );
}
