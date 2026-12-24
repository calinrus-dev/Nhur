import { useState, type ReactNode } from "react";
import { View } from "react-native";
import * as Clipboard from "expo-clipboard";
import {
  backdropKinds, bubbleFills, bubbleShapes, cornerStyles, decodeTheme, encodeTheme, glassLevels, sameValue, themeFonts, themePresets,
  type BackdropKind, type BubbleFill, type BubbleShape, type CornerStyle, type GlassLevel, type ThemeFont,
} from "@nhur/domain";
import {
  Backdrop, Button, ColorPicker, Field, GlowEdge, gradient, Icon, Notice, Press, Segmented, Sheet, Slider, T, toast, useTheme, useWide,
} from "@/ui";
import { PictureField } from "./fields";
import { GradientField, HexField } from "./gradient-field";
import { copyText } from "./space-bits";
import { PresetCard, SampleBubble, ThemeStage } from "./theme-preview";
import { contrastChecks, harmonies, readingProblem, repairedTheme, surpriseColors, type FullTheme } from "./theme-tools";

export interface LookPanelProps { theme: FullTheme; onChange: (change: Partial<FullTheme>, key?: string) => void }
const percent = (value: number) => `${Math.round(value * 100)} %`;

export function ReadingNotice({ theme, onChange }: LookPanelProps) {
  const problem = readingProblem(theme);
  if (!problem) return null;
  return (
    <View style={{ gap: 8 }}>
      <Notice tone="warning">{problem}</Notice>
      <Button size="sm" variant="glass" icon="wand" onPress={() => onChange(repairedTheme(theme), "repair")}>Corregir colores</Button>
    </View>
  );
}

/** `first` goes before the rest, so a short list always has the suggested one. */
export function PresetGrid({ theme, onChange, limit, first }: LookPanelProps & { limit?: number; first?: string }) {
  const wide = useWide();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
      {[...themePresets].sort((a, b) => Number(b.id === first) - Number(a.id === first)).slice(0, limit).map((preset) => (
        <View key={preset.id} style={{ width: wide ? "31%" : "47%", flexGrow: 1 }}>
          <PresetCard preset={preset} selected={sameValue(preset.theme, theme)} onPress={() => onChange(preset.theme, `preset:${preset.id}`)} />
        </View>
      ))}
    </View>
  );
}
export function ThemesPanel(props: LookPanelProps) {
  const { theme, onChange } = props;
  const [pasting, setPasting] = useState(false), [code, setCode] = useState(""), [error, setError] = useState("");
  const openPaste = async () => {
    setError("");
    setPasting(true);
    try {
      const text = await Clipboard.getStringAsync();
      if (text.includes("nhur-tema:")) setCode(text.trim());
    } catch {
      // Without clipboard access the person pastes it by hand.
    }
  };
  const apply = () => {
    const result = decodeTheme(code);
    if (!result.ok) return setError(result.error.message);
    onChange(result.value, "code");
    setPasting(false);
    setCode("");
    toast.success("Tema aplicado. Guárdalo si te gusta.");
  };
  return (
    <>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button variant="glass" size="sm" icon="copy" style={{ flex: 1 }} onPress={() => void copyText(encodeTheme(theme), "Código del tema copiado")}>Copiar tema</Button>
        <Button variant="glass" size="sm" icon="download" style={{ flex: 1 }} onPress={() => void openPaste()}>Pegar tema</Button>
      </View>
      <PresetGrid {...props} />
      <Sheet open={pasting} onClose={() => setPasting(false)} title="Pegar un tema" subtitle="Usa el código que alguien ha copiado en su estudio" footer={<Button full disabled={!code.trim()} onPress={apply}>Aplicar tema</Button>}>
        <Field label="Código" value={code} error={error} multiline autoCapitalize="none" autoCorrect={false} maxLength={1200} placeholder="nhur-tema:1:…" onChangeText={(text) => { setCode(text); setError(""); }} />
      </Sheet>
    </>
  );
}

