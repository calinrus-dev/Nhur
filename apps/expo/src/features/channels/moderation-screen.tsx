import { useNow } from "@/hooks/use-now";
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import {
  canResolveReport,
  handlesReports,
  hasSpacePermission,
  isOperator,
  memberView,
  moderateEntry,
  relativeTime,
  type MemberReport,
  type ModerationAction,
  type RolePermission,
  type SocialEntry,
  type SocialSpace,
  type SocialMutation,
} from "@nhur/domain";
import { loadReportQueue, reviewEntry, reviewReport, type ReportQueue, type ReviewOutcome } from "@/data/social/moderation";
import { useOwnerId, useSpace } from "@/data/social/selectors";
import { TeamScreen } from "@/features/governance/team-screen";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import {
  Avatar,
  Badge,
  Button,
  Card,
  confirm,
  Empty,
  Field,
  Notice,
  routes,
  Screen,
  ScreenHeader,
  Section,
  Segmented,
  Sheet,
  Skeleton,
  T,
  toast,
} from "@/ui";
import { measureLabels, ModerateSheet, type Measure } from "./moderate-sheet";

type Tab = "pending" | "active" | "history";
const moderationPermissions: RolePermission[] = ["mute_members", "kick_members", "ban_members", "hide_profiles", "review_entries", "hide_entries", "delete_entries", "delete_messages"];
const day = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long" });

export function ModerationScreen() {
  const { space: spaceId = "" } = useLocalSearchParams<{ space?: string }>();
  const space = useSpace(spaceId);
  const allowed = useSocialSelector((s) => {
    const found = s.spaces.find((item) => item.id === spaceId);
    return !!found && (isOperator(s) || moderationPermissions.some((permission) => hasSpacePermission(s, found, permission)));
  });
  const ready = useAreaReady("governance");
  // Until the server has the area, an account keeps the desk that works with it.
  if (space && allowed && ready) return <TeamScreen space={space} />;
  return (
    <Screen title="Moderación" spaceId={spaceId} header={<ScreenHeader title="Moderación" subtitle={space?.name} fallback={space ? routes.space(spaceId) : undefined} />}>
      {space && allowed ? (
        <Desk space={space} />
      ) : (
        <Empty icon="lock" title="Sin acceso" body="Esta sección es para el equipo de moderación del Entorno." action={{ children: "Ver Entornos", href: routes.spaces() }} />
      )}
    </Screen>
  );
}

const isLive = (action: ModerationAction) => !action.revokedAt && action.kind !== "kick" && (!action.expiresAt || Date.parse(action.expiresAt) > Date.now());

