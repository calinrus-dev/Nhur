import type { EntryFormat } from "@nhur/domain";
import type { IconName } from "@/ui";

export const formatInfo: Record<EntryFormat, { label: string; plural: string; icon: IconName }> = {
  blog: { label: "Blog", plural: "Blogs", icon: "feather" },
  question: { label: "Pregunta", plural: "Preguntas", icon: "question" },
  poll: { label: "Encuesta", plural: "Encuestas", icon: "poll" },
  quiz: { label: "Cuestionario", plural: "Cuestionarios", icon: "quiz" },
  gallery: { label: "Galería", plural: "Galerías", icon: "images" },
  link: { label: "Enlace", plural: "Enlaces", icon: "link" },
};
export const formatOrder = Object.keys(formatInfo) as EntryFormat[];

/** "Ahora", "5 min", "3 h", "2 d", then the date. */
export function shortTime(iso: string, now = Date.now()): string {
  const minutes = Math.floor(Math.max(0, now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h`;
  if (minutes < 10_080) return `${Math.floor(minutes / 1440)} d`;
  const date = new Date(iso), thisYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString("es-ES", { day: "numeric", month: "short", ...(thisYear ? {} : { year: "numeric" }) });
}
export const counted = (count: number, one: string, many: string) => `${count.toLocaleString("es-ES")} ${count === 1 ? one : many}`;
