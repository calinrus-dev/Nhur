import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  packSummary, plainPieces, planPieces, previewIds, spaceLimits, startPacks, themePresets,
  type Pack, type PackPlan, type PieceContents, type PlainPiece, type PlanStep, type PlanTarget,
} from "@nhur/domain";
import { landed } from "@/features/packs/land";
import { PackCard } from "@/features/packs/parts";
import { useMissingAreas, usePlanRunner } from "@/features/packs/run-plan";
import { findPack } from "@/features/packs/sheets";
import { StepRow } from "@/features/packs/use-sheet";
import { pieceIcons, useOwnPacks } from "@/features/packs/use-pieces";
import { useSocialStatus, useSocialStore } from "@/features/social/social-context";
import {
  Button, Card, celebrate, Chip, Field, Glass, Icon, Notice, routes, Row, Screen, ScreenHeader, Section, T, useTheme, useWide,
} from "@/ui";
import type { SpaceDraft } from "./draft";
import { CategoryField, LanguageField, PictureField, RulesField, TagsField } from "./fields";
import { PresetGrid, ReadingNotice } from "./studio-look";
import { VisibilityField } from "./studio-screen";
import { SpacePreview } from "./theme-preview";

interface Plan extends Omit<SpaceDraft, "home" | "levels"> { pack: Pack; /** What the pack brings besides what is edited here. */ pieces: PlainPiece[]; details: PieceContents["details"]; skip: string[] }
const standard = themePresets.find((preset) => preset.id === "aurora") ?? themePresets[0];
const plainDetails: PieceContents["details"] = { description: "Un sitio nuevo, todavía por contar.", category: "Otros", art: "world", rules: [], tags: [], levels: [] };
function planFor(pack: Pack): Omit<Plan, "name" | "visibility"> {
  const pieces = plainPieces(landed(pack.pieces, false));
  const find = <K extends PlainPiece["kind"]>(kind: K) => pieces.find((piece) => piece.kind === kind)?.content as PieceContents[K] | undefined;
  const details = find("details") ?? plainDetails, home = find("home");
  return {
    pack, pieces, details, skip: [], description: "", category: details.category, rules: details.rules, tags: details.tags,
    theme: { ...standard.theme, ...find("theme")?.theme }, tagline: home?.tagline ?? "", cover: home?.cover ?? pack.cover, avatar: null, language: "es",
  };
}
/** The pack with what the person has changed. */
function piecesOf({ pieces, details, description, category, rules, tags, theme }: Plan): PlainPiece[] {
  return [
    { kind: "details", name: "Normas", content: { ...details, category, tags, description: description.trim() || details.description, rules: rules.map((rule) => rule.trim()).filter(Boolean) } },
    { kind: "theme", name: "Aspecto", content: { theme } },
    ...pieces.filter((piece) => piece.kind !== "details" && piece.kind !== "theme"),
  ];
}
const targetOf = ({ name, visibility, cover, avatar, tagline, language }: Plan): PlanTarget => ({
  create: { name: name.trim() || "Tu Entorno", visibility, presentation: { cover, avatar, tagline: tagline.trim(), language } },
});