const canvases = ["#07070D", "#0A1622", "#0B1026", "#08120C", "#170D07", "#1C0F18", "#1A0B2E", "#0A0A0A", "#EEF1FF", "#EFE3C8", "#FBF8EF", "#FFFFFF"];
export function ColorPanel({ theme, onChange }: LookPanelProps) {
  const ui = useTheme();
  const [part, setPart] = useState<"gradient" | "canvas">("gradient");
  return (
    <>
      <ContrastPanel theme={theme} />
      <Segmented label="Color que editas" options={[{ value: "gradient", label: "Degradado" }, { value: "canvas", label: "Fondo" }]} value={part} onChange={setPart} />
      {part === "canvas" ? (
        <>
          <HexField label="Código del fondo" value={theme.canvas} onChange={(canvas) => onChange({ canvas }, "canvas")} />
          <ColorPicker label="Fondo" value={theme.canvas} presets={canvases} onChange={(canvas) => onChange({ canvas }, "canvas")} />
        </>
      ) : (
        <>
          <GradientField value={{ from: theme.accent, to: theme.accentAlt }} onChange={(pair, key) => onChange({ accent: pair.from, accentAlt: pair.to }, `gradient:${key}`)} />
          <T variant="label" tone="muted">Combinaciones con tu color</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {harmonies(theme.accent).map((pair) => (
              <Press key={pair.name} label={`Combinación ${pair.name}`} haptic="select" onPress={() => onChange({ accent: pair.accent, accentAlt: pair.accentAlt }, `harmony:${pair.name}`)} style={{ flexGrow: 1, flexBasis: "45%", minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: ui.radius.md, borderWidth: 1, borderColor: ui.line }}>
                <View style={[{ width: 40, height: 24, borderRadius: 12, backgroundColor: pair.accent }, gradient(`linear-gradient(100deg, ${pair.accent}, ${pair.accentAlt})`)]} />
                <T variant="caption" style={{ flex: 1 }}>{pair.name}</T>
              </Press>
            ))}
          </View>
        </>
      )}
      <Button variant="glass" full icon="dice" onPress={() => onChange(repairedTheme({ ...theme, ...surpriseColors() }), `surprise:${Date.now()}`)}>Sorpréndeme</Button>
    </>
  );
}
const verdicts = { good: { icon: "circleCheck", tone: "success", text: "Bien" }, fair: { icon: "info", tone: "warning", text: "Justo" }, poor: { icon: "alert", tone: "danger", text: "No se lee" } } as const;
/** Says at a glance which pair of colours can be read. */
function ContrastPanel({ theme }: { theme: FullTheme }) {
  const ui = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {contrastChecks(theme).map((check) => {
        const { icon, tone, text } = verdicts[check.state];
        return (
          <View key={check.id} accessible accessibilityLabel={`${check.name}: ${text}, contraste ${check.ratio.toFixed(1)} a 1`} style={{ flexGrow: 1, flexBasis: "45%", flexDirection: "row", alignItems: "center", gap: 8, minHeight: 46, paddingHorizontal: 10, borderRadius: ui.radius.sm, backgroundColor: ui.fill }}>
            <Icon name={icon} size={17} color={ui[tone]} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="micro" tone="muted" numberOfLines={1}>{check.name}</T>
              <T variant="caption" weight="semibold" tone={tone}>{`${text} · ${check.ratio.toFixed(1)}`}</T>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const backdropNames: Record<BackdropKind, string> = {
  aurora: "Aurora", nebula: "Nebulosa", stars: "Estrellas", rain: "Lluvia", embers: "Ascuas", petals: "Pétalos", snow: "Nieve", grid: "Rejilla", waves: "Olas", plain: "Liso",
};
/** Grid of samples, each one painted by the theme it would produce. */
function Samples<V extends string>({ options, names, value, onChange, theme, field, height = 78, columns = "30%", children }: {
  options: readonly V[]; names: Record<V, string>; value: V; onChange: (value: V) => void; theme: FullTheme; field: keyof FullTheme; height?: number; columns?: "30%" | "46%"; children: (name: string) => ReactNode;
}) {
  const ui = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {options.map((option) => (
        <View key={option} style={{ flexGrow: 1, flexBasis: columns }}>
          <ThemeStage theme={{ ...theme, [field]: option }} still={option !== value}>
            <Press label={names[option]} selected={option === value} haptic="select" onPress={() => onChange(option)} style={{ minHeight: height, padding: 10, justifyContent: "flex-end", overflow: "hidden", borderRadius: ui.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: ui.lineStrong }}>
              <Backdrop />
              {children(names[option])}
              {option === value && <GlowEdge radius={ui.radius.md} width={2.5} />}
            </Press>
          </ThemeStage>
        </View>
      ))}
    </View>
  );
}
export function BackdropPanel({ theme, onChange, spaceId }: LookPanelProps & { spaceId?: string }) {
  return (
    <>
      <Samples options={backdropKinds} names={backdropNames} value={theme.backdrop} field="backdrop" theme={theme} onChange={(backdrop) => onChange({ backdrop }, "backdrop")}>
        {(name) => <T variant="caption" weight="semibold">{name}</T>}
      </Samples>
      <PictureField spaceId={spaceId} label="Imagen detrás de todo" value={theme.backdropImage} none="Sin imagen" onChange={(backdropImage) => onChange({ backdropImage }, "backdropImage")} />
      {theme.backdropImage && (
        <>
          <Slider label="Oscurecer" value={theme.backdropDim} format={percent} onChange={(backdropDim) => onChange({ backdropDim }, "backdropDim")} />
          <Slider label="Desenfocar" value={theme.backdropBlur} min={0} max={40} step={1} format={(value) => (value ? `${Math.round(value)}` : "Nítida")} onChange={(backdropBlur) => onChange({ backdropBlur }, "backdropBlur")} />
        </>
      )}
    </>
  );
}

const glassNames: Record<GlassLevel, string> = { none: "Opaco", subtle: "Sutil", medium: "Medio", heavy: "Intenso" };
export function GlassPanel({ theme, onChange }: LookPanelProps) {
  return (
    <>
      <T variant="label" tone="muted">Cristal de tarjetas y barras</T>
      <Segmented label="Cristal" options={glassLevels.map((value) => ({ value, label: glassNames[value] }))} value={theme.glass} onChange={(glass) => onChange({ glass }, "glass")} />
      <Slider label="Luz" value={theme.glow} format={(value) => (value ? percent(value) : "Apagada")} onChange={(glow) => onChange({ glow }, "glow")} />
      <T variant="caption" tone="faint">Quien prefiera una interfaz tranquila verá menos efectos, elijas lo que elijas.</T>
    </>
  );
}

const fontNames: Record<ThemeFont, string> = {
  outfit: "Redonda", grotesk: "Técnica", serif: "Literaria", fantasy: "Épica", pixel: "Píxel", hand: "A mano", mono: "Código", system: "Del sistema",
};
export function FontPanel({ theme, onChange, sample }: LookPanelProps & { sample: string }) {
  return (
    <Samples options={themeFonts} names={fontNames} value={theme.font} field="font" theme={theme} height={92} columns="46%" onChange={(font) => onChange({ font }, "font")}>
      {(name) => (
        <>
          <T variant="heading" weight="display" numberOfLines={1}>{sample}</T>
          <T variant="caption" tone="muted">{name}</T>
        </>
      )}
    </Samples>
  );
}

const cornerNames: Record<CornerStyle, string> = { sharp: "Rectas", soft: "Suaves", round: "Redondas" };
const shapeNames: Record<BubbleShape, string> = { soft: "Suave", tail: "Con pico", pill: "Píldora", square: "Cuadrada", cut: "Cortada" };
const fillNames: Record<BubbleFill, string> = { gradient: "Degradado", glass: "Cristal", solid: "Color", outline: "Contorno", neon: "Neón" };
export function ShapesPanel({ theme, onChange }: LookPanelProps) {
  return (
    <>
      <T variant="label" tone="muted">Esquinas</T>
      <Segmented label="Esquinas" options={cornerStyles.map((value) => ({ value, label: cornerNames[value] }))} value={theme.corners} onChange={(corners) => onChange({ corners }, "corners")} />
      <T variant="label" tone="muted">Forma de las burbujas</T>
      <Samples options={bubbleShapes} names={shapeNames} value={theme.bubble} field="bubble" theme={theme} columns="46%" onChange={(bubble) => onChange({ bubble }, "bubble")}>
        {(name) => <SampleBubble own>{name}</SampleBubble>}
      </Samples>
      <T variant="label" tone="muted">Relleno de las burbujas</T>
      <Samples options={bubbleFills} names={fillNames} value={theme.bubbleFill} field="bubbleFill" theme={theme} columns="46%" onChange={(bubbleFill) => onChange({ bubbleFill }, "bubbleFill")}>
        {(name) => <SampleBubble own>{name}</SampleBubble>}
      </Samples>
    </>
  );
}
