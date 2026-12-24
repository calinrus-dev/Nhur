import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { isPictureRef, parseDice, type Block } from "@nhur/domain";
import { readRef, type RefKind } from "@nhur/blocks";
import { Contents, documentSections } from "@/blocks/renderer/block-renderer";
import { markIcons, noticeLook, noticeTones, SeparatorMark, separatorLooks } from "@/blocks/renderer/marks";
import { RefCard } from "@/blocks/renderer/references";
import { Countdown, ProgressBlock } from "@/blocks/renderer/widgets";
import { Avatar, Button, Chip, ColorPicker, Empty, Icon, Picture, Press, Row, SearchField, Sheet, Slider, T, useTheme } from "@/ui";
import { BlockOptions } from "./block-options";
import { blockAt, pageBlocks, useCompose, useComposer } from "./composer";
import { DateSheet } from "./date-sheet";
import { textOf } from "./document";
import { EditorSheet } from "./editor-sheet";
import { useReferences } from "./find-references";
import { BlockField, DropArea, usePicker } from "./media-blocks";
import { PageInput } from "./page-input";
import { usePlainText } from "./written-blocks";

export function TocBlock() {
  const composer = useComposer();
  // Joined, so writing anything that is not a title does not draw it again.
  const titles = useCompose((s) => JSON.stringify(documentSections(pageBlocks(s))));
  const sections = JSON.parse(titles) as ReturnType<typeof documentSections>;
  return sections.length ? <Contents sections={sections} onPick={(id) => composer.setState({ reveal: { id } })} /> : (
    <DropArea icon="scrollText" title="Índice" body="Aparecerá cuando añadas una Sección o una Subsección" onPress={() => composer.addKind("section")} />
  );
}

export function RefBlock({ block, kind }: { block: Block; kind: "page" | "mask" }) {
  const composer = useComposer(), { id, props } = block, target = textOf(props.ref), [choosing, setChoosing] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {readRef(target) ? <RefCard target={target} title={textOf(props.title)} onPress={() => composer.enterField(id, null)} />
        : <DropArea icon={kind === "mask" ? "mask" : "book"} title={kind === "mask" ? "Elegir una Máscara" : "Elegir una Entrada o una página de wiki"} body="Se verá como una tarjeta que lleva hasta allí" onPress={() => setChoosing(true)} />}
      {!!readRef(target) && <BlockOptions id={id}><Chip icon="refresh" onPress={() => setChoosing(true)}>Cambiar</Chip></BlockOptions>}
      <RefPicker open={choosing} kinds={kind === "mask" ? ["mask"] : ["entry", "wiki"]} title={kind === "mask" ? "Máscaras" : "Entradas y wiki"} onClose={() => setChoosing(false)} onPick={(ref, title) => composer.patch(id, { ref, title: title.slice(0, 240) })} />
    </View>
  );
}
function RefPicker({ open, kinds, title, onClose, onPick }: { open: boolean; kinds: RefKind[]; title: string; onClose: () => void; onPick: (ref: string, title: string) => void }) {
  return <EditorSheet open={open} onClose={onClose} title={title} size="tall">{open && <RefList kinds={kinds} onPick={(ref, name) => { onClose(); onPick(ref, name); }} />}</EditorSheet>;
}
function RefList({ kinds, onPick }: { kinds: RefKind[]; onPick: (ref: string, title: string) => void }) {
  const theme = useTheme(), spaceId = useCompose((s) => s.draft.spaceId);
  const [query, setQuery] = useState(""), found = useReferences(query, kinds, spaceId, 40);
  return (
    <>
      <SearchField value={query} onChangeText={setQuery} placeholder="Buscar por título" />
      {found.length ? (
        <View style={{ marginHorizontal: -8 }}>
          {found.map((item) => (
            <Row
              key={item.ref}
              icon={item.icon}
              left={item.person ? <Avatar name={item.title} picture={item.picture} color={item.color} size={42} /> : item.picture ? <Picture source={item.picture} style={{ width: 42, height: 42, borderRadius: theme.radius.sm }} /> : undefined}
              title={item.title}
              subtitle={item.detail}
              right={null}
              onPress={() => onPick(item.ref, item.title)}
            />
          ))}
        </View>
      ) : <Empty icon="search" title="No hay nada así" body={query ? "Prueba con otra palabra." : "Cuando haya algo que enlazar, saldrá aquí."} />}
    </>
  );
}

