import type { ChannelGroup, ChannelKind, SocialChannel, SocialConversation, SocialState } from "@nhur/domain";
import type { LocalSocialState } from "@/data/social/local-state";
import { demoPeople as people } from "./people";

const group = (spaceId: string, id: string, name: string, position: number): ChannelGroup => ({ id, spaceId, name, position });
const groups: ChannelGroup[] = [
  group("pixel", "pixel-commons", "La plaza mayor", 0),
  group("pixel", "pixel-craft", "Taller", 1),
  group("pixel", "pixel-voice", "En directo", 2),
  group("role", "role-inn", "La posada", 0),
  group("role", "role-table", "Mesas de juego", 1),
  group("orbit", "orbit-workshop", "Proyectos", 0),
  group("orbit", "orbit-live", "En vivo", 1),
  group("academy", "academy-common", "Zonas comunes", 0),
  group("academy", "academy-scenes", "Escenas", 1),
  group("sector9", "sector-out", "Fuera de personaje", 0),
  group("sector9", "sector-districts", "Distritos", 1),
];

/** Kind, place and settings of the Channels that already exist. */
const changes: Record<string, Partial<SocialChannel>> = {
  "pixel-plaza": { groupId: "pixel-commons", position: 1, topic: "Reto de la semana: un paisaje con cuatro colores." },
  "pixel-process": { groupId: "pixel-craft", position: 0, kind: "gallery", topic: "Enseña el antes, el durante y el después.", slowMode: 30 },
  "pixel-guides": { groupId: "pixel-craft", position: 1, icon: "book", rules: "Una guía por mensaje y con sus fuentes." },
  "role-tavern": { groupId: "role-inn", position: 1, icon: "flame", topic: "Charla junto al mostrador." },
  "role-lore": {
    groupId: "role-table", position: 0, kind: "roleplay", topic: "La montaña que nadie recuerda.",
    rules: "Respeta el turno. Lo que ocurre fuera de la escena va marcado como fuera de personaje.",
    features: { masks: "required", dice: true, media: true, links: false, reactions: true },
  },
  "orbit-lab": { groupId: "orbit-workshop", position: 0, icon: "potion" },
  "orbit-music": { groupId: "orbit-workshop", position: 1, icon: "music" },
  "academy-hall": { groupId: "academy-common", position: 1 },
  "academy-library": { groupId: "academy-scenes", position: 0, slowMode: 15 },
  "academy-tower": {
    groupId: "academy-scenes", position: 1, access: "invite",
    roleAccess: [{ roleId: "academy-staff", read: true, write: true }, { roleId: "academy-prefect", read: true, write: false }],
  },
  "sector-feed": { groupId: "sector-out", position: 1 },
  "sector-market": { groupId: "sector-districts", position: 0 },
  "sector-roofs": { groupId: "sector-districts", position: 1 },
};