export function CreateSpaceScreen() {
  const { ready } = useSocialStatus(), { pack = "" } = useLocalSearchParams<{ pack?: string }>();
  if (!ready) return <Screen title="Nuevo Entorno" header={<ScreenHeader title="Nuevo Entorno" fallback={routes.spaces()} />} />;
  return <Creator key={pack} first={pack} />;
}
/** A name, a starting point and it is done. Everything else already has a value and can wait. */
function Creator({ first }: { first: string }) {
  const router = useRouter(), store = useSocialStore(), run = usePlanRunner(), without = useMissingAreas(), own = useOwnPacks();
  const [plan, setPlan] = useState<Plan>(() => ({ ...planFor(findPack(store.getState().packs, first) ?? startPacks()[0]), name: "", visibility: "public" }));
  const [phase, setPhase] = useState<"editing" | "creating" | "incomplete">("editing"), [error, setError] = useState(""), [left, setLeft] = useState<{ spaceId: string; steps: PlanStep[] } | null>(null);
  const edit = (change: Partial<Plan>) => {
    setPlan((current) => ({ ...current, ...change }));
    setError("");
  };
  const finish = async (steps: PlanStep[], spaceId: string) => {
    setPhase("creating");
    const { missing, reason } = await run(steps, spaceId);
    setError(reason);
    // The Space itself was refused, so there is nothing half made.
    if (missing[0]?.operations[0]?.type === "create_space") return setPhase("editing");
    if (missing.length) {
      setLeft({ spaceId, steps: missing });
      return setPhase("incomplete");
    }
    celebrate();
    router.replace(routes.space(spaceId));
  };
  const create = () => {
    if (!plan.name.trim()) return setError("Ponle un nombre y ya está.");
    const drawn = planPieces(store.getState(), piecesOf(plan), targetOf(plan), { newId: randomUUID, at: new Date().toISOString(), skip: plan.skip, without });
    if (!drawn.ok) return setError(drawn.error.message);
    void finish(drawn.value.steps.filter((step) => !step.skipped && !step.problem), drawn.value.spaceId);
  };
  if (left && phase !== "editing")
    return (
      <Screen title="Entorno creado" theme={plan.theme} header={<ScreenHeader title={plan.name} back={false} />}>
        <Notice tone="success">{`${plan.name.trim()} ya existe y es tuyo.`}</Notice>
        <Section title="Falta por preparar" subtitle={error}>
          <Card padded={false} style={{ gap: 0, padding: 4 }}>{left.steps.map((step) => <Row key={step.id} icon={pieceIcons[step.kind]} title={step.label} />)}</Card>
        </Section>
        <Button full icon="refresh" loading={phase === "creating"} onPress={() => void finish(left.steps, left.spaceId)}>Completar lo que falta</Button>
        <Button full variant="glass" onPress={() => router.replace(routes.space(left.spaceId))}>Entrar así y terminarlo después</Button>
      </Screen>
    );
  return (
    <Screen
      title="Nuevo Entorno"
      theme={plan.theme}
      header={<ScreenHeader title="Nuevo Entorno" fallback={routes.spaces()} />}
      footer={<CreateBar error={error} busy={phase === "creating"} onPress={create} />}
    >
      <Field accessibilityLabel="Nombre del Entorno" autoFocus={!first} value={plan.name} placeholder="¿Cómo se llama?" counter maxLength={spaceLimits.name} returnKeyType="done" onSubmitEditing={create} onChangeText={(name) => edit({ name })} />
      <Section title="Empieza con" subtitle="Canales, roles, normas y aspecto ya puestos. Todo se puede cambiar.">
        <PackGrid packs={[...own.toReversed(), ...startPacks()]} selected={plan.pack.id} onPick={(pack) => edit(planFor(pack))} />
      </Section>
      <Card padded={false} style={{ padding: 4 }}>
        <Row icon="archive" title="Traerlo de una copia" subtitle="Un Entorno que guardaste, de aquí o de otra instalación" onPress={() => router.push(routes.import())} />
      </Card>
      <VisibilityField value={plan.visibility} onChange={(visibility) => edit({ visibility })} />
      <Tuning plan={plan} edit={edit} without={without} />
    </Screen>
  );
}
function CreateBar({ error, busy, onPress }: { error: string; busy: boolean; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Glass overlay radius={0} style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12 }}>
      <View style={{ width: "100%", maxWidth: 728, alignSelf: "center", gap: 10 }}>
        {!!error && <T variant="callout" tone="danger" accessibilityLiveRegion="polite">{error}</T>}
        <Button full size="lg" icon="sparkles" loading={busy} onPress={onPress}>Crear Entorno</Button>
      </View>
    </Glass>
  );
}
const FIRST = 6;
function PackGrid({ packs, selected, onPick }: { packs: Pack[]; selected: string; onPick: (pack: Pack) => void }) {
  const wide = useWide(), [all, setAll] = useState(() => packs.findIndex((pack) => pack.id === selected) >= FIRST);
  return (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -5 }}>
        {packs.slice(0, all ? undefined : FIRST).map((pack) => <View key={pack.id} style={{ width: wide ? "33.33%" : "50%", padding: 5 }}><PackCard pack={pack} selected={pack.id === selected} onPress={() => onPick(pack)} /></View>)}
      </View>
      {!all && packs.length > FIRST && <Button full variant="glass" onPress={() => setAll(true)}>Ver más puntos de partida</Button>}
    </>
  );
}