/** Name of a piece, written in its place. */
function LabelField({ block, label, placeholder, max }: { block: Block; label: string; placeholder: string; max: number }) {
  const composer = useComposer(), style = usePlainText(16, "semibold"), { id, props } = block;
  return <PageInput field={`${id}:label`} block={id} label={label} placeholder={placeholder} value={textOf(props.label)} maxLength={max} textStyle={style} style={{ flex: 1 }} onChangeText={(value) => composer.patch(id, { label: value.replace(/\n/g, " ") }, `label:${id}`)} onEnter={() => composer.continueBelow(id)} />;
}
const common = ["1d20", "2d6", "1d100", "4d6", "1d6"];
export function DiceEditor({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), { id, props } = block, formula = textOf(props.formula), parsed = parseDice(formula);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 12, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
        <View style={{ width: 46, height: 46, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent }}><Icon name="dice" size={24} color={theme.onAccent} /></View>
        <LabelField block={block} label="Para qué es la tirada" placeholder="¿Qué se tira?" max={80} />
        <T variant="label" weight="semibold" tone="accent">{formula}</T>
      </View>
      <BlockOptions id={id}>{common.map((item) => <Chip key={item} selected={formula === item} onPress={() => composer.patch(id, { formula: item })}>{item}</Chip>)}</BlockOptions>
      <Tools id={id}>
        <BlockField block={id} field={`${id}:formula`} label="Tirada" hint="Dados, caras y lo que se suma: 2d6+3." error={"problem" in parsed ? parsed.problem : undefined} value={formula} maxLength={20} autoCapitalize="none" autoCorrect={false} onChangeText={(next) => composer.patch(id, { formula: next.trim() }, `formula:${id}`)} />
      </Tools>
    </View>
  );
}
/** Fields that would be in the way while the block is not being touched. */
function Tools({ id, children }: { id: string; children: ReactNode }) {
  return useCompose((s) => s.active === id && !s.picked.length) ? <View style={{ gap: 10 }}>{children}</View> : null;
}
const number = (text: string) => Number(text.replace(",", ".").replace(/[^\d.]/g, "")) || 0;
export function ProgressEditor({ block }: { block: Block }) {
  const composer = useComposer(), { id, props } = block, value = Number(props.value), max = Number(props.max);
  const top = Math.max(1, max);
  return (
    <View style={{ gap: 10 }}>
      <ProgressBlock label={textOf(props.label)} value={value} max={max} unit={textOf(props.unit)} />
      <Tools id={id}>
        <LabelField block={block} label="Nombre del progreso" placeholder="¿Qué avanza?" max={120} />
        <Slider label="Llevas" min={0} max={top} step={top > 20 ? Math.max(1, Math.round(top / 100)) : top <= 2 ? 0.1 : 1} value={Math.min(value, top)} format={(now) => now.toLocaleString("es-ES")} onChange={(next) => composer.patch(id, { value: next }, `value:${id}`)} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <NumberField id={id} name="max" label="Meta" value={max} onChange={(next) => next >= 1 && composer.patch(id, { max: Math.min(1_000_000, next), value: Math.min(value, next) }, `max:${id}`)} />
          <BlockField block={id} field={`${id}:unit`} label="Unidad" placeholder="páginas" value={textOf(props.unit)} maxLength={12} onChangeText={(unit) => composer.patch(id, { unit }, `unit:${id}`)} style={{ flex: 1 }} />
        </View>
      </Tools>
    </View>
  );
}
function NumberField({ id, name, label, value, onChange }: { id: string; name: string; label: string; value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return <BlockField block={id} field={`${id}:${name}`} label={label} inputMode="decimal" value={text ?? String(value)} onChangeText={(next) => { setText(next); onChange(number(next)); }} onBlur={() => setText(null)} style={{ flex: 1 }} />;
}
export function CountdownEditor({ block }: { block: Block }) {
  const composer = useComposer(), { id, props } = block, at = textOf(props.at), [choosing, setChoosing] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {at ? <Countdown at={at} label={textOf(props.label)} done={textOf(props.done)} /> : <DropArea icon="timer" title="Elegir la fecha" body="La cuenta atrás se actualiza sola" onPress={() => setChoosing(true)} />}
      <Tools id={id}>
        <LabelField block={block} label="Qué se espera" placeholder="¿Qué se espera?" max={120} />
        {!!at && <Button size="sm" variant="glass" icon="calendar" onPress={() => setChoosing(true)}>Cambiar la fecha</Button>}
        <BlockField block={id} field={`${id}:done`} label="Al llegar" placeholder="¡Ya está aquí!" value={textOf(props.done)} maxLength={120} onChangeText={(done) => composer.patch(id, { done }, `done:${id}`)} />
      </Tools>
      <DateSheet open={choosing} time title="Fecha de la cuenta atrás" value={at ? new Date(at) : null} onClose={() => setChoosing(false)} onPick={(date) => date && composer.patch(id, { at: date.toISOString() })} />
    </View>
  );
}

