import { useState, type ComponentType, type ReactNode } from "react";
import { View } from "react-native";
import type { Block } from "@nhur/domain";
import { COLUMN_LIMIT, TAB_LIMIT } from "@nhur/blocks";
import { columnShares, ColumnRow, FoldMark, TabBar } from "@/blocks/renderer/containers";
import { Chip, Icon, IconButton, Press, Slider, T, useTheme } from "@/ui";
import { BlockOptions } from "./block-options";
import { isInside, useCompose, useComposer } from "./composer";
import { createBlock, makePane, textOf } from "./document";
import { FileBlock, ImageBlock, LinkBlock, VideoBlock } from "./media-blocks";
import { PageInput } from "./page-input";
import { TextBlock, usePlainText } from "./written-blocks";

/** Draws the list of blocks inside another. It comes from outside because those blocks can hold more. */
export type Inside = ComponentType<{ parent: Block; placeholder?: string }>;
interface HolderProps { block: Block; Inside: Inside }

/** Title of a block that opens. Enter goes on to what it holds. */
function TitleField({ block, label, placeholder, max }: { block: Block; label: string; placeholder: string; max: number }) {
  const composer = useComposer(), style = usePlainText(16, "semibold"), { id } = block, title = textOf(block.props.title);
  return (
    <PageInput
      field={`${id}:title`}
      block={id}
      label={label}
      placeholder={placeholder}
      value={title}
      maxLength={max}
      textStyle={style}
      style={{ flex: 1 }}
      onChangeText={(value) => composer.patch(id, { title: value.replace(/\n/g, " ") }, `title:${id}`)}
      onEnter={() => composer.step(`${id}:title`, 1)}
      onEraseStart={() => composer.convert(id, "text")}
    />
  );
}
export function ToggleBlock({ block, Inside }: HolderProps) {
  const theme = useTheme(), composer = useComposer(), { id, props } = block;
  const [open, setOpen] = useState(true);
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 40 }}>
        <Press label={open ? "Plegar" : "Desplegar"} expanded={open} haptic="select" hitSlop={8} onPress={() => setOpen(!open)} style={{ width: 28, height: 36, alignItems: "center", justifyContent: "center" }}><FoldMark open={open} /></Press>
        <TitleField block={block} label="Título del desplegable" placeholder="Desplegable" max={240} />
      </View>
      {open && <View style={{ marginLeft: 13, paddingLeft: 6, borderLeftWidth: 1.5, borderLeftColor: theme.line }}><Inside parent={block} placeholder="Lo que se verá al abrirlo" /></View>}
      <BlockOptions id={id}>
        <Chip icon="eye" selected={props.open === true} onPress={() => composer.patch(id, { open: props.open !== true })}>Empieza abierto</Chip>
      </BlockOptions>
    </View>
  );
}
export function SpoilerBlock({ block, Inside }: HolderProps) {
  const theme = useTheme();
  return (
    <View style={{ borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 14, backgroundColor: theme.wash }}>
        <Icon name="eyeOff" size={18} color={theme.accentInk} />
        <TitleField block={block} label="Aviso del texto oculto" placeholder="Contenido oculto" max={120} />
      </View>
      <View style={{ padding: 8 }}><Inside parent={block} placeholder="Solo lo verá quien quiera abrirlo" /></View>
    </View>
  );
}
export function GroupBlock({ block, Inside }: HolderProps) {
  const theme = useTheme();
  return (
    <View style={{ padding: 8, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
      {block.children.length ? <Inside parent={block} /> : <T variant="caption" tone="muted" style={{ padding: 8 }}>Este bloque se hizo con una versión más nueva de Nhur. Se guarda tal como está.</T>}
    </View>
  );
}

export function TabsBlock({ block, Inside }: HolderProps) {
  const theme = useTheme(), composer = useComposer(), name = usePlainText(15, "semibold"), { id, children } = block;
  const [chosen, setChosen] = useState(0), at = Math.min(chosen, children.length - 1), pane = children[at];
  const save = (panes: Block[], next: number) => {
    composer.change(id, (now) => ({ ...now, children: panes }));
    setChosen(next);
  };
  const shift = (by: 1 | -1) => {
    const panes = [...children];
    panes.splice(at + by, 0, ...panes.splice(at, 1));
    save(panes, at + by);
  };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill, overflow: "hidden" }}>
        <TabBar titles={children.map((child) => textOf(child.props.title))} value={at} onChange={(index) => { setChosen(index); composer.enterField(id, null); }}>
          {children.length < TAB_LIMIT && <IconButton icon="plus" label="Añadir pestaña" size="sm" color={theme.inkMuted} style={{ alignSelf: "center" }} onPress={() => { composer.enterField(id, null); save([...children, makePane("")], children.length); }} />}
        </TabBar>
        <View style={{ padding: 8 }}><Inside key={pane.id} parent={pane} placeholder="Contenido de la pestaña" /></View>
      </View>
      <TabTools id={id}>
        <PageInput field={`${pane.id}:title`} block={id} label="Nombre de la pestaña" placeholder="Nombre de la pestaña" value={textOf(pane.props.title)} maxLength={60} textStyle={name} style={{ flex: 1, paddingVertical: 8 }} onChangeText={(title) => composer.patch(pane.id, { title: title.replace(/\n/g, " ") }, `title:${pane.id}`)} onEnter={() => composer.step(`${pane.id}:title`, 1)} />
        <IconButton icon="back" size="sm" label="Mover la pestaña antes" disabled={!at} onPress={() => shift(-1)} />
        <IconButton icon="forward" size="sm" label="Mover la pestaña después" disabled={at === children.length - 1} onPress={() => shift(1)} />
        <IconButton icon="trash" size="sm" label="Quitar la pestaña" disabled={children.length === 1} onPress={() => save(children.filter((child) => child !== pane), Math.max(0, at - 1))} />
      </TabTools>
    </View>
  );
}
function TabTools({ id, children }: { id: string; children: ReactNode }) {
  const active = useCompose((s) => s.active === id);
  return active ? <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 10 }}>{children}</View> : null;
}

