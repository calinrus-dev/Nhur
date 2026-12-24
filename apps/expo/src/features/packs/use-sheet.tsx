import { useState } from "react";
import { View } from "react-native";
import type { Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import {
  hasSpacePermission, permissionNames, plainPieces, planPieces, previewIds, replacingSteps, type PackPlan, type PlanStep, type SocialSpace, type SocialState,
} from "@nhur/domain";
import { useSpace } from "@/data/social/selectors";
import { useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { Button, Icon, Notice, Press, routes, Row, Sheet, SpaceIcon, Switch, T, toast, useTheme } from "@/ui";
import { landed } from "./land";
import { Note } from "./parts";
import { useMissingAreas, usePlanRunner } from "./run-plan";
import type { PlaceTarget, UseRequest } from "./sheets";
import { pieceIcons } from "./use-pieces";

/** Spaces where this person can add something besides pages of the wiki. */
const runs = (state: SocialState, space: SocialSpace) =>
  state.memberships.includes(space.id) && (["manage_space", "manage_channels", "manage_roles"] as const).some((permission) => hasSpacePermission(state, space, permission));

/** What the pieces would add to a place, to choose and to accept. Nothing changes until then. */
export function UseSheet(props: UseRequest & { open: boolean; onClose: () => void }) {
  const [target, setTarget] = useState(props.target ?? null);
  // Only texts: they go to the library and there is no Space to ask for.
  const onlyTexts = plainPieces(props.pieces).every((piece) => piece.kind === "blocks" || piece.kind === "entry");
  if (!target && !onlyTexts) return <PlaceSheet {...props} onPick={(spaceId) => setTarget({ spaceId })} />;
  return <PlanSheet key={target?.spaceId} {...props} target={target ?? { spaceId: "" }} />;
}
function PlaceSheet({ open, onClose, title, pieces, packId, onPick }: UseRequest & { open: boolean; onClose: () => void; onPick: (spaceId: string) => void }) {
  const router = useRouter(), hasWiki = plainPieces(pieces).some((piece) => piece.kind === "wiki" || (piece.kind === "mask" && piece.content.look));
  const spaces = useSocialSelector((s) => s.spaces.filter((space) => (hasWiki ? s.memberships.includes(space.id) : runs(s, space))));
  return (
    <Sheet open={open} onClose={onClose} title="¿Dónde lo usas?" subtitle={title}>
      <View style={{ marginHorizontal: -8 }}>
        {!!packId && <Row icon="sparkles" title="En un Entorno nuevo" subtitle="Le pones nombre y ya está hecho" onPress={() => { onClose(); router.push(`/space-new?pack=${encodeURIComponent(packId)}` as Href); }} />}
        {spaces.map((space) => <Row key={space.id} left={<SpaceIcon space={space} size={38} />} title={space.name} onPress={() => onPick(space.id)} />)}
      </View>
      {spaces.length === 0 && <T variant="callout" tone="muted">{packId ? "Para añadirlo a un Entorno que ya existe tienes que llevarlo tú." : "Esto se añade a un Entorno que lleves tú, y todavía no hay ninguno."}</T>}
    </Sheet>
  );
}

const doable = (plan: PackPlan) => plan.steps.filter((step) => !step.skipped && !step.problem);
function PlanSheet({ open, onClose, title, pieces, target, fromSpaceId, brought = false }: UseRequest & { open: boolean; onClose: () => void; target: PlaceTarget }) {
  const router = useRouter(), store = useSocialStore(), run = usePlanRunner(), without = useMissingAreas(), space = useSpace(target.spaceId);
  const ready = landed(pieces, fromSpaceId === target.spaceId);
  const draw = (state: SocialState, options: { newId: () => string; at: string; skip: string[]; team: boolean }) =>
    planPieces(state, ready, target, { newId: options.newId, at: options.at, skip: options.skip, teamPermissions: options.team, without });
  const [start] = useState(() => ({ state: store.getState(), at: new Date().toISOString() }));
  const [skip, setSkip] = useState<string[]>(() => {
    const first = draw(start.state, { newId: previewIds(), at: start.at, skip: [], team: false });
    // Alone, replacing is what was asked for. Inside a pack it could go unnoticed.
    return first.ok && first.value.steps.length > 1 ? replacingSteps(first.value) : [];
  });
  const [team, setTeam] = useState(false), [busy, setBusy] = useState(false), [left, setLeft] = useState<{ steps: PlanStep[]; reason: string } | null>(null);
  const drawn = draw(start.state, { newId: previewIds(), at: start.at, skip, team });

  const finish = async (steps: PlanStep[]) => {
    setBusy(true);
    const { missing, reason } = await run(steps, target.spaceId);
    setBusy(false);
    if (missing.length) return setLeft({ steps: missing, reason });
    onClose();
    if (space) toast.success(`Añadido a ${space.name}.`, { label: "Ver", run: () => router.push(routes.space(space.id)) });
    else toast.success("Guardado en tu Biblioteca.");
  };
  if (left)
    return (
      <Sheet open={open} onClose={onClose} title="Falta por añadir" footer={<Button full icon="refresh" loading={busy} onPress={() => void finish(left.steps)}>Reintentar</Button>}>
        <Notice tone="warning">{left.reason}</Notice>
        <View style={{ marginHorizontal: -8 }}>{left.steps.map((step) => <Row key={step.id} icon={pieceIcons[step.kind]} title={step.label} />)}</View>
      </Sheet>
    );
  if (!drawn.ok) return <Sheet open={open} onClose={onClose} title={title}><Notice tone="warning">{drawn.error.message}</Notice></Sheet>;

  const { steps } = drawn.value, chosen = doable(drawn.value), powers = [...new Set(steps.flatMap((step) => step.permissions ?? []))];
  const accept = () => {
    // Someone may have changed the Space while this was open.
    const last = draw(store.getState(), { newId: randomUUID, at: new Date().toISOString(), skip, team });
    if (last.ok) void finish(doable(last.value));
    else toast.error(last.error.message);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle={space ? `Se añade a ${space.name}` : "Va a tu Biblioteca"}
      size={steps.length > 7 ? "tall" : "auto"}
      footer={<Button full loading={busy} disabled={!chosen.length} onPress={accept}>{chosen.length === 1 ? "Añadir" : `Añadir ${chosen.length} cosas`}</Button>}
    >
      {brought && <Note icon="info">Lo ha hecho otra persona. Quita lo que no te interese antes de añadirlo.</Note>}
      {ready.length < pieces.length && <Notice tone="warning">Una parte no se puede leer y no se añadirá.</Notice>}
      <View style={{ gap: 2, marginHorizontal: -8 }}>
        {steps.map((step) => <StepRow key={step.id} step={step} alone={steps.length === 1} onToggle={() => setSkip(skip.includes(step.id) ? skip.filter((id) => id !== step.id) : [...skip, step.id])} />)}
      </View>
      {powers.length > 0 && (
        <View style={{ gap: 6 }}>
          <Row icon="shield" title="Dar también permisos de equipo" subtitle="Sin esto, los roles llegan solo como distintivo" right={<Switch label="Dar también permisos de equipo" value={team} onChange={setTeam} />} />
          <Notice tone={team ? "warning" : "info"}>{`${team ? "Quien reciba estos roles podrá" : "Estos roles pedían poder"} ${powers.map((permission) => permissionNames[permission]).join(", ")}.`}</Notice>
        </View>
      )}
    </Sheet>
  );
}
export function StepRow({ step, alone, onToggle }: { step: PlanStep; alone: boolean; onToggle: () => void }) {
  const theme = useTheme(), on = !step.skipped && !step.problem, replaces = step.replaces && `Sustituye ${step.replaces}.`;
  const body = (
    <>
      <Icon name={pieceIcons[step.kind]} size={19} color={on ? theme.accentInk : theme.inkFaint} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <T variant="label" tone={on ? "ink" : "muted"} numberOfLines={1}>{step.label}</T>
        {!!step.detail && <T variant="caption" tone="muted" numberOfLines={2}>{step.detail}</T>}
        {!!replaces && <T variant="caption" tone="warning">{replaces}</T>}
        {!!(step.problem ?? step.warning) && <T variant="caption" tone={step.problem ? "muted" : "warning"}>{step.problem ?? step.warning}</T>}
      </View>
    </>
  );
  const style = { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 13, paddingVertical: 7, paddingHorizontal: 12, borderRadius: theme.radius.md } as const;
  if (alone || step.problem) return <View style={style}>{body}</View>;
  return (
    <Press role="checkbox" label={[step.label, step.detail, replaces, step.warning].filter(Boolean).join(". ")} selected={on} pressScale={0.99} hoverStyle={{ backgroundColor: theme.fill }} onPress={onToggle} style={style}>
      {body}
      <Icon name={on ? "squareCheck" : "square"} size={21} color={on ? theme.accentInk : theme.inkFaint} />
    </Press>
  );
}
