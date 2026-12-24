import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { create } from "zustand";
import { availableMeasures, canWithdraw, charterOf, memberRank, messagePreview, recommendMeasure, type MeasureCase, type MeasureKind, type SocialState } from "@nhur/domain";
import { useMember } from "@/data/social/selectors";
import { useSocialStore } from "@/features/social/social-context";
import { Button, Chip, Divider, Field, Notice, Row, Sheet, Switch, T } from "@/ui";
import { endFrom, lengths, measureInfo } from "./labels";
import { MeasureNotice } from "./measure-notice";
import { Choice, PersonLine, Quote, stamp, useAct, Wrap } from "./parts";

export interface ModerationContext {
  spaceId: string;
  userId: string;
  /** What it is about. It can be withdrawn with the measure. */
  messageId?: string;
  entryId?: string;
  /** They are closed when the measure is taken. */
  reportId?: string;
  heldId?: string;
  /** Measure already chosen where it was opened. */
  kind?: MeasureKind;
}
const useModeration = create<{ context: ModerationContext | null; open: boolean; onDone?: () => void }>(() => ({ context: null, open: false }));
/** Opens the sheet to act on someone, from a message, an Entry, a profile or a report. */
export const openModeration = (context: ModerationContext, onDone?: () => void) => useModeration.setState({ context, open: true, onDone });
export function MeasureHost() {
  const { context, open, onDone } = useModeration();
  return context && <MeasureSheet context={context} open={open} onClose={() => useModeration.setState({ open: false })} onDone={onDone} />;
}

interface MeasureSheetProps { context: ModerationContext; open: boolean; onClose: () => void; onDone?: () => void }
export function MeasureSheet(props: MeasureSheetProps) {
  const [turn, setTurn] = useState({ open: props.open, count: 0 });
  // Every opening starts clean, also when it is about the same person.
  if (turn.open !== props.open) setTurn({ open: props.open, count: turn.count + (props.open ? 1 : 0) });
  return <MeasureForm key={turn.count} {...props} />;
}

/** What the sheet needs to know when it opens. It lives for one decision, so it does not follow the store. */
function startOf(state: SocialState, context: ModerationContext) {
  const space = state.spaces.find((item) => item.id === context.spaceId);
  if (!space) return null;
  const message = state.messages.find((item) => item.id === context.messageId && !item.deletedAt && item.authorId === context.userId);
  const entry = state.entries.find((item) => item.id === context.entryId && item.authorId === context.userId);
  const content = message ? { kind: "message" as const, id: message.id } : entry ? { kind: "entry" as const, id: entry.id } : null;
  const reports = [...(state.memberReports ?? []).filter((item) => !item.resolution), ...(state.entryReports ?? []), ...state.reports];
  // Opened from the message or the Entry itself, it also answers whoever had reported it.
  const report = reports.find((item) => (context.reportId ? item.id === context.reportId
    : "entryId" in item ? item.entryId === entry?.id : !!message && item.messageId === message.id));
  const held = state.heldMessages?.find((item) => item.id === context.heldId);
  const excerpt = message ? messagePreview(message.body) : entry?.title ?? (held ? messagePreview(held.message.body) : report && "excerpt" in report ? report.excerpt : undefined);
  return {
    content, excerpt, reportId: report?.id ?? null,
    // A withheld message that nobody has seen has nothing to withdraw.
    withdrawable: !!content && canWithdraw(state, space, context.userId, content.kind),
    rules: charterOf(state, space).rules,
    allowed: availableMeasures(state, space, context.userId, content?.kind),
    recommended: recommendMeasure(state, space, context.userId, Date.now(), report?.category, content?.kind),
    above: memberRank(space, context.userId) >= memberRank(space, state.ownerId),
    byOwner: space.ownerId === state.ownerId,
    now: Date.now(),
  };
}
const starters = ["Has incumplido esta norma.", "Ya te lo habíamos pedido.", "Esto ha hecho daño a otra persona."];
const earlierText = (count: number) => (count ? `Lleva ${count === 1 ? "una medida" : `${count} medidas`} en seis meses` : "Es su primera vez");

