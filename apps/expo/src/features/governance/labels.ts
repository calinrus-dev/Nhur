import type { AppealOutcome, FilterAction, FilterKind, MeasureCase, MeasureKind, ReportCategory } from "@nhur/domain";
import type { IconName } from "@/ui";

export const DAY = 86_400_000;
export const measureInfo: Record<MeasureKind, { name: string; icon: IconName; effect: string; title: string; confirm: string }> = {
  remove: { name: "Solo retirar", icon: "eyeOff", effect: "Quita lo que publicó. No le limita nada más.", title: "Hemos retirado algo tuyo", confirm: "Retirar" },
  warn: { name: "Aviso", icon: "megaphone", effect: "Lee tu motivo. No pierde nada.", title: "Tienes un aviso", confirm: "Avisar" },
  mute: { name: "Silencio", icon: "volumeOff", effect: "Puede leer, pero no escribir ni publicar.", title: "Estás en silencio", confirm: "Silenciar" },
  kick: { name: "Salida", icon: "leave", effect: "Sale del Entorno y pierde sus roles. Puede volver a entrar.", title: "Has salido del Entorno", confirm: "Sacar" },
  ban: { name: "Veto", icon: "ban", effect: "Sale del Entorno y no puede volver mientras dure.", title: "No puedes entrar en el Entorno", confirm: "Vetar" },
};
export const outcomeInfo: Record<AppealOutcome, { name: string; told: string }> = {
  upheld: { name: "Se mantiene", told: "La medida se mantiene" },
  reduced: { name: "Se rebaja", told: "La medida se ha rebajado" },
  lifted: { name: "Se retira", told: "La medida se ha retirado" },
};
export const categoryNames: Record<ReportCategory, string> = {
  minor_risk: "Riesgo para un menor", self_harm: "Autolesión", threat: "Amenaza", illegal: "Ilegal", harassment: "Acoso", hate: "Odio",
  sexual: "Sexual", impersonation: "Suplantación", spam: "Spam", rules: "Normas", other: "Otra cosa",
};
export const filterInfo: Record<FilterKind, { name: string; icon: IconName; explanation: string; found: (found: string) => string }> = {
  words: { name: "Palabras", icon: "type", explanation: "Mensajes con palabras de tu lista, aunque cambien los acentos o las separen.", found: (found) => `Contiene «${found}»` },
  links: { name: "Enlaces", icon: "link", explanation: "Enlaces a páginas que no estén en tu lista.", found: (found) => `Enlaza a ${found}` },
  mentions: { name: "Avalancha de menciones", icon: "at", explanation: "Muchas personas mencionadas de golpe.", found: (found) => `Menciona a ${found} personas` },
  repetition: { name: "Repetición", icon: "copy", explanation: "El mismo mensaje una y otra vez en diez minutos.", found: (found) => `Lo ha enviado ${found} veces` },
  newcomer_images: { name: "Imágenes de recién llegados", icon: "image", explanation: "Imágenes de quien acaba de entrar.", found: () => "Imagen de alguien recién llegado" },
};
export const filterActionInfo: Record<FilterAction, { name: string; does: string }> = {
  flag: { name: "Avisar al equipo", does: "Se publica y el equipo recibe un aviso." },
  hold: { name: "Retener", does: "Espera a que alguien del equipo lo mire." },
  pause: { name: "Retener y pausar", does: "Espera al equipo, y la persona no escribe durante diez minutos." },
};

export const longDate = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
const moment = (iso: string) => new Date(iso).toLocaleString("es-ES", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
/** Until when a measure lasts, in the words of whoever reads it. */
export function endText({ kind, expiresAt, lifted }: Pick<MeasureCase, "kind" | "expiresAt" | "lifted">, now: number) {
  if (lifted) return `Retirada el ${longDate(lifted.at)}`;
  if (kind === "kick") return "Puede volver a entrar";
  if (kind === "remove" || kind === "warn") return "No limita nada más";
  if (!expiresAt) return "Sin fecha de fin";
  return Date.parse(expiresAt) > now ? `Hasta el ${moment(expiresAt)}` : `Terminó el ${longDate(expiresAt)}`;
}
export const lengths = (kind: MeasureKind) =>
  kind === "mute" ? [{ hours: 1, name: "1 hora" }, { hours: 24, name: "1 día" }, { hours: 168, name: "7 días" }, { hours: 720, name: "30 días" }]
    : kind === "ban" ? [{ hours: 168, name: "7 días" }, { hours: 720, name: "30 días" }, { hours: 0, name: "Sin fin" }] : [];
export const endFrom = (kind: MeasureKind, hours: number, now: number) => (lengths(kind).length && hours ? new Date(now + hours * 3_600_000).toISOString() : null);
