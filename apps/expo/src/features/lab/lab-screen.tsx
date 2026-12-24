import { useState } from "react";
import { TextInput, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import type { ThemeSpec } from "@nhur/domain";
import {
  Badge, Carousel, celebrate, CoverHeader, Glass, IconButton, KeyboardGlow, Reveal, Screen, ScreenHeader, Section, T, toast, useFonts, useKeyboard, useTheme, useWide,
} from "@/ui";
import { Gallery } from "./gallery";
import { sampleThemes } from "./sample-themes";
import { LightControl, ThemeControls, ThemePoster } from "./theme-controls";

const POSTER = 152;
/** Live gallery of the kit. Every piece is painted with the look chosen here. */
export function LabScreen() {
  const wide = useWide();
  const [sampleId, setSampleId] = useState("global");
  const sample = sampleThemes.find((item) => item.id === sampleId)!;
  const [changes, setChanges] = useState<ThemeSpec>({});
  const spec = { ...sample.theme, ...changes }, edited = Object.keys(changes).length > 0;
  const patch = (next: ThemeSpec) => setChanges((current) => ({ ...current, ...next }));
  const column: ViewStyle = { flex: 1, minWidth: 0, gap: 26 };
  return (
    <Screen
      title="Laboratorio visual"
      theme={spec}
      maxWidth={1180}
      contentStyle={{ gap: 26 }}
      header={
        <ScreenHeader
          title="Laboratorio visual"
          right={
            <>
              {edited && <IconButton icon="undo" label="Volver al tema original" onPress={() => setChanges({})} />}
              <IconButton icon="party" label="Celebrar" onPress={celebrate} />
            </>
          }
        />
      }
      footer={<Composer />}
    >
      <CoverHeader picture={sample.cover} height={wide ? 380 : 330}>
        <Reveal key={sample.id} style={{ gap: 8 }}>
          <Badge icon={edited ? "brush" : "palette"}>{edited ? "Retocado" : "Tema de ejemplo"}</Badge>
          <T variant="display" numberOfLines={2}>{sample.name}</T>
          <T tone="muted">{sample.mood}</T>
        </Reveal>
      </CoverHeader>
      <Section title="Elige un mundo" subtitle="Cada uno cambia todo lo de abajo">
        <Carousel label="Temas de ejemplo" itemWidth={POSTER}>
          {sampleThemes.map((item) => (
            <ThemePoster
              key={item.id}
              sample={item}
              width={POSTER}
              selected={item.id === sampleId}
              onPress={() => {
                setSampleId(item.id);
                setChanges({});
              }}
            />
          ))}
        </Carousel>
      </Section>
      <LightControl />
      {wide ? (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 26 }}>
          <View style={column}><ThemeControls spec={spec} onChange={patch} /></View>
          <View style={column}><Gallery cover={sample.cover} spec={spec} /></View>
        </View>
      ) : (
        <>
          <ThemeControls spec={spec} onChange={patch} />
          <Gallery cover={sample.cover} spec={spec} />
        </>
      )}
    </Screen>
  );
}

/** Place to see the light that comes up with the keyboard. */
function Composer() {
  const theme = useTheme(), fonts = useFonts(), insets = useSafeAreaInsets();
  const { height, progress } = useKeyboard();
  const [text, setText] = useState("");
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: height.get() < 0 ? height.get() + insets.bottom * progress.get() : 0 }] }));
  const send = () => {
    if (!text.trim()) return;
    toast.success(text.trim());
    setText("");
  };
  return (
    <Animated.View style={lift}>
      <KeyboardGlow />
      <View style={{ width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: 12, paddingTop: 8, paddingBottom: insets.bottom + 10 }}>
        <Glass overlay radius={theme.corners === "sharp" ? theme.radius.md : 27} style={{ flexDirection: "row", alignItems: "center", paddingLeft: 18, paddingRight: 6, minHeight: 54 }}>
          <TextInput
            accessibilityLabel="Mensaje de prueba"
            placeholder="Escribe para encender la luz"
            placeholderTextColor={theme.inkFaint}
            selectionColor={theme.accent}
            keyboardAppearance={theme.scheme}
            value={text}
            onChangeText={setText}
            onSubmitEditing={send}
            returnKeyType="send"
            style={{ flex: 1, minWidth: 0, minHeight: 46, color: theme.ink, fontSize: 16, fontFamily: fonts.regular, outlineWidth: 0 }}
          />
          <IconButton icon="send" label="Enviar" variant="primary" disabled={!text.trim()} onPress={send} />
        </Glass>
      </View>
    </Animated.View>
  );
}
