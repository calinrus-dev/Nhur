import { useState, type ReactNode } from "react";
import { View } from "react-native";
import {
  backdropKinds, bubbleFills, bubbleShapes, cornerStyles, glassLevels, themeFonts,
  type BackdropKind, type BubbleFill, type BubbleShape, type CornerStyle, type GlassLevel, type ThemeFont, type ThemeSpec,
} from "@nhur/domain";
import { resolveGlowTheme } from "@nhur/ui";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { BackdropPreview, Card, Chip, ColorPicker, Divider, Glass, GlowEdge, Picture, Press, Section, Segmented, Slider, T, ThemeProvider, toast, useTheme } from "@/ui";
import type { SampleTheme } from "./sample-themes";

type Spec = Required<ThemeSpec>;
interface ControlProps { spec: Spec; onChange: (patch: ThemeSpec) => void }

const backdropNames: Record<BackdropKind, string> = { aurora: "Aurora", nebula: "Nebulosa", stars: "Estrellas", rain: "Lluvia", embers: "Ascuas", petals: "Pétalos", snow: "Nieve", grid: "Rejilla", waves: "Olas", plain: "Liso" };
const glassNames: Record<GlassLevel, string> = { none: "Sólido", subtle: "Sutil", medium: "Medio", heavy: "Denso" };
const cornerNames: Record<CornerStyle, string> = { sharp: "Rectas", soft: "Suaves", round: "Redondas" };
const fontNames: Record<ThemeFont, string> = { outfit: "Outfit", grotesk: "Grotesk", serif: "Lora", fantasy: "Cinzel", pixel: "Pixelify", hand: "Caveat", mono: "Mono", system: "Sistema" };
const bubbleNames: Record<BubbleShape, string> = { soft: "Suave", tail: "Con pico", pill: "Píldora", square: "Cuadrada", cut: "Cortada" };
const fillNames: Record<BubbleFill, string> = { gradient: "Degradado", glass: "Cristal", solid: "Liso", outline: "Contorno", neon: "Neón" };
const options = <V extends string>(values: readonly V[], names: Record<V, string>) => values.map((value) => ({ value, label: names[value] }));
const lights = [{ value: "reduced", label: "Calma" }, { value: "balanced", label: "Equilibrio" }, { value: "immersive", label: "Inmersivo" }] as const;
const colorRoles = [{ value: "accent", label: "Principal" }, { value: "accentAlt", label: "Segundo" }, { value: "canvas", label: "Lienzo" }] as const;
const pictures = ["asset:dragon", "asset:planet", "asset:valley", "asset:pixel", "asset:world", "asset:role"];
const percent = (value: number) => `${Math.round(value * 100)} %`;

/** Poster of a whole look: its background, its letters and its gradient. */
export function ThemePoster({ sample, selected, width, onPress }: { sample: SampleTheme; selected: boolean; width: number; onPress: () => void }) {
  return (
    <ThemeProvider theme={resolveGlowTheme([sample.theme], { light: "balanced", reduceMotion: true })}>
      <Poster sample={sample} selected={selected} width={width} onPress={onPress} />
    </ThemeProvider>
  );
}
function Poster({ sample, selected, width, onPress }: { sample: SampleTheme; selected: boolean; width: number; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press label={`${sample.name}. ${sample.mood}`} selected={selected} haptic="select" onPress={onPress} style={{ width, height: 188, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: theme.lineStrong, justifyContent: "flex-end" }}>
      <BackdropPreview kind={theme.backdrop.kind} />
      <Glass radius={theme.radius.md} style={{ margin: 8, padding: 10, gap: 2 }}>
        <T variant="subheading" weight="display" numberOfLines={2}>{sample.name}</T>
        <T variant="micro" tone="muted" numberOfLines={2}>{sample.mood}</T>
      </Glass>
      {selected && <GlowEdge radius={theme.radius.lg} width={2.5} />}
    </Press>
  );
}

/** Belongs to this device, so changing it here changes the whole app. */
export function LightControl() {
  const light = useSocialSelector((s) => s.mode);
  const { update } = useSocialActions();
  const choose = async (mode: typeof light) => {
    const result = await update((state) => ({ ...state, mode }));
    if (!result.ok) toast.error(result.error.message);
  };
  return (
    <Card>
      <Labeled title="Nivel de luz">
        <Segmented label="Nivel de luz" options={lights} value={light} onChange={(mode) => void choose(mode)} />
      </Labeled>
      <T variant="caption" tone="muted">
        {light === "reduced" ? "Limpio, mate y quieto. Lo mínimo de batería." : light === "balanced" ? "Cristal y una luz suave que respira." : "Bordes con luz, color que fluye y partículas."}
      </T>
    </Card>
  );
}

function Labeled({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 9 }}>
      <T variant="label" tone="muted">{title}</T>
      {children}
    </View>
  );
}