const SHORT = 6;
function Tuning({ plan, edit, without }: { plan: Plan; edit: (change: Partial<Plan>) => void; without: ReturnType<typeof useMissingAreas> }) {
  const theme = useTheme(), [open, setOpen] = useState(false), [all, setAll] = useState(false);
  const look = (change: Partial<Plan["theme"]>) => edit({ theme: { ...plan.theme, ...change } });
  return (
    <>
      <Card padded={false} style={{ padding: 4 }}>
        <Row icon="sliders" title="Afinar antes de crear" subtitle={packSummary(plan.pieces)} right={<Icon name={open ? "chevronUp" : "chevronDown"} size={18} color={theme.inkFaint} />} onPress={() => setOpen(!open)} />
      </Card>
      {open && (
        <>
          <SpacePreview compact name={plan.name} tagline={plan.tagline} cover={plan.cover} avatar={plan.avatar} theme={plan.theme} />
          <ReadingNotice theme={plan.theme} onChange={look} />
          <PresetGrid theme={plan.theme} onChange={look} limit={all ? undefined : SHORT} />
          {!all && <Chip icon="palette" style={{ alignSelf: "flex-start" }} onPress={() => setAll(true)}>{`Ver los ${themePresets.length} aspectos`}</Chip>}
          <Field label="Lema" value={plan.tagline} placeholder="Una frase que lo cuente" counter maxLength={spaceLimits.tagline} onChangeText={(tagline) => edit({ tagline })} />
          <Field label="Descripción" value={plan.description} placeholder={plan.details.description} hint="Si la dejas vacía usaremos la del ejemplo." multiline counter maxLength={spaceLimits.description} onChangeText={(description) => edit({ description })} />
          <PictureField label="Portada" value={plan.cover} none="Solo color" aspect={[16, 9]} onChange={(cover) => edit({ cover })} />
          <PictureField label="Icono" value={plan.avatar} none="Automático" aspect={[1, 1]} onChange={(avatar) => edit({ avatar })} />
          <CategoryField value={plan.category} onChange={(category) => edit({ category })} />
          <LanguageField value={plan.language} onChange={(language) => edit({ language })} />
          <TagsField value={plan.tags} onChange={(tags) => edit({ tags })} />
          <RulesField value={plan.rules} onChange={(rules) => edit({ rules })} />
          <Contents plan={plan} edit={edit} without={without} />
        </>
      )}
    </>
  );
}
/** Everything that will be created, to leave out what is not wanted. */
function Contents({ plan, edit, without }: { plan: Plan; edit: (change: Partial<Plan>) => void; without: ReturnType<typeof useMissingAreas> }) {
  const store = useSocialStore(), [start] = useState(() => ({ state: store.getState(), at: new Date().toISOString() }));
  const drawn = planPieces(start.state, piecesOf(plan), targetOf(plan), { newId: previewIds(), at: start.at, skip: plan.skip, without });
  if (!drawn.ok) return <Notice tone="warning">{drawn.error.message}</Notice>;
  const optional = (step: PackPlan["steps"][number]) => step.kind !== "create" && step.kind !== "theme" && step.kind !== "details";
  return (
    <Section title="Qué se crea">
      <Card padded={false} style={{ gap: 0, padding: 4 }}>
        {drawn.value.steps.filter(optional).map((step) => <StepRow key={step.id} step={step} alone={false} onToggle={() => edit({ skip: plan.skip.includes(step.id) ? plan.skip.filter((id) => id !== step.id) : [...plan.skip, step.id] })} />)}
      </Card>
    </Section>
  );
}