export function SeparatorBlock({ block }: { block: Block }) {
  const composer = useComposer(), { id, props } = block, look = textOf(props.look) || "gem";
  return (
    <View>
      <SeparatorMark look={props.look} />
      <BlockOptions id={id} label="Estilo del separador">
        {separatorLooks.map((item) => <Chip key={item.value} selected={look === item.value} onPress={() => composer.patch(id, { look: item.value === "gem" ? undefined : item.value })}>{item.label}</Chip>)}
      </BlockOptions>
    </View>
  );
}
const quoteLooks = [{ value: undefined, label: "Con línea" }, { value: "card", label: "Tarjeta" }, { value: "big", label: "Grande" }];
export function QuoteOptions({ block }: { block: Block }) {
  const composer = useComposer(), { pick, busy } = usePicker(), { id, props } = block, picture = isPictureRef(props.picture);
  return (
    <BlockOptions id={id} label="Estilo de la cita">
      {quoteLooks.map((item) => <Chip key={item.label} selected={props.look === item.value} onPress={() => composer.patch(id, { look: item.value })}>{item.label}</Chip>)}
      <Chip icon={picture ? "close" : "user"} onPress={() => picture ? composer.patch(id, { picture: undefined }) : !busy && void pick(1).then(([source]) => source && composer.patch(id, { picture: source }))}>{picture ? "Quitar el retrato" : "Retrato"}</Chip>
    </BlockOptions>
  );
}

/** Icon and colour of a notice. */
export function NoticeSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const theme = useTheme(), composer = useComposer(), props = useCompose((s) => blockAt(s, id)?.props);
  const look = noticeLook(theme, props ?? {}), [custom, setCustom] = useState(false);
  const save = (next: Record<string, unknown>) => id && composer.patch(id, next, `notice:${id}`);
  return (
    <Sheet open={!!id} onClose={onClose} title="Aviso">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {noticeTones.map((tone) => <Chip key={tone.label} icon={tone.icon} selected={props?.tone === tone.value && !props?.tint} onPress={() => save({ tone: tone.value, tint: undefined, icon: undefined })}>{tone.label}</Chip>)}
        <Chip icon="palette" selected={!!props?.tint} onPress={() => setCustom(!custom)}>Otro color</Chip>
      </View>
      {custom && <ColorPicker label="Color del aviso" value={look.color} onChange={(tint) => save({ tint })} />}
      <IconGrid value={look.icon} color={look.ink} onChange={(icon) => save({ icon })} />
    </Sheet>
  );
}
export function IconGrid({ value, color, onChange }: { value: string; color?: string; onChange: (icon: (typeof markIcons)[number]) => void }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
      {markIcons.map((icon) => (
        <Press key={icon} label={`Icono ${icon}`} selected={value === icon} haptic="select" onPress={() => onChange(icon)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.sm, backgroundColor: value === icon ? theme.washStrong : "transparent" }}>
          <Icon name={icon} size={21} color={value === icon ? (color ?? theme.accentInk) : theme.inkMuted} />
        </Press>
      ))}
    </View>
  );
}
