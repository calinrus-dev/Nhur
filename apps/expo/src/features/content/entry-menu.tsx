import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import {
  canEditEntry,
  canManageSpace,
  canModerateEntry,
  entryTags,
  isShownLess,
  lessOfTag,
  ratingRole,
  showLess,
  whyForYou,
  type FeedReason,
  type NamedReason,
  type SocialEntry,
  type TunedState,
} from "@nhur/domain";
import { openModeration } from "@/features/governance";
import { openCopySheet } from "@/features/packs";
import { openExport } from "@/features/portability";
import { openReport, RateSheet } from "@/features/safety";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { ActionSheet, Chip, confirm, Icon, Row, routes, Sheet, Switch, T, toast, type IconName } from "@/ui";
import { useContentQuery } from "./derived";
import { useEntryReactions } from "./entry-actions";
import { ReasonSheet } from "./reason-sheet";

type Step = "rate" | "hide" | "delete" | "less";
const FEATURED_LIMIT = 24;
const hideTimes = [{ label: "Sin fin", hours: 0 }, { label: "1 día", hours: 24 }, { label: "7 días", hours: 168 }, { label: "30 días", hours: 720 }];

const reasonIcons: Record<FeedReason, IconName> = { following: "userCheck", member: "spaces", interest: "hash", active: "chat", popular: "heart", recent: "clock" };
const reasonText = ({ reason, about }: NamedReason) =>
  ({
    following: `sigues a ${about}`,
    member: `estás en ${about}`,
    interest: `te gusta #${about}`,
    active: `participas en ${about}`,
    popular: "está gustando mucho",
    recent: "es reciente",
  })[reason];
const HOUR = 3_600_000;
function useReasons(entry: SocialEntry) {
  // By the hour, so whoever asks about the same Entry shares the count.
  const [now] = useState(() => Math.floor(Date.now() / HOUR) * HOUR);
  return useContentQuery(
    `why:${entry.id}:${now}`,
    (s) => [entry, s.entries, s.follows, s.memberships, s.likes, s.bookmarks, s.comments, s.votes, s.spaces],
    (s) => whyForYou(s, entry, now),
  );
}
/** What is said first is what only this person has: that something is new or popular is true for everyone. */
function WhyLine({ entry }: { entry: SocialEntry }) {
  const reasons = useReasons(entry), less = useSocialSelector((s: TunedState) => isShownLess(s, entry));
  const main = reasons.find(({ reason }) => reason !== "recent" && reason !== "popular") ?? reasons[0];
  if (!less && !main) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name={less ? "down" : reasonIcons[main.reason]} size={16} />
      <T variant="callout" tone="muted" style={{ flex: 1 }}>{less ? "Pediste ver menos como esto" : `Porque ${reasonText(main)}`}</T>
    </View>
  );
}
/** The whole count of an Entry in "Para ti", and what to ask less of. */
function LessLikeThis({ entry }: { entry: SocialEntry }) {
  const { update } = useSocialActions(), reasons = useReasons(entry), tags = entryTags(entry);
  const less = useSocialSelector((s: TunedState) => [!!s.feedLess?.authors.includes(entry.authorId), ...tags.map((tag) => lessOfTag(s, tag))]);
  const ask = (what: Parameters<typeof showLess>[1], on: boolean) =>
    void update((s) => showLess(s, what, on)).then((result) => !result.ok && toast.error(result.error.message));
  return (
    <>
      {reasons.length > 0 && (
        <View style={{ gap: 10 }}>
          <T variant="label" tone="muted">Sale en «Para ti» porque</T>
          {reasons.map((item) => (
            <View key={item.reason} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icon name={reasonIcons[item.reason]} size={17} />
              <T variant="callout" style={{ flex: 1 }}>{reasonText(item)}</T>
            </View>
          ))}
        </View>
      )}
      <View style={{ marginHorizontal: -8 }}>
        <Row icon="user" title={`Menos de ${entry.authorName}`} right={<Switch label={`Menos de ${entry.authorName}`} value={less[0]} onChange={(on) => ask({ authorId: entry.authorId }, on)} />} />
        {tags.map((tag, index) => (
          <Row key={tag} icon="hash" title={`Menos de #${tag}`} right={<Switch label={`Menos de #${tag}`} value={less[index + 1]} onChange={(on) => ask({ tag }, on)} />} />
        ))}
      </View>
      <T variant="caption" tone="muted">Baja en «Para ti» la próxima vez que lo abras. No se esconde, nadie lo sabe y solo cuenta en este dispositivo.</T>
    </>
  );
}

