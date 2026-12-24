import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import {
  claimOf, isMilder, messagePreview, relativeTime,
  type AppealOutcome, type DeskItem, type GovernanceMutation, type MeasureCase, type MeasureKind, type SocialMutation, type SocialSpace,
} from "@nhur/domain";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { ReasonSheet } from "@/features/content/reason-sheet";
import { useSocialSelector } from "@/features/social/social-context";
import { useNow } from "@/hooks/use-now";
import { Badge, Button, Card, Chip, Empty, Field, IconButton, MemberAvatar, Notice, Press, routes, Segmented, Sheet, T, useTheme, useWide, type IconName } from "@/ui";
import { categoryNames, endFrom, endText, filterActionInfo, filterInfo, lengths, measureInfo, outcomeInfo } from "./labels";
import { openModeration, type ModerationContext } from "./measure-sheet";
import { openPersonFile } from "./person-file";
import { PersonLine, Quote, stamp, useAct, Wrap } from "./parts";
import { useDesk, useMeasures } from "./queries";

const kindInfo: Record<DeskItem["kind"], { name: string; icon: IconName }> = {
  report: { name: "Denuncia", icon: "flag" }, entry_report: { name: "Entrada denunciada", icon: "flag" }, appeal: { name: "Recurso", icon: "reply" },
  entry: { name: "Entrada por revisar", icon: "feather" }, wiki: { name: "Wiki por revisar", icon: "book" }, held: { name: "Mensaje retenido", icon: "timer" },
};
const summary = (item: DeskItem) =>
  item.kind === "report" ? item.report.excerpt || item.report.reason
    : item.kind === "entry_report" || item.kind === "entry" ? item.entry.title
      : item.kind === "wiki" ? item.page.title : item.kind === "held" ? messagePreview(item.held.message.body) : item.measure.appeal!.text;
const nameOf = (item: DeskItem) =>
  item.kind === "report" ? item.report.userName : item.kind === "entry_report" || item.kind === "entry" ? item.entry.authorName
    : item.kind === "wiki" ? item.page.authorName : item.kind === "held" ? item.held.message.authorName : item.measure.targetName;

/** Everything that waits for the team, in one list. On a phone each one opens over it, with its answers under the thumb. */
export function Inbox({ space }: { space: SocialSpace }) {
  const now = useNow(false), wide = useWide(), items = useDesk(space.id, now);
  const [selected, setSelected] = useState<string | null>(null), [open, setOpen] = useState(false);
  const index = items.findIndex((item) => item.key === selected), current = items[index] ?? (wide ? items[0] : undefined);
  // The next one takes the place of what has just been solved, so the list empties without going back to it.
  const next = () => {
    const at = items.findIndex((item) => item.key === current?.key), following = items[at + 1] ?? items[at - 1];
    setSelected(following?.key ?? null);
    if (!following) setOpen(false);
  };
  if (!items.length) return <Empty icon="shieldCheck" title="Todo al día" body="No hay denuncias, recursos ni nada por revisar." />;
  const list = items.map((item) => <DeskRow key={item.key} item={item} spaceId={space.id} now={now} selected={wide && item.key === current?.key} onPress={() => { setSelected(item.key); setOpen(true); }} />);
  const detail = current && <Detail key={current.key} item={current} space={space} now={now} onSolved={next}>{(body, footer) => wide ? <Card style={{ flex: 1 }}>{body}{footer}</Card> : (
    <Sheet open={open} onClose={() => setOpen(false)} title={kindInfo[current.kind].name} subtitle={items.length === 1 ? "Es lo último" : `Quedan ${items.length}`} footer={footer}>{body}</Sheet>
  )}</Detail>;
  return wide ? (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 16 }}>
      <View style={{ width: 340, gap: 4 }}>{list}</View>
      {detail}
    </View>
  ) : <><View style={{ gap: 4 }}>{list}</View>{detail}</>;
}

