import { StyleSheet, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { videoEmbed } from "@nhur/blocks";
import { accentGradient, gradient, Icon, Press, T, toast, useTheme } from "@/ui";

export function VideoEmbed({ url }: { url: string }) {
  const theme = useTheme(), video = videoEmbed(url);
  if (!video) return <T variant="callout" tone="muted">Añade una dirección de YouTube o Vimeo.</T>;
  return (
    <Press
      role="link"
      label={`Ver vídeo en ${video.provider}`}
      pressScale={0.985}
      onPress={() => void WebBrowser.openBrowserAsync(video.url).catch(() => toast.error("No se ha podido abrir el vídeo."))}
      style={[{ width: "100%", aspectRatio: 16 / 9, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: theme.surface }, gradient(`radial-gradient(circle at 50% 45%, ${theme.washStrong} 0%, rgba(0, 0, 0, 0) 70%)`)]}
    >
      <View style={[s.play, { backgroundColor: theme.accent }, accentGradient(theme)]}><Icon name="play" size={26} color={theme.onAccent} filled /></View>
      <T variant="label">Ver en {video.provider}</T>
    </Press>
  );
}
const s = StyleSheet.create({ play: { width: 62, height: 62, borderRadius: 31, alignItems: "center", justifyContent: "center", paddingLeft: 4 } });