export function EntryMenu({ entry, open, onClose, onRemoved }: { entry: SocialEntry; open: boolean; onClose: () => void; onRemoved?: () => void }) {
  const router = useRouter(), { mutate } = useSocialActions();
  const { saved, save, share } = useEntryReactions(entry.id);
  const [step, setStep] = useState<Step | null>(null), [hours, setHours] = useState(0);
  const can = useSocialSelector((s) => ({
    own: entry.authorId === s.ownerId,
    edit: canEditEntry(s, entry),
    hide: canModerateEntry(s, entry, "hide_entries"),
    remove: (entry.authorId === s.ownerId || canModerateEntry(s, entry, "delete_entries")),
    restore: entry.moderation?.kind !== "delete" || canModerateEntry(s, entry, "delete_entries"),
    feature: !!entry.spaceId && canManageSpace(s, entry.spaceId),
    rate: ratingRole(s, { kind: "entry", id: entry.id }) !== null,
  }));
  const governed = useAreaReady("governance"), rated = useAreaReady("age"), measures = governed && !can.own && !!entry.spaceId && (can.hide || can.remove);
  const featured = useSocialSelector((s) => s.spaces.find((space) => space.id === entry.spaceId)?.presentation?.featuredEntryIds ?? []);
  const isFeatured = featured.includes(entry.id), hidden = entry.reviewStatus === "hidden";
  const now = () => new Date().toISOString();
  const problemOf = async (task: ReturnType<typeof mutate>) => {
    const result = await task;
    return result.ok ? null : result.error.message;
  };
  const withdraw = (reason: string) => problemOf(mutate({ type: "entry_remove", entryId: entry.id, reason, at: now() }));
  const moderate = (action: "hide" | "restore", reason: string, hours = 0) =>
    problemOf(mutate({ type: "entry_moderate", entryId: entry.id, action, reason, expiresAt: hours ? new Date(Date.now() + hours * 3_600_000).toISOString() : null, at: now() }));
  async function feature() {
    const next = isFeatured ? featured.filter((id) => id !== entry.id) : [entry.id, ...featured].slice(0, FEATURED_LIMIT);
    const result = await mutate({ type: "space_update", spaceId: entry.spaceId!, patch: { presentation: { featuredEntryIds: next } } });
    if (result.ok) toast.success(isFeatured ? "Ya no está destacada." : "Destacada en el Entorno.");
    else toast.error(result.error.message);
  }
  async function remove() {
    if (!(await confirm({ title: "¿Eliminar esta Entrada?", body: "Se borrará con sus comentarios y sus votos. No se puede deshacer.", action: "Eliminar", danger: true }))) return;
    const problem = await withdraw("");
    if (problem) return toast.error(problem);
    toast.success("Entrada eliminada.");
    onRemoved?.();
  }
  async function block() {
    if (!(await confirm({ title: `¿Bloquear a ${entry.authorName}?`, body: "Dejarás de ver sus Entradas, comentarios y mensajes. Puedes desbloquear la cuenta en Ajustes.", action: "Bloquear", danger: true }))) return;
    const result = await mutate({ type: "block", userId: entry.authorId, name: entry.authorName.trim() || undefined });
    if (!result.ok) return toast.error(result.error.message);
    toast.success("Cuenta bloqueada.");
    onRemoved?.();
  }
  return (
    <>
      <ActionSheet
        open={open}
        onClose={onClose}
        title={entry.title}
        actions={[
          { label: saved ? "Quitar de Guardado" : "Guardar", icon: "bookmark", onPress: () => void save() },
          { label: "Compartir", icon: "share", onPress: () => void share(entry) },
          !can.own && { label: "Menos como esto", hint: "Y por qué lo ves", icon: "down", onPress: () => setStep("less") },
          !!entry.spaceId && { label: "Ir al Entorno", icon: "spaces", onPress: () => router.push(routes.space(entry.spaceId!)) },
          can.edit && { label: "Editar", icon: "edit", onPress: () => router.push(routes.editEntry(entry.id)) },
          can.feature && { label: isFeatured ? "Quitar de destacados" : "Destacar en el Entorno", icon: "star", onPress: () => void feature() },
          can.hide && !measures && !hidden && !can.own && { label: "Ocultar", hint: "Solo la verán su autor y el equipo", icon: "eyeOff", onPress: () => setStep("hide") },
          can.hide && hidden && can.restore && {
            label: "Volver a mostrar",
            icon: "eye",
            onPress: () => void moderate("restore", "").then((problem) => (problem ? toast.error(problem) : toast.success("La Entrada vuelve a estar visible."))),
          },
          rated && can.rate && { label: "Poner un aviso", hint: "Para quién es y qué contiene", icon: "shield", onPress: () => setStep("rate") },
          measures && { label: "Tomar una medida", hint: "Con su norma, su motivo y opción de recurrir", icon: "gavel", onPress: () => openModeration({ spaceId: entry.spaceId!, userId: entry.authorId, entryId: entry.id }, onRemoved) },
          { label: "Copiar", hint: "En otra Entrada, como plantilla o en un pack", icon: "copy", onPress: () => openCopySheet({ kind: "entry", entryId: entry.id }) },
          can.own && { label: "Guardar una copia", hint: "Fuera de Nhur, para leer o como datos", icon: "archive", onPress: () => openExport({ kind: "entry", id: entry.id }) },
          !can.own && { label: "Denunciar", icon: "flag", danger: true, onPress: () => openReport({ kind: "entry", id: entry.id }) },
          !can.own && { label: "Bloquear a su autor", icon: "ban", danger: true, onPress: () => void block() },
          can.remove && (can.own || !measures) && { label: "Eliminar", icon: "trash", danger: true, onPress: () => (can.own ? void remove() : setStep("delete")) },
        ]}
      >
        {!can.own && <WhyLine entry={entry} />}
      </ActionSheet>
      <Sheet open={step === "less"} onClose={() => setStep(null)} title="Menos como esto">
        <LessLikeThis entry={entry} />
      </Sheet>
      <RateSheet target={{ kind: "entry", id: entry.id }} open={step === "rate"} onClose={() => setStep(null)} />
      <ReasonSheet
        open={step === "hide" || step === "delete"}
        onClose={() => setStep(null)}
        title={step === "delete" ? "Retirar Entrada" : "Ocultar Entrada"}
        body="Su autor verá el motivo."
        reasons={["Incumple las reglas", "Fuera de tema", "Duplicada", "Contenido sensible sin aviso"]}
        action={step === "delete" ? "Retirar" : "Ocultar"}
        danger
        extra={step === "hide" && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {hideTimes.map((time) => <Chip key={time.hours} selected={hours === time.hours} onPress={() => setHours(time.hours)}>{time.label}</Chip>)}
          </View>
        )}
        onSend={async (reason) => {
          const problem = await (step === "delete" ? withdraw(reason) : moderate("hide", reason, hours));
          if (!problem) toast.success(step === "delete" ? "Entrada retirada." : "Entrada oculta.");
          return problem;
        }}
      />
    </>
  );
}