const splits: { label: string; widths?: number[] }[] = [{ label: "Iguales" }, { label: "Primera ancha", widths: [65, 35] }, { label: "Segunda ancha", widths: [35, 65] }];
export function ColumnsBlock({ block, Inside }: HolderProps) {
  const theme = useTheme(), composer = useComposer(), inside = useCompose((s) => isInside(s, block.id) && !s.picked.length), { id, children, props } = block;
  const [tuning, setTuning] = useState(false);
  const shares = columnShares(block), two = children.length === 2;
  const resize = (panes: Block[]) => composer.change(id, (now) => ({ ...now, props: { ...now.props, widths: undefined }, children: panes }));
  return (
    <View style={{ gap: 8 }}>
      <ColumnRow block={block}>
        {(pane, index) => (
          <View style={{ borderRadius: theme.radius.sm, borderWidth: 1, borderStyle: "dashed", borderColor: inside ? theme.line : "transparent" }}>
            <Inside parent={pane} placeholder={`Columna ${index + 1}`} />
          </View>
        )}
      </ColumnRow>
      {inside && (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {children.length < COLUMN_LIMIT && <Chip icon="plus" onPress={() => resize([...children, makePane()])}>Columna</Chip>}
            {/* What the last one had goes to the one before it. */}
            {children.length > 2 && <Chip icon="minus" onPress={() => resize([...children.slice(0, -2), { ...children[children.length - 2], children: [...children[children.length - 2].children, ...children[children.length - 1].children] }])}>Columna</Chip>}
            {two && splits.map((split) => <Chip key={split.label} selected={JSON.stringify(props.widths) === JSON.stringify(split.widths)} onPress={() => composer.patch(id, { widths: split.widths })}>{split.label}</Chip>)}
            {two && <Chip icon="sliders" selected={tuning} onPress={() => setTuning(!tuning)}>Ajustar</Chip>}
          </View>
          {two && tuning && <Slider label="Ancho de la primera" min={20} max={80} step={5} value={Math.round(shares[0] * 100)} format={(value) => `${value} %`} onChange={(value) => composer.patch(id, { widths: [value, 100 - value] }, `widths:${id}`)} />}
        </>
      )}
    </View>
  );
}

const lockable = [
  { kind: "text", label: "Texto" }, { kind: "image", label: "Imagen" }, { kind: "video", label: "Vídeo" }, { kind: "link", label: "Enlace" }, { kind: "file", label: "Archivo" },
] as const;
export function LockedBlockEditor({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), inside = useCompose((s) => isInside(s, block.id));
  const { id, props } = block, child = block.children[0];
  return (
    <View style={{ gap: 14, padding: 16, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.washStrong, backgroundColor: theme.wash }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Icon name="lock" size={19} color={theme.accentInk} />
        <TitleField block={block} label="Título del contenido extra" placeholder="Contenido extra" max={120} />
        <T variant="label" tone="accent">{Number(props.price)} LX</T>
      </View>
      {inside && (
        <>
          <Slider label="Precio" min={5} max={100} step={5} value={Number(props.price)} format={(value) => `${value} LX`} onChange={(price) => composer.patch(id, { price }, `price:${id}`)} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {lockable.map(({ kind, label }) => (
              <Chip key={kind} selected={child.type === kind} onPress={() => child.type !== kind && composer.change(id, (now) => ({ ...now, children: [createBlock(kind)] }))}>{label}</Chip>
            ))}
          </View>
        </>
      )}
      {child.type === "text" ? <TextBlock block={child} fixed placeholder="Lo que se verá al desbloquear" />
        : child.type === "image" ? <ImageBlock block={child} />
        : child.type === "video" ? <VideoBlock block={child} />
        : child.type === "file" ? <FileBlock block={child} />
        : <LinkBlock block={child} />}
    </View>
  );
}

const goals = [50, 100, 250, 500, 1000];
export function DonationBlockEditor({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), title = usePlainText(18, "semibold"), { id, props } = block;
  return (
    <View style={{ gap: 12, padding: 16, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
      <PageInput field={`${id}:title`} block={id} label="Motivo del apoyo" placeholder="¿Para qué es el apoyo?" value={textOf(props.title)} maxLength={120} textStyle={title} onChangeText={(value) => composer.patch(id, { title: value }, `title:${id}`)} onEnter={() => composer.continueBelow(id)} />
      <T variant="caption" tone="muted">Meta</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {goals.map((goal) => <Chip key={goal} selected={props.goal === goal} onPress={() => composer.patch(id, { goal })}>{`${goal} LX`}</Chip>)}
      </View>
    </View>
  );
}
