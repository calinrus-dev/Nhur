import { useState, type ReactNode } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { EntryTextStyle } from "@nhur/blocks";
import { Button, Chip, ColorPicker, Glass, Icon, IconButton, KeyboardGlow, Press, ScrollRow, Sheet, T, useTheme } from "@/ui";
import { openCopySheet } from "@/features/packs";
import { blocksSource } from "@/features/packs/own-blocks";
import { useKeyboard } from "@/ui/keyboard";
import { kindInfo } from "./block-kinds";
import { blockAt, useCompose, useComposer } from "./composer";
import { kindOf } from "./document";
import { aligns, backToText, paintText, readFormat, setLook, toggleMark, type Align, type Format, type MarkKey } from "./format";
import { copyPicked } from "./keys";
import { keepCursor, Suggestions, useMenuBesideText } from "./suggest";

const web = Platform.OS === "web";
const marks: { key: MarkKey; label: string }[] = [
  { key: "bold", label: "Negrita" }, { key: "italic", label: "Cursiva" }, { key: "underline", label: "Subrayado" }, { key: "strike", label: "Tachado" }, { key: "code", label: "Código" },
];
const styles: { value: EntryTextStyle; label: string }[] = [
  { value: "paragraph", label: "Párrafo" }, { value: "lead", label: "Entradilla" }, { value: "section", label: "Sección" }, { value: "subsection", label: "Subsección" }, { value: "caption", label: "Pie de texto" },
];
const fonts: { value: string; label: string }[] = [
  { value: "", label: "Letra de la página" }, { value: "outfit", label: "Outfit" }, { value: "serif", label: "Con remates" }, { value: "mono", label: "Máquina" }, { value: "system", label: "Sistema" },
];
const alignNames: Record<Align, string> = { left: "a la izquierda", center: "al centro", right: "a la derecha", justify: "a los dos lados" };

