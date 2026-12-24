import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, type Href } from "expo-router";
import { randomUUID } from "expo-crypto";
import {
  filesNamed, importOffer, planItemsImport, planSpaceImport, relinkFiles, type ArchiveContents, type ImportPart, type TransferPlan,
} from "@nhur/domain";
import { useMySpaces } from "@/data/social/selectors";
import { useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { Button, Card, Chip, Empty, Field, Notice, Progress, Screen, ScreenHeader, ScrollRow, Section, Segmented, T, type IconName } from "@/ui";
import { bodyTools } from "./archive/bodies";
import { pickArchive } from "./archive/files";
import { keepFiles, openArchive, type OpenedArchive } from "./archive/read";
import type { PackedFile } from "./archive/zip";
import { CheckCopy } from "./check-result";
import { Lines, many, Toggle, weight } from "./parts";
import { useTransferRunner } from "./run-transfer";
import { PendingTransfer } from "./transfer-sheet";

/** `contents` already points at the names that its files will have on this device. */
interface Copy { file: PackedFile; opened: OpenedArchive; contents: ArchiveContents; found: Map<string, string> }
export function ImportScreen() {
  const [copy, setCopy] = useState<Copy | null>(null), [error, setError] = useState(""), [opening, setOpening] = useState(false);
  const pending = useSocialSelector((s) => !!s.transfers?.length);
  const work = useRef<AbortController | null>(null), held = useRef<PackedFile | null>(null);
  useEffect(() => () => {
    work.current?.abort();
    held.current?.close();
  }, []);
  const open = async (file: PackedFile, signal: AbortSignal) => {
    const opened = await openArchive(file, signal);
    if (!opened.ok) return setError(opened.error.message);
    const { contents } = opened.value, found = new Map(Object.keys(contents.manifest.files).map((id) => [id, `local:${randomUUID()}`]));
    setCopy({ file, opened: opened.value, found, contents: { ...contents, lists: relinkFiles(contents.lists, found) } });
  };
  const choose = async () => {
    setError("");
    const control = new AbortController(), failed = () => {
      if (!control.signal.aborted) setError("No se ha podido abrir el archivo.");
      return null;
    };
    const file = await pickArchive().catch(failed);
    if (!file) return;
    work.current?.abort();
    held.current?.close();
    work.current = control;
    held.current = file;
    setCopy(null);
    setOpening(true);
    await open(file, control.signal).catch(failed);
    setOpening(false);
  };
  return (
    <Screen title="Traer una copia" header={<ScreenHeader title="Traer una copia" fallback={"/export" as Href} />}>
      <PendingTransfer />
      {!!error && <Notice tone="danger">{error}</Notice>}
      {opening && <Notice>Abriendo la copia y mirando que esté bien…</Notice>}
      {copy ? (
        <>
          <Summary copy={copy} />
          {pending ? <Notice>Termina o deja lo que tienes a medias antes de traer otra cosa.</Notice> : <ImportForm key={copy.file.name + copy.file.size} copy={copy} />}
          <Button variant="ghost" onPress={() => void choose()}>Elegir otro archivo</Button>
        </>
      ) : !opening && (
        <Empty icon="upload" title="Elige el archivo .zip" body="Verás qué trae antes de que cambie nada. No se publica nada en nombre de otra persona." action={{ children: "Elegir archivo", icon: "folder", onPress: () => void choose() }} />
      )}
    </Screen>
  );
}
function Summary({ copy }: { copy: Copy }) {
  const { manifest } = copy.contents, { rejected } = copy.opened, { counts } = manifest;
  const inside = [
    counts.channels && many(counts.channels, "Canal", "Canales"), counts.entries && many(counts.entries, "Entrada", "Entradas"), counts.wikiPages && many(counts.wikiPages, "página de wiki", "páginas de wiki"),
    counts.masks && many(counts.masks, "Máscara", "Máscaras"), counts.messages && many(counts.messages, "mensaje", "mensajes"), counts.files && many(counts.files, "archivo", "archivos"),
  ].filter(Boolean).join(" · ");
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <T variant="heading" numberOfLines={2}>{manifest.title}</T>
        <T variant="caption" tone="muted">{`De ${manifest.madeBy.name}, ${new Date(manifest.createdAt).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })} · ${weight(copy.file.size)}`}</T>
        {!!inside && <T variant="callout">{inside}</T>}
      </View>
      {rejected > 0 && <Notice tone="warning">{`${many(rejected, "elemento viene mal escrito y no se puede", "elementos vienen mal escritos y no se pueden")} traer.`}</Notice>}
      <CheckCopy file={copy.file} />
    </Card>
  );
}