function Desk({ space }: { space: SocialSpace }) {
  const { demo } = useSocialStatus();
  const { mutate, update, applyRemote } = useSocialActions();
  const canReview = useSocialSelector((s) => hasSpacePermission(s, space, "review_entries"));
  const can = useSocialSelector((s) => ({ hide: hasSpacePermission(s, space, "hide_entries"), withdraw: hasSpacePermission(s, space, "delete_entries") }));
  const [reviewing, setReviewing] = useState("");
  const ownerId = useOwnerId();
  const [tab, setTab] = useState<Tab>("pending");
  const actions = useSocialSelector((s) => (s.moderationActions ?? []).filter((action) => action.spaceId === space.id).reverse());
  const names = useSocialSelector((s) =>
    Object.fromEntries(
      actions.flatMap((action) => [action.targetId, action.actorId]).map((id) => {
        const known = s.messages.find((message) => message.authorId === id)?.authorName ?? s.entries.find((entry) => entry.authorId === id)?.authorName;
        return [id, memberView(s, id, space.id, known).name];
      }),
    ),
  );
  const pending = useSocialSelector((s) => s.entries.filter((entry) => entry.spaceId === space.id && entry.reviewStatus === "pending"));
  const hidden = useSocialSelector((s) => s.entries.filter((entry) => entry.spaceId === space.id && entry.reviewStatus === "hidden"));
  const reports = useSocialSelector((s) => (s.memberReports ?? []).filter((report) => report.spaceId === space.id && canResolveReport(s, report)));
  const resolved = reports.filter((report) => report.resolution).reverse();
  const active = actions.filter(isLive);
  const history = actions.filter((action) => !isLive(action));

  async function moderate(mutation: SocialMutation, done: string) {
    const result = await mutate(mutation);
    if (!result.ok) toast.error(result.error.message);
    else toast.success(done);
    return result.ok;
  }
  const now = () => new Date().toISOString();
  const hide = (entryId: string, reason: string) =>
    moderate({ type: "entry_moderate", entryId, action: "hide", reason, expiresAt: null, at: now() }, "Entrada ocultada");
  const restore = (entryId: string) =>
    moderate({ type: "entry_moderate", entryId, action: "restore", reason: "", expiresAt: null, at: now() }, "Entrada restaurada");
  /** With an account, approving goes through `reviewEntry`. */
  async function publish(entryId: string) {
    const result = await update((state) => {
      const next = moderateEntry(state, entryId, "published");
      if (!next.ok) throw next.error;
      return next.value;
    });
    if (!result.ok) return toast.error(result.error.message);
    toast.success("Entrada publicada");
  }
  async function review(entry: SocialEntry, approve: boolean) {
    setReviewing(entry.id);
    const result = await reviewEntry(ownerId, entry.id, approve);
    if (result.ok) await applyRemote({ upsert: { entries: [{ ...entry, reviewStatus: approve ? "published" : "hidden" }] } });
    setReviewing("");
    if (!result.ok) return toast.error(result.error.message);
    toast.success(approve ? "Entrada publicada" : "Entrada ocultada");
  }
  async function lift(action: ModerationAction) {
    if (!(await confirm({ title: "¿Retirar la medida?", body: `${names[action.targetId]} recupera lo que tenía limitado.`, action: "Retirar medida" }))) return;
    const result = await mutate({ type: "member_restore", actionId: action.id, at: new Date().toISOString() });
    if (!result.ok) return toast.error(result.error.message);
    toast.success("Medida retirada");
  }

  return (
    <>
      <Segmented
        label="Vista de moderación"
        value={tab}
        onChange={setTab}
        options={[
          { value: "pending", label: "Pendientes", icon: "inbox" },
          { value: "active", label: `Medidas · ${active.length}`, icon: "gavel" },
          { value: "history", label: "Historial", icon: "history" },
        ]}
      />
      {tab === "pending" && (
        <>
          <ConductReports space={space} reports={reports.filter((report) => !report.resolution)} />
          {demo ? <LocalReports space={space} hide={hide} /> : <ServerReports space={space} ownerId={ownerId} />}
          <Section title="Entradas por revisar">
            {pending.map((entry) => (
              <EntryReview key={entry.id} entry={entry}>
                {!demo && canReview && (
                  <>
                    <Button size="sm" icon="check" disabled={!!reviewing} onPress={() => void review(entry, true)}>Aprobar</Button>
                    <Button size="sm" variant="danger" icon="eyeOff" disabled={!!reviewing} onPress={() => void review(entry, false)}>Rechazar</Button>
                  </>
                )}
                {demo && (
                  <>
                    <Button size="sm" icon="check" onPress={() => void publish(entry.id)}>Aprobar</Button>
                    <Button size="sm" variant="danger" icon="eyeOff" onPress={() => void hide(entry.id, "No superó la revisión.")}>Rechazar</Button>
                  </>
                )}
              </EntryReview>
            ))}
            {!pending.length && <T variant="callout" tone="muted">No hay Entradas esperando.</T>}
          </Section>
          {hidden.length > 0 && (
            <Section title="Entradas ocultas">
              {hidden.map((entry) => (
                <EntryReview key={entry.id} entry={entry} note={entry.moderation?.reason}>
                  {(entry.moderation?.kind === "delete" ? can.withdraw : can.hide) && <Button size="sm" variant="glass" icon="restore" onPress={() => void restore(entry.id)}>Restaurar</Button>}
                </EntryReview>
              ))}
            </Section>
          )}
        </>
      )}
      {tab === "active" &&
        (active.length ? (
          active.map((action) => (
            <ActionCard key={action.id} action={action} name={names[action.targetId]} actor={names[action.actorId]}>
              <Button size="sm" variant="glass" icon="undo" onPress={() => void lift(action)}>Retirar</Button>
            </ActionCard>
          ))
        ) : (
          <Empty icon="shieldCheck" title="Sin medidas activas" body="Nadie está silenciado ni vetado ahora mismo." />
        ))}
      {tab === "history" &&
        (history.length || resolved.length ? (
          <>
            {history.map((action) => <ActionCard key={action.id} action={action} name={names[action.targetId]} actor={names[action.actorId]} />)}
            {resolved.length > 0 && (
              <Section title="Denuncias resueltas">
                {resolved.map((report) => <ReportCard key={report.id} report={report} spaceId={space.id} />)}
              </Section>
            )}
          </>
        ) : (
          <Empty icon="history" title="Historial vacío" body="Las expulsiones y las medidas terminadas aparecerán aquí." />
        ))}
    </>
  );
}

