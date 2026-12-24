import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { create } from "zustand";
import {
  archivePeople, collectArchive, estimateArchive, exportPresets, exportRights, optionsFor, presetOf, type ExportOptions, type ExportPreset, type ExportTarget, type SocialState,
} from "@nhur/domain";
import { wholeAccount } from "@/data/social/account-archive";
import { conversationMessages } from "@/data/social/conversations";
import { DateSheet } from "@/features/compose/date-sheet";
import { useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { Button, Chip, confirm, haptics, Notice, Progress, Segmented, Sheet, T, toast } from "@/ui";
import { makeArchive, type ArchiveProgress, type MadeArchive } from "./archive/write";
import { CheckCopy } from "./check-result";
import { useHistoryReader } from "./history";
import { Fold, Lines, many, Toggle, weight } from "./parts";

const useExport = create<{ target: ExportTarget | null; open: boolean; busy: boolean }>(() => ({ target: null, open: false, busy: false }));
/** Opens the one sheet that makes copies, of anything. */
export const openExport = (target: ExportTarget) => useExport.setState({ target, open: true });

export function ExportHost() {
  const { target, open, busy } = useExport();
  const close = async () => {
    if (busy && !(await confirm({ title: "¿Dejar la copia a medias?", body: "Lo que lleva hecho no se guarda.", action: "Dejarla" }))) return;
    useExport.setState({ open: false, busy: false });
  };
  return (
    <Sheet open={open} onClose={() => void close()} title="Guardar una copia" subtitle="Se queda contigo, fuera de Nhur">
      {open && target && <ExportForm key={JSON.stringify(target)} target={target} />}
    </Sheet>
  );
}

const presets: { value: ExportPreset; label: string; detail: string }[] = [
  { value: "all", label: "Todo", detail: "Con imágenes, archivos y todo lo que puedes leer." },
  { value: "mine", label: "Solo lo mío", detail: "Únicamente lo que has escrito tú." },
  { value: "light", label: "Ligero", detail: "Solo los textos. Ocupa muy poco." },
];
const asking = { entries: "Reuniendo tus Entradas", comments: "Reuniendo tus comentarios", masks: "Reuniendo tus Máscaras", wikiPages: "Reuniendo tus páginas", conversations: "Reuniendo tus chats", messages: "Reuniendo tus mensajes" };
type Work = { phase: "choosing" } | { phase: "working"; progress: ArchiveProgress } | { phase: "ready"; made: MadeArchive; saved: boolean };
function ExportForm({ target }: { target: ExportTarget }) {
  const store = useSocialStore(), { demo, online } = useSocialStatus();
  // The copy is of this moment, although others keep writing meanwhile.
  const [state] = useState<SocialState>(() => store.getState());
  const [options, setOptions] = useState<ExportOptions>(exportPresets.all);
  const [work, setWork] = useState<Work>({ phase: "choosing" }), [error, setError] = useState("");
  const control = useRef<AbortController | null>(null), made = useRef<MadeArchive | null>(null);
  const { read, reader } = useHistoryReader();
  useEffect(() => () => {
    control.current?.abort();
    made.current?.file.discard();
    useExport.setState({ busy: false });
  }, []);

  const rights = exportRights(state, target);
  if (!rights.ok) return <Notice tone="warning">{rights.error.message}</Notice>;
  const start = async () => {
    const abort = new AbortController();
    control.current = abort;
    setError("");
    setWork({ phase: "working", progress: { label: "Preparando", ratio: null } });
    useExport.setState({ busy: true });
    try {
      // With an account, this device may have only the latest things. What belongs to a place is read as it is opened.
      const remote = target.kind === "account" && !demo;
      const whole = remote ? await wholeAccount(state, (section) => setWork({ phase: "working", progress: { label: asking[section], ratio: null } }), abort.signal) : null;
      const all = whole?.ok ? whole.value : state;
      const result = whole && !whole.ok ? whole : await makeArchive({
        state: all, target, options, online: online && !demo, signal: abort.signal,
        read: async (id, onCount) => (remote ? { messages: conversationMessages(all, id), complete: true } : read(id, onCount, abort.signal)),
        onProgress: (progress) => setWork({ phase: "working", progress }),
      });
      if (result.ok) {
        made.current = result.value;
        haptics.success();
        setWork({ phase: "ready", made: result.value, saved: false });
      } else {
        if (!abort.signal.aborted) setError(result.error.message);
        setWork({ phase: "choosing" });
      }
    } catch {
      setWork({ phase: "choosing" });
    }
    useExport.setState({ busy: false });
  };

  if (work.phase === "working")
    return (
      <View style={{ gap: 14, paddingVertical: 8 }}>
        {reader}
        <T variant="subheading" numberOfLines={2}>{work.progress.label}</T>
        <Progress ratio={work.progress.ratio ?? 0.04} label="Haciendo la copia" />
        <T variant="caption" tone="muted">No cierres Nhur hasta que termine.</T>
        <Button full variant="glass" onPress={() => control.current?.abort()}>Cancelar</Button>
      </View>
    );
  if (work.phase === "ready") return <Ready made={work.made} saved={work.saved} onSaved={() => setWork({ ...work, saved: true })} />;
  return <Choices state={state} target={target} title={rights.value.title} whole={rights.value.whole} options={options} onChange={setOptions} error={error} onStart={() => void start()} />;
}

function Choices({ state, target, title, whole, options, onChange, error, onStart }: { state: SocialState; target: ExportTarget; title: string; whole: boolean; options: ExportOptions; onChange: (options: ExportOptions) => void; error: string; onStart: () => void }) {
  const shown = optionsFor(target.kind), preset = presetOf({ ...options, from: null, until: null });
  const collected = collectArchive(state, target, options, archivePeople(state, options.names));
  const sources = new Map(collected.ok ? collected.value.conversations.map((item) => [item.source, !!item.mine]) : []);
  const taken = state.messages.filter(({ channelId, authorId }) => sources.has(channelId) && (!sources.get(channelId) || authorId === state.ownerId));
  const size = collected.ok ? estimateArchive(collected.value, taken, options) : 0;
  const set = (patch: Partial<ExportOptions>) => onChange({ ...options, ...patch });
  const offered: { value: ExportPreset | "custom"; label: string }[] = presets.filter((item) => item.value !== "mine" || shown.has("scope"));
  const detail = presets.find((item) => item.value === preset)?.detail ?? "Con lo que has elegido abajo.";
  return (
    <>
      <View style={{ gap: 3 }}>
        <T variant="subheading" numberOfLines={2}>{title}</T>
        {target.kind === "space" && !whole && <T variant="callout" tone="muted">Te llevas lo tuyo y los Canales que lees. El Entorno entero lo guarda quien lo lleva.</T>}
      </View>
      <Segmented
        label="Cuánto guardar"
        options={preset ? offered : [...offered, { value: "custom", label: "A medida" }]}
        value={preset ?? "custom"}
        onChange={(value) => value !== "custom" && onChange({ ...exportPresets[value], from: options.from, until: options.until })}
      />
      <T variant="callout" tone="muted">{detail}</T>
      <Fold title="Elegir qué entra" detail={preset ? undefined : "Has cambiado algo"}>
        <Toggle icon="image" title="Imágenes y archivos" value={options.media} onChange={(media) => set({ media })} />
        <Toggle icon="users" title="Nombres de los demás" detail={options.names === "full" ? undefined : "Van sus iniciales, siempre las mismas"} value={options.names === "full"} onChange={(full) => set({ names: full ? "full" : "initials" })} />
        <Toggle icon="clock" title="Fechas y horas" value={options.dates} onChange={(dates) => set({ dates })} />
        {shown.has("reactions") && <Toggle icon="heart" title="Reacciones" value={options.reactions} onChange={(reactions) => set({ reactions })} />}
        {shown.has("masks") && <Toggle icon="mask" title="Máscaras" value={options.masks} onChange={(masks) => set({ masks })} />}
        {shown.has("drafts") && <Toggle icon="edit" title={target.kind === "account" ? "Borradores y Biblioteca" : "Tus borradores"} value={options.drafts} onChange={(drafts) => set({ drafts })} />}
        {shown.has("from") && <Period options={options} onChange={set} />}
      </Fold>
      <Fold title="Qué no se puede llevar">
        <View style={{ padding: 8 }}><Lines icon="minus" items={collected.ok ? collected.value.leftOut : []} /></View>
      </Fold>
      {!!error && <Notice tone="danger">{error}</Notice>}
      <T variant="caption" tone="muted">{`Ocupará unos ${weight(size)}${sources.size ? ", o más si hay mensajes antiguos por leer" : ""}. Es un archivo .zip que se abre en cualquier ordenador.`}</T>
      <Button full icon="download" onPress={onStart}>Hacer la copia</Button>
    </>
  );
}

const DAY = 86_400_000;
const spans = [{ label: "Siempre", days: 0 }, { label: "Último mes", days: 30 }, { label: "Último año", days: 365 }] as const;
function Period({ options, onChange }: { options: ExportOptions; onChange: (patch: Partial<ExportOptions>) => void }) {
  const [picking, setPicking] = useState<"from" | "until" | null>(null);
  const { from, until } = options, short = (at: string) => new Date(at).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
  const pick = (date: Date | null) => {
    if (!picking) return;
    const at = date && new Date(date.getFullYear(), date.getMonth(), date.getDate() + (picking === "until" ? 1 : 0), 0, 0, 0, picking === "until" ? -1 : 0).toISOString();
    onChange({ [picking]: at });
  };
  return (
    <View style={{ gap: 8, padding: 8 }}>
      <T variant="label" tone="muted">De cuándo</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {spans.map(({ label, days }) => (
          <Chip key={label} selected={!days && !from && !until} onPress={() => onChange({ from: days ? new Date(Date.now() - days * DAY).toISOString() : null, until: null })}>{label}</Chip>
        ))}
        <Chip icon="calendar" selected={!!from} onPress={() => setPicking("from")}>{from ? `Desde ${short(from)}` : "Desde…"}</Chip>
        <Chip icon="calendar" selected={!!until} onPress={() => setPicking("until")}>{until ? `Hasta ${short(until)}` : "Hasta…"}</Chip>
      </View>
      <DateSheet open={!!picking} value={picking && options[picking] ? new Date(options[picking]) : null} title={picking === "until" ? "Hasta qué día" : "Desde qué día"} onClose={() => setPicking(null)} onPick={pick} />
    </View>
  );
}

function Ready({ made, saved, onSaved }: { made: MadeArchive; saved: boolean; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const { file, manifest } = made, { counts } = manifest;
  const save = async () => {
    setBusy(true);
    try {
      if (await file.save()) {
        onSaved();
        toast.success("Copia guardada.");
      }
    } catch {
      toast.error("No se ha podido guardar ahí. Prueba en otro sitio.");
    }
    setBusy(false);
  };
  const inside = [
    counts.messages && many(counts.messages, "mensaje", "mensajes"), counts.entries && many(counts.entries, "Entrada", "Entradas"), counts.wikiPages && many(counts.wikiPages, "página de wiki", "páginas de wiki"),
    counts.masks && many(counts.masks, "Máscara", "Máscaras"), counts.files && many(counts.files, "archivo", "archivos"),
  ].filter((item): item is string => !!item);
  return (
    <>
      <Notice tone="success">{`Lista: ${weight(file.size)}. Dentro, abre para-leer/index.html para leerla.`}</Notice>
      <Lines title="Lleva" icon="check" items={inside} />
      <Button full icon="download" loading={busy} onPress={() => void save()}>{saved ? "Guardarla otra vez" : "Guardar la copia"}</Button>
      <CheckCopy file={file} />
      <Fold title="Qué no lleva"><View style={{ padding: 8 }}><Lines icon="minus" items={manifest.leftOut} /></View></Fold>
      <T variant="caption" tone="muted">Puede tener cosas de otras personas. Cuida con quién la compartes.</T>
    </>
  );
}
