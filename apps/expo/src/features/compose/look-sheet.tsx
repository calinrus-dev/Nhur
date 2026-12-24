import { useState, type ReactNode } from "react";
import { Keyboard, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { isPageBlock, PAGE_EFFECT, pageStyle, type PageStyle } from "@nhur/blocks";
import { themeFonts, type ThemeFont } from "@nhur/domain";
import { pageTheme } from "@/blocks/renderer/page-scope";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { Button, Chip, ColorPicker, Field, IconButton, Press, ScrollRow, Segmented, T, ThemeProvider, toast, useTheme } from "@/ui";
import { useCompose, useComposer } from "./composer";
import { EditorSheet } from "./editor-sheet";

const fontNames: Record<ThemeFont, string> = { outfit: "Outfit", grotesk: "Grotesk", serif: "Lora", fantasy: "Cinzel", pixel: "Pixel", hand: "A mano", mono: "Máquina", system: "Sistema" };
const papers: { name: string; paper?: string; accent?: string }[] = [
  { name: "Del lugar" }, { name: "Papel", paper: "#FAF7F0" }, { name: "Pergamino", paper: "#F0E2C4", accent: "#9A5B13" }, { name: "Noche", paper: "#0B1020", accent: "#7DB2FF" },
  { name: "Tinta", paper: "#0A0A0B", accent: "#E5E5E5" }, { name: "Bosque", paper: "#0E1A14", accent: "#5FD39A" }, { name: "Vino", paper: "#1D0B14", accent: "#FF7FA8" }, { name: "Cielo", paper: "#EAF3FB", accent: "#1F6FB8" },
];
const emojis = ["📜", "📖", "🗺️", "⚔️", "🛡️", "🏰", "🐉", "🔮", "🌙", "☀️", "⭐", "🔥", "🌊", "🌿", "🌸", "🍂", "❄️", "🎭", "🎨", "🎵", "🎮", "🎲", "📷", "💡", "📌", "🏆", "❤️", "👑", "💎", "🐺", "🐱", "🚀"];
const same = (a: PageStyle, b: PageStyle) => (["width", "size", "font", "paper", "accent", "icon"] as const).every((key) => (a[key] ?? "") === (b[key] ?? ""));

/** Look of the whole page: paper, letter, size, width and icon. It can be kept to use it again. */
export function LookSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <EditorSheet open={open} onClose={onClose} title="Aspecto de la página" subtitle="Así la verá quien la lea" size="tall">{open && <LookForm />}</EditorSheet>;
}
function LookForm() {
  const theme = useTheme(), composer = useComposer(), { update } = useSocialActions(), look = useCompose((s) => s.look);
  const saved = useSocialSelector((s) => (s.blockTemplates ?? []).filter((item) => !item.archived && isPageBlock(item.block)));
  const [mixing, setMixing] = useState<"paper" | "accent" | null>(null), [name, setName] = useState<string | null>(null);
  const save = (change: Partial<PageStyle>) => composer.setLook({ ...look, ...change });
  const keep = async () => {
    const title = name?.trim() || "Mi estilo";
    Keyboard.dismiss();
    const block = { id: randomUUID(), type: "effect" as const, props: { effect: PAGE_EFFECT, ...look }, children: [] };
    const result = await update((s) => ({ ...s, blockTemplates: [...(s.blockTemplates ?? []), { id: randomUUID(), title, block, updatedAt: new Date().toISOString() }] }));
    if (!result.ok) return void toast.error(result.error.message);
    setName(null);
    toast.success(`Estilo «${title}» guardado.`);
  };
  const forget = async (id: string) => {
    const result = await update((s) => ({ ...s, blockTemplates: (s.blockTemplates ?? []).map((item) => (item.id === id ? { ...item, archived: true } : item)) }));
    if (result.ok) toast.info("El estilo está en la papelera de tu biblioteca.");
    else toast.error(result.error.message);
  };
  const current = saved.find((item) => same(pageStyle([item.block]), look));
  return (
    <>
      {saved.length > 0 && (
        <Part title="Tus estilos">
          <ScrollRow label="Tus estilos" bleed={20} gap={10}>
            {saved.map((item) => <PaperCard key={item.id} name={item.title} style={pageStyle([item.block])} selected={current?.id === item.id} onPress={() => composer.setLook(pageStyle([item.block]))} />)}
          </ScrollRow>
        </Part>
      )}
      <Part title="Papel">
        <ScrollRow label="Papel" bleed={20} gap={10}>
          {papers.map((item) => <PaperCard key={item.name} name={item.name} style={{ paper: item.paper, accent: item.accent, font: look.font }} selected={look.paper === item.paper && look.accent === item.accent} onPress={() => save({ paper: item.paper, accent: item.accent })} />)}
        </ScrollRow>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip icon="palette" selected={mixing === "paper"} onPress={() => setMixing(mixing === "paper" ? null : "paper")}>Otro papel</Chip>
          <Chip icon="droplet" selected={mixing === "accent"} onPress={() => setMixing(mixing === "accent" ? null : "accent")}>Otro acento</Chip>
        </View>
        {mixing && <ColorPicker key={mixing} label={mixing === "paper" ? "Color del papel" : "Color del acento"} value={look[mixing] ?? (mixing === "paper" ? theme.canvas : theme.accent)} onChange={(color) => save({ [mixing]: color })} />}
      </Part>
      <Part title="Letra">
        <ScrollRow label="Letra" bleed={20}>
          <Chip selected={!look.font} onPress={() => save({ font: undefined })}>Del lugar</Chip>
          {themeFonts.map((font) => <ThemeProvider key={font} theme={{ ...theme, font }}><Chip selected={look.font === font} onPress={() => save({ font })}>{fontNames[font]}</Chip></ThemeProvider>)}
        </ScrollRow>
        <Segmented label="Tamaño" value={look.size ?? "normal"} options={[{ value: "small", label: "Pequeña" }, { value: "normal", label: "Normal" }, { value: "large", label: "Grande" }, { value: "huge", label: "Enorme" }]} onChange={(size) => save({ size: size === "normal" ? undefined : size })} />
      </Part>
      <Part title="Ancho del texto">
        <Segmented label="Ancho" value={look.width ?? "normal"} options={[{ value: "narrow", label: "Estrecho" }, { value: "normal", label: "Normal" }, { value: "full", label: "Todo" }]} onChange={(width) => save({ width: width === "normal" ? undefined : width })} />
      </Part>
      <Part title="Icono">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 2 }}>
          <IconButton icon="ban" label="Sin icono" selected={!look.icon} onPress={() => save({ icon: undefined })} />
          {emojis.map((icon) => (
            <Press key={icon} label={`Icono ${icon}`} selected={look.icon === icon} haptic="select" onPress={() => save({ icon })} style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.sm, backgroundColor: look.icon === icon ? theme.washStrong : "transparent" }}>
              <T style={{ fontSize: 23, lineHeight: 30 }}>{icon}</T>
            </Press>
          ))}
        </View>
        <Field accessibilityLabel="Otro emoji" placeholder="O escribe el emoji que quieras" value={look.icon && !emojis.includes(look.icon) ? look.icon : ""} maxLength={16} onChangeText={(text) => save({ icon: text.trim() || undefined })} />
      </Part>
      {!same(look, {}) && (
        <Part title="Guardar">
          {current ? <Button size="sm" variant="ghost" icon="trash" onPress={() => void forget(current.id)}>{`Quitar «${current.title}» de tus estilos`}</Button>
            : name === null ? <Button variant="glass" icon="bookmark" onPress={() => setName("")}>Guardar como estilo propio</Button>
              : <Field autoFocus accessibilityLabel="Nombre del estilo" placeholder="Nombre del estilo" value={name} maxLength={40} onChangeText={setName} onSubmitEditing={() => void keep()} right={<Button size="sm" onPress={() => void keep()}>Guardar</Button>} />}
          <Button size="sm" variant="ghost" icon="undo" onPress={() => composer.setLook({})}>Volver al aspecto del lugar</Button>
        </Part>
      )}
    </>
  );
}
function Part({ title, children }: { title: string; children: ReactNode }) {
  return <View style={{ gap: 10 }}><T variant="label" tone="muted">{title}</T>{children}</View>;
}
function PaperCard({ name, style, selected, onPress }: { name: string; style: PageStyle; selected: boolean; onPress: () => void }) {
  const theme = useTheme(), look = pageTheme(theme, style);
  return (
    <ThemeProvider theme={look}>
      <Press label={`Papel ${name}`} selected={selected} haptic="select" onPress={onPress} style={{ width: 96, height: 104, padding: 11, gap: 6, justifyContent: "flex-end", borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 2, borderColor: selected ? theme.accent : theme.line, backgroundColor: look.canvas }}>
        <T variant="title" accessibilityRole="none" color={look.accentInk}>{style.icon ?? "Aa"}</T>
        <T variant="caption" weight="medium" color={look.ink} numberOfLines={1}>{name}</T>
      </Press>
    </ThemeProvider>
  );
}
