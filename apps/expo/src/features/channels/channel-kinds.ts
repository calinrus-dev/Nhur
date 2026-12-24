import type { ChannelFeatures, ChannelKind, SocialChannel } from "@nhur/domain";
import type { GlowTheme } from "@nhur/ui";
import { icons, type IconName } from "@/ui/icons";

interface KindInfo {
  label: string;
  icon: IconName;
  explanation: string;
  advice: string;
  slowMode: number;
  features: ChannelFeatures;
}
export const kindInfo: Record<ChannelKind, KindInfo> = {
  text: {
    label: "Charla",
    icon: "hash",
    explanation: "Conversación libre del día a día.",
    advice: "Máscaras opcionales y todo lo demás activado.",
    slowMode: 0,
    features: { masks: "optional", dice: true, media: true, links: true, reactions: true },
  },
  roleplay: {
    label: "Rol",
    icon: "drama",
    explanation: "Escenas en personaje, con dados y narración.",
    advice: "Máscara obligatoria, dados activados y sin enlaces.",
    slowMode: 0,
    features: { masks: "required", dice: true, media: true, links: false, reactions: true },
  },
  announcements: {
    label: "Anuncios",
    icon: "megaphone",
    explanation: "Avisos del equipo. El resto lee y reacciona.",
    advice: "Sin Máscaras ni dados. Solo escriben el equipo y los roles que elijas.",
    slowMode: 0,
    features: { masks: "off", dice: false, media: true, links: true, reactions: true },
  },
  gallery: {
    label: "Galería",
    icon: "images",
    explanation: "Imágenes y creaciones en primer plano.",
    advice: "Archivos activados, sin enlaces y 30 segundos entre mensajes.",
    slowMode: 30,
    features: { masks: "off", dice: false, media: true, links: false, reactions: true },
  },
  voice: {
    label: "Voz",
    icon: "headphones",
    explanation: "Para hablar de viva voz y escribir al lado.",
    advice: "Máscaras opcionales y dados para jugar mientras habláis.",
    slowMode: 0,
    features: { masks: "optional", dice: true, media: true, links: true, reactions: true },
  },
  stage: {
    label: "Escenario",
    icon: "radio",
    explanation: "Unas pocas personas hablan y el resto escucha.",
    advice: "Sin Máscaras ni dados, con 15 segundos entre mensajes del chat.",
    slowMode: 15,
    features: { masks: "off", dice: false, media: false, links: true, reactions: true },
  },
};

export const channelIconChoices: IconName[] = [
  "hash", "chats", "drama", "mask", "dice", "swords", "map", "castle", "scroll", "book", "feather", "images", "brush",
  "music", "headphones", "megaphone", "gamepad", "leaf", "rocket", "sparkles", "flame", "heart", "star", "ghost", "paw",
  "potion", "coins", "crown", "bot", "trophy",
];
export const channelIcon = (channel: SocialChannel): IconName =>
  channel.icon && Object.hasOwn(icons, channel.icon) ? (channel.icon as IconName) : kindInfo[channel.kind ?? "text"].icon;

/** Colour marks the kinds that behave in another way. A plain room stays neutral, so what is new stands out. */
export const kindInk = (theme: GlowTheme, channel: SocialChannel) =>
  ({ text: theme.inkMuted, gallery: theme.inkMuted, roleplay: theme.accentAltInk, announcements: theme.warning, voice: theme.inkMuted, stage: theme.inkMuted })[channel.kind ?? "text"];
export const isRoom = (channel: SocialChannel) => channel.kind === "voice" || channel.kind === "stage";

export const isRestricted = (channel: SocialChannel) => channel.access === "invite";

export const slowModeLabel = (seconds: number) => (!seconds ? "Sin espera" : seconds < 60 ? `${seconds} s` : `${seconds / 60} min`);