function ActionCard({ action, name, actor, children }: { action: ModerationAction; name: string; actor: string; children?: ReactNode }) {
  const now = useNow(false);
  const until = action.revokedAt
    ? `Retirada el ${day(action.revokedAt)}`
    : action.kind === "kick"
      ? "Expulsión"
      : !action.expiresAt
        ? "Sin caducidad"
        : `${Date.parse(action.expiresAt) > now ? "Caduca" : "Caducó"} el ${day(action.expiresAt)}`;
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Avatar name={name} size={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="subheading" numberOfLines={1}>{name}</T>
          <T variant="caption" tone="muted" numberOfLines={1}>{`Por ${actor} · ${relativeTime(action.createdAt)}`}</T>
        </View>
        <Badge icon="gavel">{measureLabels[action.kind].done}</Badge>
      </View>
      <T variant="callout">{action.reason}</T>
      <T variant="caption" tone="faint">{until}</T>
      {children}
    </Card>
  );
}

function EntryReview({ entry, note, children }: { entry: SocialEntry; note?: string; children?: ReactNode }) {
  return (
    <Card>
      <View style={{ gap: 4 }}>
        <T variant="subheading">{entry.title}</T>
        <T variant="caption" tone="muted">{`${entry.authorName} · ${relativeTime(entry.createdAt)}`}</T>
      </View>
      {!!note && <Notice tone="warning">{note}</Notice>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button size="sm" variant="ghost" icon="eye" href={routes.entry(entry.id)}>Leer</Button>
        {children}
      </View>
    </Card>
  );
}

/** What is reported about people and messages. Acting and dismissing both leave a record. */
function ConductReports({ space, reports }: { space: SocialSpace; reports: MemberReport[] }) {
  const { mutate } = useSocialActions();
  const can = useSocialSelector((s) => ({
    see: handlesReports(s, space),
    remove: hasSpacePermission(s, space, "delete_messages"),
    ban: hasSpacePermission(s, space, "ban_members"),
    mute: hasSpacePermission(s, space, "mute_members"),
  }));
  // A message that its author deleted meanwhile has nothing left to remove.
  const erased = useSocialSelector((s) => s.messages.filter((message) => message.deletedAt && reports.some((report) => report.messageId === message.id)).map((message) => message.id));
  const [measure, setMeasure] = useState<{ reportId: string; value: Measure } | null>(null);
  const now = () => new Date().toISOString();
  async function resolve(reportId: string, outcome: "acted" | "dismissed", note: string, done?: string) {
    const result = await mutate({ type: "report_resolve", reportId, outcome, note, at: now() });
    if (!result.ok) toast.error(result.error.message);
    else if (done) toast.success(done);
  }
  async function removeMessage(report: MemberReport) {
    if (!(await confirm({ title: "¿Retirar este mensaje?", body: "Desaparece para todo el mundo y no se puede recuperar.", action: "Retirar", danger: true }))) return;
    const result = await mutate({ type: "message_delete", messageId: report.messageId!, at: now() });
    if (!result.ok) return toast.error(result.error.message);
    await resolve(report.id, "acted", "Mensaje retirado", "Mensaje retirado");
  }
  if (!can.see) return null;
  return (
    <Section title="Mensajes y personas">
      {reports.map((report) => {
        const open = (kind: Measure["kind"]) => () => setMeasure({ reportId: report.id, value: { kind, userId: report.userId, name: report.userName ?? "esta persona" } });
        return (
          <ReportCard key={report.id} report={report} spaceId={space.id}>
            {report.messageId && can.remove && !erased.includes(report.messageId) && (
              <Button size="sm" variant="danger" icon="trash" onPress={() => void removeMessage(report)}>Retirar mensaje</Button>
            )}
            {can.mute && <Button size="sm" variant="glass" icon="volumeOff" onPress={open("mute")}>Silenciar</Button>}
            {can.ban && <Button size="sm" variant="glass" icon="ban" onPress={open("ban")}>Vetar</Button>}
            <Button size="sm" variant="glass" onPress={() => void resolve(report.id, "dismissed", "", "Denuncia descartada")}>Descartar</Button>
          </ReportCard>
        );
      })}
      {!reports.length && <T variant="callout" tone="muted">No hay denuncias pendientes.</T>}
      <ModerateSheet
        spaceId={space.id}
        measure={measure?.value ?? null}
        onClose={() => setMeasure(null)}
        onDone={() => measure && void resolve(measure.reportId, "acted", measureLabels[measure.value.kind].done)}
      />
    </Section>
  );
}
function ReportCard({ report, spaceId, children }: { report: MemberReport; spaceId: string; children?: ReactNode }) {
  const person = useSocialSelector((s) => memberView(s, report.userId, spaceId, report.userName).name);
  const { resolution } = report;
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Avatar name={person} size={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="subheading" numberOfLines={1}>{person}</T>
          <T variant="caption" tone="muted">{`${report.messageId ? "Mensaje denunciado" : "Persona denunciada"} · ${relativeTime(report.createdAt)}`}</T>
        </View>
      </View>
      {!!report.excerpt && <T variant="callout" numberOfLines={6}>{`«${report.excerpt}»`}</T>}
      <Notice tone="warning">{report.reason}</Notice>
      {resolution ? (
        <T variant="caption" tone="faint">{[resolution.outcome === "acted" ? "Atendida" : "Descartada", resolution.note, relativeTime(resolution.at)].filter(Boolean).join(" · ")}</T>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
      )}
    </Card>
  );
}

function LocalReports({ space, hide }: { space: SocialSpace; hide: (entryId: string, reason: string) => Promise<boolean> }) {
  const { update } = useSocialActions();
  const reports = useSocialSelector((s) => s.reports.filter((report) => s.entries.some((entry) => entry.id === report.entryId && entry.spaceId === space.id)));
  const entries = useSocialSelector((s) => reports.map((report) => s.entries.find((entry) => entry.id === report.entryId)!));

  const close = (id: string) => update((state) => ({ ...state, reports: state.reports.filter((report) => report.id !== id) }));
  async function dismiss(id: string) {
    const result = await close(id);
    if (!result.ok) return toast.error(result.error.message);
    toast.success("Denuncia descartada");
  }
  return (
    <Section title="Entradas denunciadas">
      {reports.map((report, index) => (
        <EntryReview key={report.id} entry={entries[index]} note={report.reason}>
          <Button
            size="sm"
            variant="danger"
            icon="eyeOff"
            onPress={() => void hide(report.entryId, report.reason).then((done) => { if (done) void close(report.id); })}
          >
            Ocultar
          </Button>
          <Button size="sm" variant="glass" onPress={() => void dismiss(report.id)}>Descartar</Button>
        </EntryReview>
      ))}
      {!reports.length && <T variant="callout" tone="muted">No hay denuncias pendientes.</T>}
    </Section>
  );
}

function ServerReports({ space, ownerId }: { space: SocialSpace; ownerId: string }) {
  const [queue, setQueue] = useState<ReportQueue | null>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [deciding, setDeciding] = useState<{ id: string; outcome: ReviewOutcome } | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");

  useEffect(() => {
    let current = true;
    void loadReportQueue(ownerId, space.id).then((result) => {
      if (!current) return;
      if (result.ok) {
        setQueue(result.value);
        setError("");
      } else setError(result.error.message);
    });
    return () => {
      current = false;
    };
  }, [ownerId, space.id, attempt]);

  async function decide() {
    if (!deciding) return;
    const result = await reviewReport(ownerId, deciding.id, deciding.outcome, note.trim());
    if (!result.ok) return setNoteError(result.error.message);
    setDeciding(null);
    setNote("");
    setAttempt((value) => value + 1);
    toast.success("Denuncia revisada");
  }
  const open = queue?.open ?? [];

  return (
    <Section title="Entradas denunciadas" action={<Button size="sm" variant="ghost" icon="refresh" onPress={() => setAttempt((value) => value + 1)}>Actualizar</Button>}>
      {!!error && <Notice tone="danger">{error}</Notice>}
      {queue === undefined && !error && <Skeleton height={96} />}
      {open.map((report) => (
        <Card key={report.id}>
          <View style={{ gap: 4 }}>
            <T variant="subheading">{report.title}</T>
            <T variant="caption" tone="muted">{`${report.authorName} · ${relativeTime(report.createdAt)}`}</T>
          </View>
          <Notice tone="warning">{report.reason}</Notice>
          <T variant="callout" numberOfLines={4}>{report.body}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button size="sm" variant="danger" icon="eyeOff" onPress={() => { setNoteError(""); setDeciding({ id: report.id, outcome: "hide" }); }}>Ocultar</Button>
            <Button size="sm" variant="glass" onPress={() => { setNoteError(""); setDeciding({ id: report.id, outcome: "dismiss" }); }}>Descartar</Button>
          </View>
        </Card>
      ))}
      {queue !== undefined && !error && !open.length && <T variant="callout" tone="muted">No hay denuncias pendientes.</T>}
      <Sheet open={!!deciding} onClose={() => setDeciding(null)} title={deciding?.outcome === "hide" ? "Ocultar Entrada" : "Descartar denuncia"}>
        <Field label="Motivo de la decisión" value={note} onChangeText={(text) => { setNote(text); setNoteError(""); }} maxLength={500} multiline counter error={noteError} />
        <Button full disabled={!note.trim()} onPress={() => void decide()}>Confirmar</Button>
      </Sheet>
    </Section>
  );
}
