import { useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import type { PictureRef } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useOwnerId } from "@/data/social/selectors";
import { pickPicture } from "@/data/media/pick-picture";
import { Button, gradient, Picture, Press, Row, Sheet, T, toast, usePicture, useTheme } from "@/ui";
import { useCompose, useComposer } from "./composer";
import { reason } from "./pictures";

export const COVER_HEIGHT = 290;
/** Cover that keeps the chosen part in view. `focus` goes from 0, its top, to 1, its bottom. */
export function CoverPicture({ source, focus, style, onSize }: { source: PictureRef; focus: number; style?: StyleProp<ViewStyle>; onSize?: (ratio: number) => void }) {
  const theme = useTheme(), image = usePicture(source);
  return (
    <View style={[{ overflow: "hidden", backgroundColor: theme.surface }, style]}>
      {image !== null && (
        <Image
          source={image}
          contentFit="cover"
          contentPosition={{ left: "50%", top: `${Math.round(focus * 1000) / 10}%` }}
          transition={220}
          accessible={false}
          onLoad={({ source: { width, height } }) => width && height && onSize?.(height / width)}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha(theme.canvas, 0.6)} 0%, ${withAlpha(theme.canvas, 0)} 38%, ${withAlpha(theme.canvas, 0)} 62%, ${withAlpha(theme.canvas, 0.92)} 100%)`)]} />
    </View>
  );
}

const included = ["world", "valley", "dragon", "planet", "role", "pixel"].map((name) => `asset:${name}`);
export const useCover = () => useCompose((s): PictureRef | null => s.draft.cover ?? (s.draft.cover === undefined && s.draft.art ? `asset:${s.draft.art}` : null));
const useChoosing = create<{ open: boolean }>(() => ({ open: false }));
/** Opens the covers from anywhere in the editor. */
export const chooseCover = () => useChoosing.setState({ open: true });
export function CoverEditor() {
  const theme = useTheme(), composer = useComposer(), ownerId = useOwnerId();
  const cover = useCover(), focus = useCompose((s) => s.focus);
  const choosing = useChoosing((s) => s.open), setChoosing = (open: boolean) => useChoosing.setState({ open });
  const [adjusting, setAdjusting] = useState(false);
  const [width, setWidth] = useState(0), [ratio, setRatio] = useState(0);
  const [from, setFrom] = useState(focus);
  // What the box hides. Without it there is nothing to adjust.
  const hidden = width * ratio - COVER_HEIGHT;
  const apply = (next: PictureRef | null) => {
    composer.meta({ cover: next, art: null });
    composer.setCoverFocus(0.5);
    setRatio(0);
    setAdjusting(false);
    setChoosing(false);
  };
  const fromGallery = async () => {
    try {
      const picture = await pickPicture(ownerId, undefined, null);
      if (picture) apply(picture);
    } catch (error) {
      toast.error(reason(error));
    }
  };
  const shift = (distance: number) => composer.setCoverFocus(Math.min(1, Math.max(0, from - distance / hidden)));
  const nudge = (by: number) => composer.setCoverFocus(Math.min(1, Math.max(0, focus + by)));
  const begin = () => setFrom(composer.getState().focus);
  const pan = Gesture.Pan()
    .enabled(adjusting && hidden > 1)
    .activeOffsetY([-2, 2])
    .onBegin(() => scheduleOnRN(begin))
    .onUpdate((event) => scheduleOnRN(shift, event.translationY));
  return (
    <>
      {cover ? (
        <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height: COVER_HEIGHT }}>
          <GestureDetector gesture={pan} touchAction={adjusting ? "none" : "auto"}>
            <View
              accessible={adjusting}
              accessibilityRole={adjusting ? "adjustable" : undefined}
              accessibilityLabel="Encuadre de la portada"
              accessibilityActions={[{ name: "increment", label: "Bajar el encuadre" }, { name: "decrement", label: "Subir el encuadre" }]}
              onAccessibilityAction={({ nativeEvent }) => nudge(nativeEvent.actionName === "increment" ? 0.1 : -0.1)}
              style={StyleSheet.absoluteFill}
            >
              <CoverPicture source={cover} focus={focus} onSize={setRatio} style={StyleSheet.absoluteFill} />
            </View>
          </GestureDetector>
          <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom: 16, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8 }}>
            {adjusting ? (
              <>
                <T variant="caption" style={{ flex: 1 }}>Arrastra la imagen para encuadrarla</T>
                <Button size="sm" icon="check" onPress={() => setAdjusting(false)}>Listo</Button>
              </>
            ) : (
              <>
                {hidden > 1 && <Button size="sm" variant="glass" icon="move" onPress={() => setAdjusting(true)}>Encuadrar</Button>}
                <Button size="sm" variant="glass" icon="image" onPress={() => setChoosing(true)}>Cambiar</Button>
              </>
            )}
          </View>
        </View>
      ) : null}
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Portada" subtitle="Lo primero que se verá de tu Entrada">
        <Row icon="images" title="Elegir de tu galería" subtitle="Hasta 10 MB" onPress={() => void fromGallery()} />
        <T variant="label" tone="muted">O usa una de estas</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {included.map((source, index) => (
            <Press key={source} label={`Portada incluida ${index + 1}`} selected={cover === source} onPress={() => apply(source)} style={{ flexGrow: 1, flexBasis: "30%", height: 82, borderRadius: theme.radius.md, borderCurve: "continuous", overflow: "hidden", borderWidth: cover === source ? 2 : 0, borderColor: theme.accent }}>
              <Picture source={source} style={{ flex: 1 }} />
            </Press>
          ))}
        </View>
        {!!cover && <Row icon="trash" danger title="Quitar la portada" right={null} onPress={() => apply(null)} />}
      </Sheet>
    </>
  );
}