function DeskRow({ item, spaceId, now, selected, onPress }: { item: DeskItem; spaceId: string; now: number; selected: boolean; onPress: () => void }) {
  const theme = useTheme(), me = useOwnerId();
  const claim = useSocialSelector((s) => claimOf(s, spaceId, item.key, now));
  const holder = useMember(claim?.userId ?? "", spaceId), person = useMember(item.userId, spaceId, nameOf(item) || undefined);
  const taken = !!claim && claim.userId !== me;
  return (
    <Press
      label={[item.urgency === 0 && "Urgente", kindInfo[item.kind].name, person.name, summary(item), taken && `Lo lleva ${holder.name}`].filter(Boolean).join(". ")}
      selected={selected} pressScale={0.985} hoverStyle={{ backgroundColor: theme.wash }} onPress={onPress}
      style={{ flexDirection: "row", gap: 12, padding: 11, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: selected ? theme.wash : undefined, opacity: taken ? 0.6 : 1 }}
    >
      <MemberAvatar userId={item.userId} spaceId={spaceId} name={person.name} size={40} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
          {item.urgency === 0 && <Badge icon="alert" color={theme.danger}>Urgente</Badge>}
          <T variant="caption" tone="muted">{[item.category ? categoryNames[item.category] : kindInfo[item.kind].name, relativeTime(item.at)].join(" · ")}</T>
        </View>
        <T variant="label" numberOfLines={1}>{person.name}</T>
        <T variant="caption" tone="muted" numberOfLines={2}>{summary(item)}</T>
        {claim && <T variant="caption" tone="accent">{taken ? `Lo lleva ${holder.name}` : "Lo llevas tú"}</T>}
      </View>
    </Press>
  );
}