type Panel = "style" | "color" | null;
export function Toolbar({ onAdd, onLink, onPaint }: { onAdd: () => void; onLink: () => void; onPaint: () => void }) {
  const theme = useTheme(), insets = useSafeAreaInsets(), composer = useComposer(), beside = useMenuBesideText();
  const { height, progress } = useKeyboard();
  const [panel, setPanel] = useState<Panel>(null), [picking, setPicking] = useState(false);
  const format = useCompose(readFormat);
  const { active, kind, undo, redo, picked } = useCompose((s) => {
    const block = blockAt(s, s.active);
    return { active: block?.id ?? null, kind: block ? kindOf(block) : null, undo: s.past.length > 0, redo: s.future.length > 0, picked: s.picked.length };
  });
  const open = format ? panel : null;
  // The bar leaves the safe area behind when it rides on the keyboard.
  const ride = useAnimatedStyle(() => ({ transform: [{ translateY: Math.min(0, height.get() + insets.bottom * progress.get()) }] }));
  const toggle = (next: Panel) => setPanel(open === next ? null : next);
  return (
    <Animated.View pointerEvents="box-none" style={ride}>
      <KeyboardGlow height={220} />
      <View pointerEvents="box-none" style={{ alignItems: "center", gap: 8, paddingHorizontal: 10, paddingBottom: insets.bottom + 8 }} {...keepCursor}>
        {!beside && <Suggestions />}
        {open === "style" && format ? <StylePanel format={format} /> : open === "color" && format ? <ColorPanel format={format} onMore={() => setPicking(true)} /> : null}
        <Glass overlay radius={theme.radius.xl} style={{ maxWidth: 620, width: "100%", flexDirection: "row", alignItems: "center", minHeight: 52, padding: 5 }}>
          {picked > 0 ? <PickedBar count={picked} onPaint={onPaint} /> : (
            <>
              <IconButton icon="plus" label="Añadir bloque" variant="primary" onPress={() => { setPanel(null); onAdd(); }} />
              <View style={{ flex: 1, minWidth: 0, marginHorizontal: 4 }}>
                {format ? (
                  <ScrollRow label="Formato" bleed={0} gap={0}>
                    {format.isText && <IconButton icon="type" label="Estilo de texto" selected={open === "style"} onPress={() => toggle("style")} />}
                    {marks.map(({ key, label }) => <IconButton key={key} icon={key} label={label} selected={format[key]} haptic="select" onPress={() => toggleMark(composer, key)} />)}
                    <IconButton icon="link" label="Enlace" selected={!!format.link} onPress={onLink} />
                    <Press label="Color" selected={open === "color"} onPress={() => toggle("color")} style={s.tool}>
                      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: theme.ink, backgroundColor: format.color ?? theme.ink }} />
                    </Press>
                    {format.isText && (
                      <Press label={`Alineado ${alignNames[format.align]}`} hint="Cambia la alineación" haptic="select" onPress={() => setLook(composer, { align: aligns[(aligns.indexOf(format.align) + 1) % aligns.length] })} style={s.tool}>
                        <AlignGlyph align={format.align} color={theme.ink} />
                      </Press>
                    )}
                    {active && <IconButton icon="more" label="Acciones del bloque" onPress={() => composer.openPanel("menu", active)} />}
                  </ScrollRow>
                ) : active && kind ? (
                  <ScrollRow label="Bloque" bleed={0} gap={0}>
                    <Chip icon={kindInfo[kind].icon} onPress={() => composer.openPanel("menu", active)} style={{ alignSelf: "center", marginHorizontal: 4 }}>{kindInfo[kind].label}</Chip>
                    <IconButton icon="up" label="Subir bloque" haptic="select" onPress={() => composer.nudge(active, -1)} />
                    <IconButton icon="down" label="Bajar bloque" haptic="select" onPress={() => composer.nudge(active, 1)} />
                    <IconButton icon="trash" label="Eliminar bloque" onPress={() => composer.remove(active)} />
                  </ScrollRow>
                ) : <T variant="callout" tone="muted" style={{ paddingHorizontal: 8 }} numberOfLines={1}>Imágenes, listas, tablas…</T>}
              </View>
              <IconButton icon="undo" label="Deshacer" disabled={!undo} onPress={composer.undo} />
              <IconButton icon="redo" label="Rehacer" disabled={!redo} onPress={composer.redo} />
              {!web && !!active && <IconButton icon="chevronDown" label="Ocultar el teclado" onPress={() => Keyboard.dismiss()} />}
            </>
          )}
        </Glass>
      </View>
      <Sheet open={picking} onClose={() => { setPicking(false); backToText(composer); }} title="Color del texto">
        {picking && <ColorPicker label="Color del texto" value={format?.color ?? theme.accent} onChange={(color) => paintText(composer, color)} />}
      </Sheet>
    </Animated.View>
  );
}
/** What can be done with several blocks at once. */
function PickedBar({ count, onPaint }: { count: number; onPaint: () => void }) {
  const composer = useComposer();
  return (
    <>
      <IconButton icon="close" label="Dejar de elegir" onPress={() => composer.pick([])} />
      <T variant="label" weight="semibold" numberOfLines={1} accessibilityLiveRegion="polite" style={{ paddingHorizontal: 4 }}>{count}</T>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ScrollRow label="Acciones de los bloques elegidos" bleed={0} gap={0}>
          <IconButton icon="up" label="Subir" haptic="select" onPress={() => composer.movePicked(-1)} />
          <IconButton icon="down" label="Bajar" haptic="select" onPress={() => composer.movePicked(1)} />
          <IconButton icon="palette" label="Convertir y colorear" onPress={onPaint} />
          <IconButton icon="layers" label="Guardar en un desplegable" onPress={() => composer.foldPicked()} />
          <IconButton icon="copy" label="Copiar" onPress={() => void copyPicked(composer)} />
          <IconButton icon="bookmark" label="Guardar como plantilla o añadir a un pack" onPress={() => openCopySheet(blocksSource(composer.pickedBlocks(), composer.getState().draft.spaceId))} />
          <IconButton icon="plus" label="Duplicar" onPress={() => composer.duplicatePicked()} />
          <IconButton icon="checkAll" label="Elegir todos" onPress={() => composer.pick(composer.getState().order)} />
        </ScrollRow>
      </View>
      <IconButton icon="trash" label="Eliminar los elegidos" onPress={() => composer.removePicked()} />
    </>
  );
}