const channel = (spaceId: string, id: string, name: string, kind: ChannelKind, groupId: string | null, position: number, topic: string, extra: Partial<SocialChannel> = {}): SocialChannel => ({
  id, spaceId, name, kind, groupId, position, topic, description: topic, ...extra,
});
const added: SocialChannel[] = [
  channel("pixel", "pixel-news", "Novedades", "announcements", "pixel-commons", 0, "Retos, eventos y cambios del Entorno."),
  channel("pixel", "pixel-mentors", "Sala de mentoría", "text", "pixel-craft", 2, "Organización de revisiones y retos.", {
    access: "invite",
    roleAccess: [{ roleId: "pixel-mentor", read: true, write: true }],
  }),
  channel("pixel", "pixel-studio", "Pintando en directo", "voice", "pixel-voice", 0, "Trae tu lienzo y conversa mientras dibujas."),
  channel("role", "role-news", "Tablón", "announcements", "role-inn", 0, "Fechas de campaña y avisos de Narración.", {
    roleAccess: [{ roleId: "role-master", read: true, write: true }],
  }),
  channel("role", "role-fire", "Junto al fuego", "voice", "role-table", 1, "Partidas habladas los viernes."),
  channel("role", "role-master-room", "Trastienda", "text", "role-table", 2, "Secretos de la campaña. Solo Narración.", {
    access: "invite",
    roleAccess: [{ roleId: "role-master", read: true, write: true }],
  }),
  channel("orbit", "orbit-news", "Señales", "announcements", null, 0, "Lo que pasa esta semana."),
  channel("orbit", "orbit-stage", "Escenario abierto", "stage", "orbit-live", 0, "Enseña lo que llevas entre manos en cinco minutos."),
  channel("orbit", "orbit-booth", "Cabina de sonido", "voice", "orbit-live", 1, "Mezclas y pruebas con buenos auriculares.", {
    access: "invite",
    roleAccess: [{ roleId: "orbit-sound", read: true, write: true }],
  }),
  channel("academy", "academy-board", "Circulares", "announcements", "academy-common", 0, "Horarios, toques de queda y avisos."),
  channel("sector9", "sector-news", "Contratos", "announcements", "sector-out", 0, "Trabajos abiertos y avisos de los intermediarios.", {
    roleAccess: [{ roleId: "sector-fixer", read: true, write: true }],
  }),
  channel("sector9", "sector-frequency", "Frecuencia 7", "voice", "sector-districts", 2, "Radio pirata para coordinar golpes."),
];

const room = (spaceId: string, channelId: string, name: string, participants: string[]): SocialConversation => ({
  id: `demo-room-${channelId}`, name, description: "Sala de demostración", kind: "voice", access: "public",
  ownerId: participants[0], spaceId, channelId, participantIds: participants,
});
const rooms: SocialConversation[] = [
  room("pixel", "pixel-studio", "Pintando en directo", [people.artesana.id, people.retro.id, people.luna.id]),
  room("role", "role-fire", "Junto al fuego", [people.noa.id, people.kai.id]),
  room("orbit", "orbit-stage", "Escenario abierto", [people.luna.id, people.teo.id]),
  room("sector9", "sector-frequency", "Frecuencia 7", [people.teo.id]),
];

/** Groups, varied Channels, voice rooms, unread marks and some moderation to review. */
export const channelsDemo = (state: SocialState): SocialState => {
  const spaces = new Set(state.spaces.map((space) => space.id));
  const here = <T extends { spaceId: string | null }>(items: T[]) => items.filter((item) => spaces.has(item.spaceId!));
  const channels = [...state.channels.map((item) => ({ ...item, ...changes[item.id] })), ...here(added)];
  const demo: LocalSocialState = {
    ...state,
    channels,
    channelGroups: [...(state.channelGroups ?? []), ...here(groups)],
    conversations: [...(state.conversations ?? []), ...here(rooms)],
    lastRead: {
      "*": "2026-09-21T10:00:00Z",
      "orbit-lab": "2026-09-21T07:00:00Z",
      ...(state as LocalSocialState).lastRead,
    },
    moderationActions: [
      ...(state.moderationActions ?? []),
      {
        id: "demo-mute-teo", spaceId: "pixel", targetId: people.teo.id, actorId: state.ownerId, kind: "mute",
        reason: "Publicidad repetida en La plaza.", createdAt: "2026-12-22T18:00:00Z", expiresAt: "2027-01-22T18:00:00Z",
      },
      {
        id: "demo-kick-visitor", spaceId: "pixel", targetId: people.iris.id, actorId: people.retro.id, kind: "kick",
        reason: "Cuenta creada solo para insultar.", createdAt: "2026-12-10T12:00:00Z", expiresAt: null,
      },
    ],
    reports: [
      ...state.reports,
      { id: "demo-report-guide", entryId: "example-pixel-guide", reason: "Creo que una paleta no acredita a su autor.", createdAt: "2026-12-22T09:30:00Z" },
    ],
  };
  return demo;
};