function Detail({ item, space, now, onSolved, children }: { item: DeskItem; space: SocialSpace; now: number; onSolved: () => void; children: (body: ReactNode, footer: ReactNode) => ReactNode }) {
  const act = useAct(), router = useRouter(), me = useOwnerId();
  const claim = useSocialSelector((s) => claimOf(s, space.id, item.key, now)), holder = useMember(claim?.userId ?? "", space.id);
  const [anyway, setAnyway] = useState(false), [why, setWhy] = useState(false), [busy, setBusy] = useState(false);
  const earlier = useMeasures(space.id).filter((measure) => measure.targetId === item.userId && (item.kind !== "appeal" || measure.id !== item.measure.id)).length;
  // The message may be only on the server or already gone.
  const reported = useSocialSelector((s) => (item.kind === "report" ? s.messages.find((message) => message.id === item.report.messageId && !message.deletedAt)?.id : undefined));
  const taken = !!claim && claim.userId !== me && !anyway;
  async function solve(mutation: GovernanceMutation | SocialMutation, done: string) {
    setBusy(true);
    const solved = await act(mutation, done);
    setBusy(false);
    if (solved) onSolved();
    return solved;
  }
  const measure = (about: Omit<ModerationContext, "spaceId" | "userId">) => openModeration({ spaceId: space.id, userId: item.userId, ...about }, onSolved);
  const claimIt = (on: boolean) => void act({ type: "desk_claim", spaceId: space.id, item: item.key, on, at: stamp() });
  const head = (
    <>
      <PersonLine
        userId={item.userId} spaceId={space.id} name={nameOf(item)}
        subtitle={item.kind === "entry" || item.kind === "wiki" ? relativeTime(item.at) : `${earlier ? `${earlier} ${earlier === 1 ? "medida anterior" : "medidas anteriores"}` : "Sin medidas anteriores"} · ${relativeTime(item.at)}`}
        right={<IconButton icon="scrollText" label="Abrir su ficha" onPress={() => openPersonFile(space.id, item.userId)} />}
      />
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        {item.category && <Badge icon="flag">{categoryNames[item.category]}</Badge>}
        {(item.kind === "report" || item.kind === "entry_report") && item.count > 1 && <Badge>{`${item.count} denuncias`}</Badge>}
        {claim ? (claim.userId === me
          ? <Button size="sm" variant="ghost" onPress={() => claimIt(false)}>Lo llevas tú. Soltar</Button>
          : taken && <Button size="sm" variant="ghost" onPress={() => setAnyway(true)}>{`Lo lleva ${holder.name}. Entrar igual`}</Button>)
          : <Button size="sm" variant="ghost" icon="user" onPress={() => claimIt(true)}>Lo cojo yo</Button>}
      </View>
    </>
  );
  const buttons = (left: ReactNode, right: ReactNode) => (taken ? undefined : <View style={{ flexDirection: "row", gap: 8 }}>{left}{right}</View>);
  const half = { flex: 1 } as const;
  switch (item.kind) {
    case "report": {
      const { report } = item;
      return children(
        <>
          {head}
          {!!report.excerpt && <Quote>{report.excerpt}</Quote>}
          <Notice tone="warning" icon="flag">{report.reason}</Notice>
          {item.category === "self_harm" && <Notice>Primero, que esté a salvo. Escríbele o avisa a alguien cercano antes de pensar en medidas.</Notice>}
          {reported && <Button size="sm" variant="ghost" icon="eye" onPress={() => router.push({ pathname: "/chat", params: { id: report.channelId!, message: reported } })}>Verlo en el Canal</Button>}
        </>,
        buttons(
          <Button style={half} variant="glass" disabled={busy} onPress={() => void solve({ type: "report_resolve", reportId: report.id, outcome: "dismissed", note: "", at: stamp() }, "Denuncia descartada")}>Descartar</Button>,
          <Button style={half} icon="gavel" disabled={busy} onPress={() => measure({ reportId: report.id, messageId: reported })}>Medida</Button>,
        ),
      );
    }
    case "entry_report":
      return children(
        <>
          {head}
          <T variant="heading">{item.entry.title}</T>
          <Notice tone="warning" icon="flag">{item.report.reason}</Notice>
          <Button size="sm" variant="ghost" icon="eye" href={routes.entry(item.entry.id)}>Leer la Entrada</Button>
        </>,
        buttons(
          <Button style={half} variant="glass" disabled={busy} onPress={() => void solve({ type: "entry_report_dismiss", reportId: item.report.id, note: "", at: stamp() }, "Denuncia descartada")}>Descartar</Button>,
          <Button style={half} icon="gavel" disabled={busy} onPress={() => measure({ reportId: item.report.id, entryId: item.entry.id })}>Medida</Button>,
        ),
      );
    case "entry":
      return children(
        <>
          {head}
          <T variant="heading">{item.entry.title}</T>
          <Button size="sm" variant="ghost" icon="eye" href={routes.entry(item.entry.id)}>Leer la Entrada</Button>
          <ReasonSheet open={why} onClose={() => setWhy(false)} title="No publicar" body={`${item.entry.authorName} leerá este motivo.`} reasons={["Falta acreditar la fuente.", "No encaja con este Entorno.", "Necesita una advertencia."]} action="No publicar" onSend={async (reason) => ((await solve({ type: "entry_review", entryId: item.entry.id, approve: false, reason, at: stamp() }, "No se publica")) ? null : "No se ha podido guardar.")} />
        </>,
        buttons(
          <Button style={half} variant="glass" disabled={busy} onPress={() => setWhy(true)}>No publicar</Button>,
          <Button style={half} icon="check" disabled={busy} onPress={() => void solve({ type: "entry_review", entryId: item.entry.id, approve: true, reason: "", at: stamp() }, "Entrada publicada")}>Publicar</Button>,
        ),
      );
    case "wiki":
      return children(
        <>
          {head}
          <T variant="heading">{item.page.title}</T>
          {!!item.page.summary && <T variant="callout" tone="muted">{item.page.summary}</T>}
          <Button size="sm" variant="ghost" icon="eye" href={routes.wikiPage(item.page.id)}>Leer la página</Button>
          <ReasonSheet open={why} onClose={() => setWhy(false)} title="Pedir cambios" body={`${item.page.authorName} leerá qué falta y podrá volver a enviarla.`} reasons={["Faltan las fuentes.", "Ya existe una página parecida."]} action="Pedir cambios" onSend={async (note) => ((await solve({ type: "wiki_page_review", pageId: item.page.id, approve: false, note, at: stamp() }, "Cambios pedidos")) ? null : "No se ha podido guardar.")} />
        </>,
        buttons(
          <Button style={half} variant="glass" disabled={busy} onPress={() => setWhy(true)}>Pedir cambios</Button>,
          <Button style={half} icon="check" disabled={busy} onPress={() => void solve({ type: "wiki_page_review", pageId: item.page.id, approve: true, note: "", at: stamp() }, "Página publicada")}>Aprobar</Button>,
        ),
      );
    case "held": {
      const { held } = item, published = held.action === "flag";
      return children(
        <>
          {head}
          <Quote>{messagePreview(held.message.body)}</Quote>
          {held.reasons.map((reason) => <Notice key={reason.kind} icon={filterInfo[reason.kind].icon} tone="warning">{filterInfo[reason.kind].found(reason.found)}</Notice>)}
          <T variant="caption" tone="muted">{published ? "Ya está publicado. El filtro solo avisa." : filterActionInfo[held.action].does}</T>
          {!published && <Button size="sm" variant="ghost" icon="trash" disabled={busy} onPress={() => void solve({ type: "held_review", heldId: held.id, approve: false, at: stamp() }, "Mensaje descartado")}>Descartarlo sin más</Button>}
        </>,
        buttons(
          <Button style={half} variant="glass" icon="gavel" disabled={busy} onPress={() => measure({ heldId: held.id, messageId: published ? held.message.id : undefined })}>Medida</Button>,
          <Button style={half} icon="check" disabled={busy} onPress={() => void solve({ type: "held_review", heldId: held.id, approve: true, at: stamp() }, published ? "Visto" : "Mensaje publicado")}>{published ? "Está bien" : "Dejar pasar"}</Button>,
        ),
      );
    }
    case "appeal":
      return <AppealDecision measure={item.measure} now={now} head={head} hidden={taken} busy={busy} onDecide={(decision) => void solve({ type: "appeal_decide", caseId: item.measure.id, at: stamp(), ...decision }, "Respuesta enviada")}>{children}</AppealDecision>;
  }
}