function PanelBox({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <Animated.View entering={theme.motion ? FadeInDown.duration(160) : undefined} exiting={theme.motion ? FadeOutDown.duration(120) : undefined} style={{ width: "100%", maxWidth: 620 }}>
      <Glass overlay radius={theme.radius.lg} style={{ padding: 12, gap: 10, overflow: "hidden" }}>{children}</Glass>
    </Animated.View>
  );
}
function StylePanel({ format }: { format: Format }) {
  const composer = useComposer();
  return (
    <PanelBox>
      <ScrollRow label="Estilo" bleed={12}>
        {styles.map((item) => <Chip key={item.value} selected={format.textStyle === item.value} onPress={() => setLook(composer, { textStyle: item.value })}>{item.label}</Chip>)}
      </ScrollRow>
      <ScrollRow label="Letra" bleed={12}>
        {fonts.map((item) => <Chip key={item.value} selected={format.font === item.value} onPress={() => setLook(composer, { font: item.value || null })}>{item.label}</Chip>)}
      </ScrollRow>
    </PanelBox>
  );
}

const palette = ["#F87171", "#FB923C", "#FACC15", "#4ADE80", "#2DD4BF", "#38BDF8", "#818CF8", "#C084FC", "#F472B6"];
/** Row of colours with a way of having none. */
export function Swatches({ value, label, colors = palette, onChange, onMore }: { value?: string; label: string; colors?: string[]; onChange: (color: string | undefined) => void; onMore?: () => void }) {
  const theme = useTheme(), current = value?.toUpperCase();
  return (
    <ScrollRow label={label} bleed={12}>
      <Press label="Sin color" selected={!current} haptic="select" onPress={() => onChange(undefined)} style={[s.swatch, { borderColor: current ? theme.line : theme.ink }]}>
        <Icon name="ban" size={18} color={theme.inkMuted} />
      </Press>
      {[...new Set([theme.accent, theme.accentAlt, ...colors].map((color) => color.toUpperCase()))].map((color) => (
        <Press key={color} label={`Usar ${color}`} selected={current === color} haptic="select" onPress={() => onChange(color)} style={[s.swatch, { backgroundColor: color, borderColor: current === color ? theme.ink : "rgba(0, 0, 0, 0.12)" }]} />
      ))}
      {onMore && <Button size="sm" variant="ghost" icon="palette" onPress={onMore}>Otro</Button>}
    </ScrollRow>
  );
}
function ColorPanel({ format, onMore }: { format: Format; onMore: () => void }) {
  const composer = useComposer();
  return <PanelBox><Swatches label="Color del texto" value={format.color} onChange={(color) => paintText(composer, color)} onMore={() => { Keyboard.dismiss(); onMore(); }} /></PanelBox>;
}

const widths: Record<Align, number[]> = { left: [18, 11, 15], center: [18, 10, 14], right: [18, 11, 15], justify: [18, 18, 18] };
function AlignGlyph({ align, color }: { align: Align; color: string }) {
  return (
    <View style={{ width: 18, gap: 4, alignItems: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start" }}>
      {widths[align].map((width, index) => <View key={index} style={{ width, height: 2, borderRadius: 1, backgroundColor: color }} />)}
    </View>
  );
}
const s = StyleSheet.create({
  tool: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