export function ThemeControls({ spec, onChange }: ControlProps) {
  const theme = useTheme();
  const [role, setRole] = useState<(typeof colorRoles)[number]["value"]>("accent");
  return (
    <Section title="Ajustes del tema" subtitle="Todo lo que ves se pinta con esto">
      <Card>
        <Segmented label="Color que se edita" options={colorRoles} value={role} onChange={setRole} />
        <ColorPicker key={role} label={colorRoles.find((item) => item.value === role)!.label} value={spec[role]} onChange={(hex) => onChange({ [role]: hex })} />
      </Card>
      <Card>
        <Labeled title="Fondo">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {backdropKinds.map((kind) => (
              <Press key={kind} label={backdropNames[kind]} selected={spec.backdrop === kind} haptic="select" onPress={() => onChange({ backdrop: kind })} style={{ flexGrow: 1, flexBasis: "30%", height: 92, overflow: "hidden", justifyContent: "flex-end", padding: 9, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line }}>
                <BackdropPreview kind={kind} />
                <T variant="caption" weight="semibold" numberOfLines={1}>{backdropNames[kind]}</T>
                {spec.backdrop === kind && <GlowEdge radius={theme.radius.md} width={2} />}
              </Press>
            ))}
          </View>
        </Labeled>
        <Labeled title="Imagen de fondo">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Press label="Sin imagen" selected={!spec.backdropImage} haptic="select" onPress={() => onChange({ backdropImage: null })} style={{ width: 52, height: 52, borderRadius: theme.radius.sm, borderWidth: 2, borderColor: spec.backdropImage ? theme.line : theme.accentInk, backgroundColor: theme.fill, alignItems: "center", justifyContent: "center" }}>
              <T variant="micro">Sin</T>
            </Press>
            {pictures.map((picture) => (
              <Press key={picture} label={`Imagen ${picture.slice(6)}`} selected={spec.backdropImage === picture} haptic="select" onPress={() => onChange({ backdropImage: picture })} style={{ width: 52, height: 52, borderRadius: theme.radius.sm, overflow: "hidden", borderWidth: 2, borderColor: spec.backdropImage === picture ? theme.accentInk : theme.line }}>
                <Picture source={picture} style={{ flex: 1 }} />
              </Press>
            ))}
          </View>
        </Labeled>
        {!!spec.backdropImage && (
          <>
            <Slider label="Velo sobre la imagen" value={spec.backdropDim} format={percent} onChange={(backdropDim) => onChange({ backdropDim })} />
            <Slider label="Desenfoque" value={spec.backdropBlur} max={40} step={1} format={(value) => `${value} pt`} onChange={(backdropBlur) => onChange({ backdropBlur })} />
          </>
        )}
      </Card>
      <Card>
        <Labeled title="Cristal">
          <Segmented label="Cristal" options={options(glassLevels, glassNames)} value={spec.glass} onChange={(glass) => onChange({ glass })} />
        </Labeled>
        <Slider label="Resplandor" value={spec.glow} format={percent} onChange={(glow) => onChange({ glow })} />
        <Labeled title="Esquinas">
          <Segmented label="Esquinas" options={options(cornerStyles, cornerNames)} value={spec.corners} onChange={(corners) => onChange({ corners })} />
        </Labeled>
      </Card>
      <Card>
        <Labeled title="Letra">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {themeFonts.map((font) => (
              <ThemeProvider key={font} theme={{ ...theme, font }}>
                <FontCard name={fontNames[font]} selected={spec.font === font} onPress={() => onChange({ font })} />
              </ThemeProvider>
            ))}
          </View>
        </Labeled>
      </Card>
      <Card>
        <Labeled title="Forma de los mensajes">
          <Chips values={bubbleShapes} names={bubbleNames} value={spec.bubble} onChange={(bubble) => onChange({ bubble })} />
        </Labeled>
        <Divider />
        <Labeled title="Relleno de los mensajes">
          <Chips values={bubbleFills} names={fillNames} value={spec.bubbleFill} onChange={(bubbleFill) => onChange({ bubbleFill })} />
        </Labeled>
      </Card>
    </Section>
  );
}
function FontCard({ name, selected, onPress }: { name: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press label={`Letra ${name}`} selected={selected} haptic="select" onPress={onPress} style={{ flexGrow: 1, flexBasis: "22%", minWidth: 74, alignItems: "center", paddingVertical: 10, borderRadius: theme.radius.sm, borderWidth: 1, borderColor: selected ? theme.accentInk : theme.line, backgroundColor: selected ? theme.wash : theme.fill }}>
      <T variant="title">Ag</T>
      <T variant="micro" tone={selected ? "ink" : "muted"} numberOfLines={1}>{name}</T>
    </Press>
  );
}
function Chips<V extends string>({ values, names, value, onChange }: { values: readonly V[]; names: Record<V, string>; value: V; onChange: (value: V) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {values.map((item) => (
        <Chip key={item} selected={item === value} onPress={() => onChange(item)}>{names[item]}</Chip>
      ))}
    </View>
  );
}