function AppealDecision({ measure, now, head, hidden, busy, onDecide, children }: {
  measure: MeasureCase; now: number; head: ReactNode; hidden: boolean; busy: boolean;
  onDecide: (decision: { outcome: AppealOutcome; reply: string; reduced: { kind: MeasureKind; expiresAt: string | null } | null }) => void;
  children: (body: ReactNode, footer: ReactNode) => ReactNode;
}) {
  const [outcome, setOutcome] = useState<AppealOutcome | null>(null), [reply, setReply] = useState("");
  const options = (["warn", "mute", "kick", "ban"] as const)
    .flatMap((kind) => (lengths(kind).length ? lengths(kind).map(({ hours, name }) => ({ kind, hours, name: `${measureInfo[kind].name}, ${name.toLowerCase()}` })) : [{ kind, hours: 0, name: measureInfo[kind].name }]))
    .filter((option) => isMilder(measure, { kind: option.kind, expiresAt: endFrom(option.kind, option.hours, now) }));
  const [choice, setChoice] = useState(0), reduced = options[choice];
  const outcomes = (["upheld", "reduced", "lifted"] as const).filter((item) => item !== "reduced" || options.length > 0);
  return children(
    <>
      {head}
      <View style={{ gap: 6 }}>
        <T variant="caption" tone="muted">{[measureInfo[measure.kind].name, measure.ruleTitle, endText(measure, now)].filter(Boolean).join(" · ")}</T>
        <T variant="callout">{measure.reason}</T>
        {!!measure.content?.excerpt && <Quote lines={5}>{measure.content.excerpt}</Quote>}
      </View>
      <Notice icon="reply">{measure.appeal!.text}</Notice>
      {!hidden && (
        <>
          <Segmented label="Qué decides" value={outcome ?? ("" as AppealOutcome)} onChange={setOutcome} options={outcomes.map((value) => ({ value, label: outcomeInfo[value].name }))} />
          {outcome === "reduced" && <Wrap>{options.map((option, index) => <Chip key={option.name} selected={index === choice} onPress={() => setChoice(index)}>{option.name}</Chip>)}</Wrap>}
          {outcome === "lifted" && <T variant="caption" tone="muted">Recupera todo: lo que publicó, el acceso y sus roles.</T>}
          {!!outcome && <Field label="Tu respuesta" hint="La leerá, sin saber quién la escribe." value={reply} onChangeText={setReply} maxLength={500} multiline counter />}
        </>
      )}
    </>,
    hidden ? undefined : (
      <Button full loading={busy} disabled={!outcome || !reply.trim()} onPress={() => onDecide({ outcome: outcome!, reply: reply.trim(), reduced: outcome === "reduced" ? { kind: reduced.kind, expiresAt: endFrom(reduced.kind, reduced.hours, Date.now()) } : null })}>
        {outcome ? "Responder" : "Elige una respuesta"}
      </Button>
    ),
  );
}