function MeasureForm({ context, open, onClose, onDone }: MeasureSheetProps) {
  const act = useAct(), store = useSocialStore();
  const [start] = useState(() => startOf(store.getState(), context));
  const person = useMember(context.userId, context.spaceId);
  const recommended = start?.recommended;
  const first = context.kind && start?.allowed.includes(context.kind) ? context.kind : recommended?.kind ?? "warn";
  const usual = (kind: MeasureKind) => (kind === recommended?.kind ? recommended.days * 24 : kind === "mute" ? 24 : kind === "ban" ? 720 : 0);
  const [ruleId, setRuleId] = useState<string | null | undefined>(start?.rules.length ? undefined : null);
  const [kind, setKind] = useState<MeasureKind>(first), [hours, setHours] = useState(usual(first));
  const [reason, setReason] = useState(""), [withdraw, setWithdraw] = useState(!!start?.withdrawable);
  const [preview, setPreview] = useState(false), [busy, setBusy] = useState(false);
  const [id] = useState(randomUUID);
  const rule = start?.rules.find((item) => item.id === ruleId);
  const content = start?.content && (withdraw || kind === "remove") ? start.content : null;
  const draft: MeasureCase | null = start && {
    id, spaceId: context.spaceId, targetId: context.userId, targetName: person.name, byOwner: start.byOwner, kind, ruleId: ruleId ?? null, ruleTitle: rule?.title ?? "",
    reason: reason.trim(), at: new Date(start.now).toISOString(), expiresAt: endFrom(kind, hours, start.now), ...(content && { content: { ...content, excerpt: start.excerpt ?? "" } }),
  };
  async function apply() {
    setBusy(true);
    const at = stamp();
    const done = await act({
      type: "measure_apply", at,
      measure: { id, spaceId: context.spaceId, targetId: context.userId, kind, ruleId: ruleId ?? null, reason: reason.trim(), expiresAt: endFrom(kind, hours, Date.parse(at)), content, reportId: start?.reportId ?? null, heldId: context.heldId ?? null },
    }, `Hecho. ${person.name} ya puede leer el motivo.`);
    setBusy(false);
    if (!done) return;
    onClose();
    onDone?.();
  }
  const ready = ruleId !== undefined && !!reason.trim();
  const blocked = !start || !start.allowed.length;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="tall"
      title={preview ? "Lo que va a leer" : "Tomar una medida"}
      footer={blocked ? undefined : preview ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button variant="glass" icon="back" onPress={() => setPreview(false)}>Cambiar</Button>
          <Button style={{ flex: 1 }} variant="danger" loading={busy} onPress={() => void apply()}>{measureInfo[kind].confirm}</Button>
        </View>
      ) : (
        <Button full iconRight="forward" disabled={!ready} onPress={() => setPreview(true)}>{ready ? "Ver lo que leerá" : ruleId === undefined ? "Elige la norma" : "Escribe el motivo"}</Button>
      )}
    >
      <PersonLine userId={context.userId} spaceId={context.spaceId} subtitle={recommended ? earlierText(recommended.earlier) : undefined} />
      {blocked ? (
        <Notice tone="warning">{start?.above ? "Tiene tu mismo rango o uno superior. Pídeselo a alguien por encima." : "Tu rol no permite tomar medidas sobre esta persona."}</Notice>
      ) : preview ? (
        <>
          <MeasureNotice measure={draft!} />
          <T variant="caption" tone="muted">Nadie sabrá que has sido tú: solo lo ve el equipo. Los miembros verán la medida y la norma, sin su nombre.</T>
        </>
      ) : (
        <>
          {!!start.excerpt && <Quote lines={4}>{start.excerpt}</Quote>}
          <T variant="label" tone="muted">Qué norma</T>
          <View accessibilityRole="radiogroup" style={{ gap: 6 }}>
            {start.rules.map((item) => <Choice key={item.id} title={item.title} selected={ruleId === item.id} onPress={() => setRuleId(item.id)} />)}
            <Choice title="Ninguna lo recoge" subtitle="Se lo diremos así. Quizá falte una norma." selected={ruleId === null} onPress={() => setRuleId(null)} />
          </View>
          <T variant="label" tone="muted">Qué medida</T>
          <Wrap>
            {start.allowed.map((item) => (
              <Chip key={item} icon={measureInfo[item].icon} selected={kind === item} onPress={() => { setKind(item); setHours(usual(item)); }}>
                {item === recommended?.kind ? `${measureInfo[item].name} · recomendado` : measureInfo[item].name}
              </Chip>
            ))}
          </Wrap>
          <T variant="caption" tone="muted">{measureInfo[kind].effect}</T>
          {lengths(kind).length > 0 && <Wrap>{lengths(kind).map((item) => <Chip key={item.hours} selected={hours === item.hours} onPress={() => setHours(item.hours)}>{item.name}</Chip>)}</Wrap>}
          {start.withdrawable && kind !== "remove" && (
            <Row icon="eyeOff" title={start.content!.kind === "message" ? "Retirar también el mensaje" : "Ocultar también la Entrada"} subtitle="Si la medida se retira, vuelve a su sitio." right={<Switch label="Retirar también lo que publicó" value={withdraw} onChange={setWithdraw} />} />
          )}
          <Divider />
          <Field label="Motivo" hint={`${person.name} lo leerá tal cual.`} value={reason} onChangeText={setReason} maxLength={500} multiline counter placeholder="Qué ha pasado y qué esperáis a partir de ahora" />
          {!reason && <Wrap>{starters.map((text) => <Chip key={text} onPress={() => setReason(text)}>{text}</Chip>)}</Wrap>}
        </>
      )}
    </Sheet>
  );
}
