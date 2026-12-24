import { useState, type ReactNode } from "react";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { isContentRating, isPictureRef } from "@nhur/domain";
import { useVeil, VeilPanel } from "@/features/safety";
import { Button, Press, T, usePicture, useTheme } from "@/ui";
import { pictureVeil } from "./pictures";

export function EntryImage({
  props,
  draft,
  handle,
  onOpen,
}: {
  props: Record<string, unknown>;
  draft?: boolean;
  handle?: ReactNode;
  /** Shows it full size. */
  onOpen?: () => void;
}) {
  const theme = useTheme();
  const ref = typeof props.localMediaId === "string" ? `local:${props.localMediaId}` : isPictureRef(props.url) ? props.url : null;
  const rating = isContentRating(props.rating) ? props.rating : undefined;
  // While it is being written, its author sees it as it is.
  const veil = useVeil(pictureVeil(ref ?? ""), rating, draft);
  const image = usePicture(veil.covered ? null : ref);
  const [failed, setFailed] = useState<string | null>(null);
  const alt = typeof props.alt === "string" ? props.alt : "";
  const caption = typeof props.caption === "string" ? props.caption : alt;
  const width = `${Number(props.width ?? 100)}%` as `${number}%`;
  const aspectRatio = Number(props.ratio ?? 1.5);
  if (!ref && !draft) return null;
  if (veil.covered) return <VeilPanel rating={rating!} state={veil.state} onOpen={veil.toggle} style={{ alignSelf: "center", width, aspectRatio }} />;

  const picture = image !== null && ref !== failed ? (
    <Image
      accessible={!onOpen}
      accessibilityLabel={alt.trim() || "Imagen de la Entrada"}
      source={image}
      contentFit={props.fit === "cover" ? "cover" : "contain"}
      allowDownscaling
      cachePolicy="memory"
      transition={220}
      autoplay={!draft}
      onError={() => setFailed(ref)}
      style={{ width: "100%", aspectRatio }}
    />
  ) : null;
  return (
    <View style={[styles.figure, { width }]}>
      <View style={{ backgroundColor: theme.surface, borderRadius: theme.radius.md, borderCurve: "continuous", overflow: "hidden" }}>
        {picture ? (
          onOpen ? <Press label={`Ampliar imagen${alt.trim() ? ": " + alt.trim() : ""}`} pressScale={0.985} onPress={onOpen}>{picture}</Press> : picture
        ) : (
          <View style={[styles.placeholder, { aspectRatio }]}>
            <T variant="caption" tone="muted" align="center">
              {!ref ? "Vista previa de imagen" : ref === failed ? "La imagen no se pudo abrir" : "Cargando imagen…"}
            </T>
          </View>
        )}
        {handle}
      </View>
      {!!caption && <T variant="caption" tone="muted" align="center">{caption}</T>}
      {veil.lifted && <Button size="sm" variant="ghost" icon="eyeOff" style={{ alignSelf: "center" }} onPress={veil.toggle}>Volver a tapar</Button>}
    </View>
  );
}

const styles = StyleSheet.create({
  figure: { alignSelf: "center", gap: 8 },
  placeholder: { width: "100%", alignItems: "center", justifyContent: "center", minHeight: 72, padding: 10 },
});
