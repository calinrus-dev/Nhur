import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import {
  bindingQuorum, canApplyProposal, canPropose, governanceOf, hasSpacePermission, isProposalOpen, proposalLimits, turnout, voteError, willBind,
  type Proposal, type ProposalChange, type SocialSpace,
} from "@nhur/domain";
import { useMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { useContentQuery } from "@/features/content/derived";
import { useSocialSelector } from "@/features/social/social-context";
import { useNow } from "@/hooks/use-now";
import { Badge, Button, Card, Chip, confirm, Empty, Field, IconButton, Notice, Progress, Row, Section, Segmented, Sheet, Switch, T, type IconName } from "@/ui";
import { DAY, longDate } from "./labels";
import { Choice, stamp, useAct, Wrap } from "./parts";
import { PeoplePicker } from "./people-picker";
import { useCharter } from "./queries";

const kinds: Record<ProposalChange["kind"], { name: string; icon: IconName }> = {
  rule: { name: "Norma", icon: "book" }, channel: { name: "Canal", icon: "hash" }, role: { name: "Rol", icon: "crown" }, other: { name: "Otra", icon: "poll" },
};
const people = (count: number) => `${count} ${count === 1 ? "persona" : "personas"}`;

export function Votes({ space }: { space: SocialSpace }) {
  const now = useNow(false), [creating, setCreating] = useState(false);
  const proposals = useContentQuery(`proposals:${space.id}`, (s) => [s.proposals], (s) => (s.proposals ?? []).filter((item) => item.spaceId === space.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  const allowed = useSocialSelector((s) => canPropose(s, space)), { votes } = useSocialSelector((s) => governanceOf(s, space.id));
  const open = proposals.filter((item) => isProposalOpen(item, now)), closed = proposals.filter((item) => !isProposalOpen(item, now));
  const mine = useOwnerId(), busy = open.some((item) => item.authorId === mine);
  if (!votes.on && !proposals.length) return <Empty icon="poll" title="Sin votaciones" body="Este Entorno no las usa por ahora." />;
  return (
    <>
      <T variant="callout" tone="muted">{votes.binding ? "Lo que gana se hace." : "Sirven de consejo: lo que gana lo aplica después el equipo."}</T>
      {allowed && !busy && <Button icon="plus" onPress={() => setCreating(true)}>Proponer una votación</Button>}
      {!allowed && votes.on && votes.level !== null && <T variant="caption" tone="muted">{`Puedes proponer desde el nivel ${votes.level} de este Entorno.`}</T>}
      {open.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} now={now} />)}
      {!open.length && <T variant="callout" tone="muted">No hay ninguna abierta.</T>}
      {closed.length > 0 && <Section title="Terminadas">{closed.map((proposal) => <ProposalCard key={proposal.id} proposal={proposal} now={now} />)}</Section>}
      <NewVote key={String(creating)} space={space} open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function ChangeText({ change, spaceId }: { change: ProposalChange; spaceId: string }) {
  const space = useSpace(spaceId), person = useMember(change.kind === "role" ? change.userId : "", spaceId), charter = useCharter(spaceId);
  if (change.kind === "other") return null;
  const before = change.kind === "rule" ? charter?.rules.find((rule) => rule.id === change.replaces)?.title : undefined;
  const text = change.kind === "rule" ? `${before ? `Cambia la norma «${before}» por` : "Añade la norma"} «${change.rule.title}»${change.rule.detail ? `. ${change.rule.detail}` : ""}`
    : change.kind === "channel" ? `Abre el Canal «${change.name}»${change.description ? `. ${change.description}` : ""}`
      : `Da el rol «${space?.presentation?.roles.find((role) => role.id === change.roleId)?.name ?? "retirado"}» a ${person.name}`;
  return <Notice icon={kinds[change.kind].icon}>{text}</Notice>;
}
export function ProposalCard({ proposal, now }: { proposal: Proposal; now: number }) {
  const act = useAct(), me = useOwnerId(), open = isProposalOpen(proposal, now);
  const chosen = useSocialSelector((s) => s.proposalBallots?.find((ballot) => ballot.proposalId === proposal.id && ballot.userId === me)?.option);
  const problem = useSocialSelector((s) => (open ? voteError(s, proposal, now) : null)), applicable = useSocialSelector((s) => canApplyProposal(s, proposal));
  const manages = useSocialSelector((s) => {
    const space = s.spaces.find((item) => item.id === proposal.spaceId);
    return !!space && hasSpacePermission(s, space, "manage_space");
  });
  const total = turnout(proposal), { result } = proposal;
  // Seeing how it goes before voting would push the vote.
  const visible = !open || chosen !== undefined;
  const left = Math.max(1, Math.ceil((Date.parse(proposal.closesAt) - now) / DAY));
  const verdict = proposal.withdrawnAt ? "Se retiró antes de terminar."
    : !result ? null
      : result.winner !== null ? `Gana «${proposal.options[result.winner]}»${result.appliedAt ? ". Ya está hecho" : ""}.`
        : result.reason === "tie" ? "Empate: todo sigue igual." : `Han votado ${people(total)} y hacían falta ${proposal.quorum}. Todo sigue igual.`;
  async function withdraw() {
    if (await confirm({ title: "¿Retirar la votación?", body: "Se cierra sin resultado.", action: "Retirar", danger: true })) await act({ type: "proposal_withdraw", proposalId: proposal.id, at: stamp() });
  }
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
        <Badge icon={kinds[proposal.change.kind].icon}>{kinds[proposal.change.kind].name}</Badge>
        {proposal.change.kind !== "other" && <Badge>{proposal.binding ? "Se aplica sola" : "Consejo"}</Badge>}
        <T variant="caption" tone="muted" style={{ flex: 1 }}>{open ? `Queda${left === 1 ? " 1 día" : `n ${left} días`}` : longDate(proposal.closesAt)}</T>
        {open && (proposal.authorId === me || manages) && <IconButton size="sm" icon="close" label="Retirar la votación" onPress={() => void withdraw()} />}
      </View>
      <View style={{ gap: 3 }}>
        <T variant="heading">{proposal.title}</T>
        <T variant="caption" tone="muted">{`Lo propone ${proposal.authorName}`}</T>
      </View>
      {!!proposal.detail && <T variant="callout">{proposal.detail}</T>}
      <ChangeText change={proposal.change} spaceId={proposal.spaceId} />
      <View accessibilityRole={open ? "radiogroup" : undefined} style={{ gap: 8 }}>
        {proposal.options.map((option, index) => (
          <View key={option} style={{ gap: 5 }}>
            {open ? (
              <Choice title={option} selected={chosen === index} disabled={!!problem} badge={visible ? String(proposal.tally[index]) : undefined} onPress={() => void act({ type: "proposal_vote", proposalId: proposal.id, option: index, at: stamp() }, chosen === undefined ? "Voto guardado. Puedes cambiarlo hasta el final." : undefined)} />
            ) : (
              <View style={{ flexDirection: "row", gap: 10 }}>
                <T variant="label" weight={result?.winner === index ? "semibold" : "regular"} style={{ flex: 1 }}>{option}</T>
                <T variant="label" tone="muted">{proposal.tally[index]}</T>
              </View>
            )}
            {visible && total > 0 && <Progress ratio={proposal.tally[index] / total} height={5} label={`${option}: ${proposal.tally[index]} de ${total} votos`} />}
          </View>
        ))}
      </View>
      {open && <T variant="caption" tone="muted">{problem ?? `Han votado ${people(total)}. Cuenta a partir de ${proposal.quorum}. Tu voto es secreto.`}</T>}
      {!!verdict && <T variant="label">{verdict}</T>}
      {!open && !result && !proposal.withdrawnAt && <Button size="sm" onPress={() => void act({ type: "proposal_close", proposalId: proposal.id, at: stamp() })}>Ver el resultado</Button>}
      {applicable && <Button size="sm" icon="check" onPress={() => void act({ type: "proposal_apply", proposalId: proposal.id, at: stamp() }, "Hecho")}>Aplicar lo que ha ganado</Button>}
    </Card>
  );
}

const days = [1, 3, 7, 14], quorums = [3, 5, 10, 25, 50];
function NewVote({ space, open, onClose }: { space: SocialSpace; open: boolean; onClose: () => void }) {
  const act = useAct(), charter = useCharter(space.id);
  const [ids] = useState(() => ({ proposal: randomUUID(), channel: randomUUID(), rule: randomUUID() }));
  const [kind, setKind] = useState<ProposalChange["kind"]>("rule"), [title, setTitle] = useState(""), [detail, setDetail] = useState("");
  const [name, setName] = useState(""), [about, setAbout] = useState(""), [replaces, setReplaces] = useState<string | null>(null);
  const [roleId, setRoleId] = useState(""), [person, setPerson] = useState({ id: "", name: "" });
  const [options, setOptions] = useState(["Sí", "No"]), [length, setLength] = useState(3), [quorum, setQuorum] = useState((space.memberCount ?? 0) > 200 ? 10 : 3);
  const [busy, setBusy] = useState(false);
  const roles = space.presentation?.roles ?? [], role = roles.find((item) => item.id === roleId);
  const change: ProposalChange = kind === "rule" ? { kind, rule: { id: ids.rule, title: name.trim(), detail: about.trim() }, replaces }
    : kind === "channel" ? { kind, channelId: ids.channel, name: name.trim(), description: about.trim() } : kind === "role" ? { kind, roleId, userId: person.id } : { kind };
  const suggested = kind === "rule" ? (name.trim() && `${replaces ? "Cambiar una norma" : "Nueva norma"}: ${name.trim()}`) : kind === "channel" ? (name.trim() && `Abrir el Canal ${name.trim()}`) : kind === "role" ? (role && person.id && `${role.name} para ${person.name}`) : "";
  const headline = (kind === "other" ? title.trim() : suggested || "").slice(0, proposalLimits.title);
  const binding = useSocialSelector((s) => willBind(s, space, change));
  async function send() {
    setBusy(true);
    const now = Date.now(), at = new Date(now).toISOString();
    const done = await act({
      type: "proposal_open", at,
      proposal: { id: ids.proposal, spaceId: space.id, title: headline, detail: detail.trim(), options: kind === "other" ? options.map((option) => option.trim()).filter(Boolean) : ["Sí", "No"], change, closesAt: new Date(now + length * DAY).toISOString(), quorum },
    }, "Votación abierta");
    setBusy(false);
    if (done) onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} size="tall" title="Proponer una votación" subtitle={space.name} footer={<Button full loading={busy} disabled={!headline} onPress={() => void send()}>Abrir la votación</Button>}>
      <Segmented label="Sobre qué" value={kind} onChange={(next) => { setKind(next); setName(""); setAbout(""); setReplaces(null); }} options={(Object.keys(kinds) as ProposalChange["kind"][]).map((value) => ({ value, label: kinds[value].name, icon: kinds[value].icon }))} />
      {kind === "rule" && !!charter?.rules.length && (
        <Wrap>
          <Chip selected={replaces === null} onPress={() => setReplaces(null)}>Norma nueva</Chip>
          {charter.rules.map((rule) => <Chip key={rule.id} selected={replaces === rule.id} onPress={() => { setReplaces(rule.id); setName(rule.title); setAbout(rule.detail); }}>{`Cambiar «${rule.title.slice(0, 24)}${rule.title.length > 24 ? "…" : ""}»`}</Chip>)}
        </Wrap>
      )}
      {(kind === "rule" || kind === "channel") && (
        <>
          <Field label={kind === "rule" ? "La norma, en una frase" : "Nombre del Canal"} value={name} onChangeText={setName} maxLength={kind === "rule" ? 80 : 60} />
          <Field label={kind === "rule" ? "Explicación" : "De qué se habla"} value={about} onChangeText={setAbout} maxLength={240} multiline />
        </>
      )}
      {kind === "role" && (
        <>
          <Wrap>{roles.map((item) => <Chip key={item.id} selected={roleId === item.id} onPress={() => setRoleId(item.id)}>{item.name}</Chip>)}</Wrap>
          {!roles.length && <T variant="callout" tone="muted">Este Entorno aún no tiene roles.</T>}
          {!!role && <PeoplePicker spaceId={space.id} value={[person.id]} onPick={(id, chosen) => setPerson({ id, name: chosen })} order={(ids) => ids.filter((id) => !role.memberIds.includes(id))} />}
        </>
      )}
      {kind === "other" && (
        <>
          <Field label="Pregunta" value={title} onChangeText={setTitle} maxLength={proposalLimits.title} counter />
          {options.map((option, index) => (
            <Field key={index} accessibilityLabel={`Opción ${index + 1}`} placeholder={`Opción ${index + 1}`} value={option} maxLength={proposalLimits.option} onChangeText={(text) => setOptions(options.map((item, at) => (at === index ? text : item)))} right={options.length > 2 ? <IconButton size="sm" icon="close" label={`Quitar la opción ${index + 1}`} onPress={() => setOptions(options.filter((_, at) => at !== index))} /> : undefined} />
          ))}
          {options.length < proposalLimits.options && <Button size="sm" variant="glass" icon="plus" onPress={() => setOptions([...options, ""])}>Añadir opción</Button>}
        </>
      )}
      <Field label="Por qué lo propones (opcional)" value={detail} onChangeText={setDetail} maxLength={proposalLimits.detail} multiline />
      <T variant="label" tone="muted">Cuánto dura</T>
      <Wrap>{days.map((value) => <Chip key={value} selected={length === value} onPress={() => setLength(value)}>{value === 1 ? "1 día" : `${value} días`}</Chip>)}</Wrap>
      <T variant="label" tone="muted">Votos mínimos para que cuente</T>
      <Wrap>{quorums.map((value) => <Chip key={value} selected={quorum === value} onPress={() => setQuorum(value)}>{String(value)}</Chip>)}</Wrap>
      {kind !== "other" && <T variant="caption" tone="muted">{binding ? `Si gana el sí, se aplica sola al terminar. Por eso hacen falta al menos ${bindingQuorum(space)} votos.` : kind === "role" && role?.permissions?.length ? "Este rol tiene permisos, así que lo confirmará el equipo." : "Si gana el sí, el equipo decidirá si lo aplica."}</T>}
    </Sheet>
  );
}

/** How the Space is governed: who reads the log and what the votes are worth. */
export function GovernanceSettingsSheet({ space, open, onClose }: { space: SocialSpace; open: boolean; onClose: () => void }) {
  const act = useAct(), me = useOwnerId(), settings = useSocialSelector((s) => governanceOf(s, space.id)), { votes } = settings;
  const save = (change: Partial<typeof settings>) => void act({ type: "governance_save", spaceId: space.id, settings: { log: settings.log, votes: { on: votes.on, binding: votes.binding, roleIds: votes.roleIds, level: votes.level }, ...change } });
  const saveVotes = (change: Partial<typeof votes>) => save({ votes: { on: votes.on, binding: votes.binding, roleIds: votes.roleIds, level: votes.level, ...change } });
  const roles = space.presentation?.roles ?? [];
  return (
    <Sheet open={open} onClose={onClose} title="Cómo se gobierna" subtitle={space.name}>
      <Row icon="history" title="Registro a la vista" subtitle="Los miembros ven las medidas y la norma, sin nombres." right={<Switch label="Registro a la vista" value={settings.log === "members"} onChange={(on) => save({ log: on ? "members" : "team" })} />} />
      <Row icon="poll" title="Votaciones" subtitle="El Entorno puede decidir cosas entre todos." right={<Switch label="Votaciones" value={votes.on} onChange={(on) => saveVotes({ on })} />} />
      {votes.on && (
        <>
          <Row icon="gavel" title="Lo que gana se hace solo" subtitle={space.ownerId === me ? "Si no, es un consejo para el equipo. Un rol con permisos siempre lo confirma alguien." : "Lo decide la propiedad."} right={<Switch label="Lo que gana se hace solo" disabled={space.ownerId !== me} value={votes.binding} onChange={(binding) => saveVotes({ binding })} />} />
          <T variant="label" tone="muted">Quién puede proponer, además del equipo</T>
          <Wrap>
            <Chip selected={votes.level === null} onPress={() => saveVotes({ level: null })}>Nadie por nivel</Chip>
            {[1, 3, 5, 10].map((level) => <Chip key={level} selected={votes.level === level} onPress={() => saveVotes({ level })}>{level === 1 ? "Cualquiera" : `Nivel ${level} o más`}</Chip>)}
          </Wrap>
          {roles.length > 0 && <Wrap>{roles.map((role) => <Chip key={role.id} icon="crown" selected={votes.roleIds.includes(role.id)} onPress={() => saveVotes({ roleIds: votes.roleIds.includes(role.id) ? votes.roleIds.filter((id) => id !== role.id) : [...votes.roleIds.filter((id) => roles.some((item) => item.id === id)), role.id] })}>{role.name}</Chip>)}</Wrap>}
        </>
      )}
    </Sheet>
  );
}
