import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { getRandomValues } from "expo-crypto";
import { diceFormula, identityFor, parseDice, rollDice, type DiceRoll } from "@nhur/domain";
import { RollCard } from "@/features/chat/roll-card";
import { useCoveredCheck, Veil } from "@/features/safety";
import { useSocialSelector } from "@/features/social/social-context";
import { Button, Icon, Picture, Press, Progress, ScrollRow, T, useTheme } from "@/ui";
import { pictureVeil, type EntryPicture } from "./pictures";

/** From 0 to 1 without reaching 1, from the generator of the system. */
const chance = () => getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
/** Everyone rolls for themselves: the result stays on this screen. */
export function DiceBlock({ formula, label }: { formula: string; label: string }) {
  const theme = useTheme(), name = useSocialSelector((s) => identityFor(s));
  const [roll, setRoll] = useState<{ result: DiceRoll; turn: number } | null>(null);
  const parsed = parseDice(formula);
  if ("problem" in parsed) return <T variant="callout" tone="muted">{parsed.problem}</T>;
  const throwDice = () => setRoll({ result: rollDice(parsed.request, label, chance), turn: (roll?.turn ?? 0) + 1 });
  return (
    <View style={{ gap: 10, alignItems: "flex-start" }}>
      {roll && <RollCard key={roll.turn} roll={roll.result} fresh speaker={name} />}
      {roll ? <Button size="sm" variant="glass" icon="dice" onPress={throwDice}>Tirar otra vez</Button> : (
        <Press label={`Tirar ${label || diceFormula(parsed.request)}`} haptic="press" onPress={throwDice} style={{ alignSelf: "stretch", minHeight: 68, flexDirection: "row", alignItems: "center", gap: 14, padding: 12, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
          <View style={{ width: 46, height: 46, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent }}><Icon name="dice" size={24} color={theme.onAccent} /></View>
          <View style={{ flex: 1 }}>
            <T variant="label" weight="semibold">{label || "Tirada"}</T>
            <T variant="caption" tone="muted">{diceFormula(parsed.request)}</T>
          </View>
          <T variant="label" weight="semibold" tone="accent">Tirar</T>
        </Press>
      )}
    </View>
  );
}

const amount = (value: number) => value.toLocaleString("es-ES", { maximumFractionDigits: 2 });
export function ProgressBlock({ label, value, max, unit }: { label: string; value: number; max: number; unit: string }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
        <T variant="label" weight="semibold" style={{ flex: 1 }}>{label || "Progreso"}</T>
        <T variant="caption" tone="muted">{amount(value)} de {amount(max)}{unit ? ` ${unit}` : ""}</T>
        <T variant="label" weight="semibold" tone="accent">{Math.round(Math.min(1, value / max) * 100)} %</T>
      </View>
      <Progress ratio={value / max} label={label || "Progreso"} height={10} />
    </View>
  );
}

const DAY = 86_400_000;
export function Countdown({ at, label, done }: { at: string; label: string; done: string }) {
  const theme = useTheme();
  const [now, setNow] = useState(() => Date.now());
  const end = Date.parse(at), left = Math.max(0, end - now), over = left <= 0;
  useEffect(() => {
    if (over || !Number.isFinite(end)) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [end, over]);
  const date = Number.isFinite(end) ? new Date(end).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "Sin fecha";
  const parts = [
    { value: Math.floor(left / DAY), one: "día", many: "días" }, { value: Math.floor((left % DAY) / 3_600_000), one: "hora", many: "horas" },
    { value: Math.floor((left % 3_600_000) / 60_000), one: "min", many: "min" }, { value: Math.floor((left % 60_000) / 1000), one: "s", many: "s" },
  ];
  return (
    <View style={{ gap: 12, padding: 16, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
        <Icon name={over ? "party" : "timer"} size={18} color={theme.accentInk} />
        <T variant="label" weight="semibold" style={{ flex: 1 }}>{label || "Cuenta atrás"}</T>
      </View>
      {over && Number.isFinite(end) ? <T variant="heading">{done || "¡Ya está aquí!"}</T> : (
        <View accessible accessibilityLabel={parts.slice(0, 3).map((part) => `${part.value} ${part.value === 1 ? part.one : part.many}`).join(", ")} style={{ flexDirection: "row", gap: 8 }}>
          {parts.map((part) => (
            <View key={part.many} style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: theme.radius.sm, backgroundColor: theme.wash }}>
              <T variant="title" accessibilityRole="none" style={{ fontVariant: ["tabular-nums"] }}>{part.value}</T>
              <T variant="micro" tone="muted">{part.value === 1 ? part.one : part.many}</T>
            </View>
          ))}
        </View>
      )}
      <T variant="caption" tone="muted">{date}</T>
    </View>
  );
}

/** Large pictures that pass sideways. */
export function Carousel({ pictures, onOpen }: { pictures: EntryPicture[]; onOpen: (index: number) => void }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0), size = Math.min(520, Math.round(width * 0.84));
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ minHeight: 200 }}>
      {width > 0 && (
        <ScrollRow label="Galería" bleed={0} gap={10} snap={size + 10}>
          {pictures.map((picture, index) => (
            <Veil key={index} over id={pictureVeil(picture.source)} rating={picture.rating} style={{ width: size, minHeight: Math.round(size * 0.68) }}>
              <Press label={picture.alt ? `Ver imagen: ${picture.alt}` : `Ver imagen ${index + 1}`} pressScale={0.985} onPress={() => onOpen(index)} style={{ width: size, gap: 8 }}>
                <Picture source={picture.source} style={{ width: size, height: Math.round(size * 0.68), borderRadius: theme.radius.lg, borderCurve: "continuous" }} />
                {!!picture.caption && <T variant="caption" tone="muted" numberOfLines={2}>{picture.caption}</T>}
              </Press>
            </Veil>
          ))}
        </ScrollRow>
      )}
    </View>
  );
}
/** Two pictures to compare. While one is covered they are shown apart, because sliding would uncover it. */
export function Compare(props: { before: EntryPicture; after: EntryPicture }) {
  const covered = useCoveredCheck(), both = [props.before, props.after];
  if (!both.some(({ source, rating }) => covered(pictureVeil(source), rating))) return <Slide {...props} />;
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {both.map(({ source, rating, alt }) => (
        <Veil key={source} over small id={pictureVeil(source)} rating={rating} style={{ flex: 1, height: 220 }}>
          <Picture source={source} label={alt} style={{ flex: 1, height: 220, borderRadius: 12 }} />
        </Veil>
      ))}
    </View>
  );
}
/** The first picture over the second one, up to where the bar is. */
function Slide({ before, after }: { before: EntryPicture; after: EntryPicture }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0), [spoken, setSpoken] = useState(50);
  const at = useSharedValue(0.5), height = Math.min(460, Math.round(width * 0.66));
  const pan = Gesture.Pan()
    .activeOffsetX([-3, 3])
    .failOffsetY([-14, 14])
    .onUpdate((event) => at.set(Math.min(1, Math.max(0, event.x / Math.max(1, width)))))
    .onEnd(() => scheduleOnRN(setSpoken, Math.round(at.get() * 100)));
  const nudge = (by: number) => {
    const next = Math.min(100, Math.max(0, spoken + by));
    setSpoken(next);
    at.set(withSpring(next / 100));
  };
  const cover = useAnimatedStyle(() => ({ width: at.get() * width }));
  const bar = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * width - 1.5 }] }));
  const label = (picture: EntryPicture, side: "left" | "right") => !!picture.caption && (
    <View pointerEvents="none" style={{ position: "absolute", bottom: 10, [side]: 10, maxWidth: "45%", paddingHorizontal: 9, paddingVertical: 4, borderRadius: theme.radius.xs, backgroundColor: "rgba(0, 0, 0, 0.62)" }}>
      <T variant="caption" color="#FFFFFF" numberOfLines={1}>{picture.caption}</T>
    </View>
  );
  return (
    <GestureDetector gesture={pan} touchAction="pan-y">
      <View
        accessible
        role="slider"
        aria-label={`Comparación: ${before.caption || "antes"} y ${after.caption || "después"}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={spoken}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => nudge(nativeEvent.actionName === "increment" ? 10 : -10)}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ height: height || 220, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden" }}
      >
        <Picture source={after.source} style={{ position: "absolute", inset: 0 }} />
        {label(after, "right")}
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, overflow: "hidden" }, cover]}>
          <Picture source={before.source} style={{ width, height: "100%" }} />
          {label(before, "left")}
        </Animated.View>
        <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, bottom: 0, width: 3, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" }, bar]}>
          <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", boxShadow: "0 2px 10px rgba(0, 0, 0, 0.4)" }}>
            <Icon name="move" size={18} color="#14121F" />
          </View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