const parts: { part: ImportPart; title: string; icon: IconName; place: "space" | "both" }[] = [
  { part: "channels", title: "Canales", icon: "hash", place: "space" }, { part: "roles", title: "Roles", icon: "crown", place: "space" },
  { part: "look", title: "Aspecto e Inicio", icon: "palette", place: "space" }, { part: "rules", title: "Normas", icon: "scrollText", place: "space" },
  { part: "wiki", title: "Wiki", icon: "book", place: "both" }, { part: "entries", title: "Entradas y borradores", icon: "feather", place: "both" }, { part: "masks", title: "Máscaras", icon: "mask", place: "both" },
];
const nowhere = "";
function ImportForm({ copy }: { copy: Copy }) {
  const store = useSocialStore(), { start } = useTransferRunner(), mine = useMySpaces();
  const params = useLocalSearchParams<{ space?: string }>();
  const { space, counts } = importOffer(copy.contents);
  const [mode, setMode] = useState<"space" | "items">(space && !params.space ? "space" : "items");
  const [off, setOff] = useState<ReadonlySet<ImportPart>>(new Set()), [name, setName] = useState(space?.name ?? ""), [visibility, setVisibility] = useState<"public" | "private">("private");
  const [target, setTarget] = useState(params.space && mine.some((item) => item.id === params.space) ? params.space : nowhere);
  const [plan, setPlan] = useState<TransferPlan | null>(null), [error, setError] = useState(""), [saving, setSaving] = useState<number | null>(null);
  const work = useRef<AbortController | null>(null);
  useEffect(() => () => work.current?.abort(), []);
  // Characters of other people do not move into a new Space by themselves.
  const offered = parts.filter(({ part, place }) => counts[part] > 0 && (mode === "items" ? place === "both" : part !== "masks"));
  const edit = (change: () => void) => {
    change();
    setPlan(null);
    setError("");
  };
  const toggle = (part: ImportPart, on: boolean) => edit(() => {
    const next = new Set(off);
    if (on) next.delete(part);
    else next.add(part);
    setOff(next);
  });
  const review = () => {
    const chosen = new Set(offered.map(({ part }) => part).filter((part) => !off.has(part) && (mode === "space" || !!target || part === "entries")));
    const context = { newId: randomUUID, now: new Date().toISOString(), bodies: bodyTools };
    const result = mode === "space"
      ? planSpaceImport(store.getState(), copy.contents, { name, visibility, parts: chosen }, context)
      : planItemsImport(store.getState(), copy.contents, { spaceId: target || null, parts: chosen }, context);
    if (result.ok) setPlan(result.value);
    else setError(result.error.message);
  };
  const apply = async (ready: TransferPlan) => {
    const control = new AbortController();
    work.current = control;
    setSaving(0);
    try {
      const used = new Set(filesNamed(JSON.stringify(ready.steps)));
      const wanted = new Map([...copy.found].filter(([, ref]) => used.has(ref.slice("local:".length))));
      const kept = await keepFiles(store.getState().ownerId, copy.opened, wanted, control.signal, setSaving);
      const started = kept.ok ? await start(ready) : kept;
      if (started.ok) setPlan(null);
      else setError(started.error.message);
    } catch {
      if (!control.signal.aborted) setError("No se han podido guardar las imágenes. Revisa el espacio del dispositivo.");
    }
    setSaving(null);
  };
  if (!space && !offered.length) return <Notice>En esta copia no hay nada que traer. Los mensajes se leen abriendo para-leer/index.html.</Notice>;
  return (
    <Section title="Qué quieres traer">
      {space && <Segmented label="Cómo traerlo" options={[{ value: "space", label: "Entorno nuevo", icon: "spaces" }, { value: "items", label: "Cosas sueltas", icon: "feather" }]} value={mode} onChange={(value) => edit(() => setMode(value))} />}
      {mode === "space" ? (
        <>
          <Field label="Nombre" value={name} maxLength={60} onChangeText={(text) => edit(() => setName(text))} />
          <Segmented label="Quién puede entrar" options={[{ value: "private", label: "Con invitación", icon: "lock" }, { value: "public", label: "Cualquiera", icon: "global" }]} value={visibility} onChange={(value) => edit(() => setVisibility(value))} />
        </>
      ) : (
        <View style={{ gap: 8 }}>
          <T variant="label" tone="muted">Dónde</T>
          <ScrollRow label="Dónde traerlo">
            <Chip selected={!target} onPress={() => edit(() => setTarget(nowhere))}>Solo borradores</Chip>
            {mine.map((item) => <Chip key={item.id} selected={target === item.id} onPress={() => edit(() => setTarget(item.id))}>{item.name}</Chip>)}
          </ScrollRow>
        </View>
      )}
      <Card style={{ padding: 8 }}>
        {offered.map(({ part, title, icon }) => {
          const homeless = mode === "items" && !target && part !== "entries";
          return <Toggle key={part} icon={icon} title={title} detail={homeless ? "Elige antes un Entorno" : part === "look" ? undefined : counts[part].toLocaleString("es-ES")} value={!off.has(part) && !homeless} onChange={(on) => !homeless && toggle(part, on)} />;
        })}
      </Card>
      {!!error && <Notice tone="danger">{error}</Notice>}
      {saving !== null ? (
        <View style={{ gap: 8 }}>
          <T variant="callout" tone="muted">Guardando las imágenes…</T>
          <Progress ratio={saving} label="Imágenes guardadas" />
        </View>
      ) : plan ? (
        <Card style={{ gap: 14 }}>
          <Lines title="Entra" icon="check" items={plan.travels} />
          <Lines title="Se queda fuera" icon="minus" items={plan.stays} />
          <Button full icon="check" onPress={() => void apply(plan)}>{mode === "space" ? "Crear el Entorno" : "Traerlo"}</Button>
        </Card>
      ) : <Button full onPress={review}>Ver qué va a pasar</Button>}
    </Section>
  );
}
