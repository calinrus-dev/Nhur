import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { videoEmbed } from "@nhur/blocks";
import { accentGradient, gradient, Icon, Press, T, useTheme } from "@/ui";

export function VideoEmbed({ url }: { url: string }) {
  const [playing, setPlaying] = useState(false);
  const theme = useTheme(), video = videoEmbed(url);
  if (!video) return <T variant="callout" tone="muted">Añade una dirección de YouTube o Vimeo.</T>;
  return (
    <View style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: theme.radius.lg, overflow: "hidden", backgroundColor: theme.surface }}>
      {playing ? (
        <iframe
          title={"Vídeo de " + video.provider}
          src={video.src + "?autoplay=1"}
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ width: "100%", height: "100%", border: 0 }}
        />
      ) : (
        <Press label={`Reproducir vídeo de ${video.provider}`} pressScale={1} onPress={() => setPlaying(true)} style={[s.cover, gradient(`radial-gradient(circle at 50% 45%, ${theme.washStrong} 0%, rgba(0, 0, 0, 0) 70%)`)]}>
          <View style={[s.play, { backgroundColor: theme.accent }, accentGradient(theme)]}><Icon name="play" size={26} color={theme.onAccent} filled /></View>
          <T variant="caption" tone="muted">Al reproducirlo te conectas con {video.provider}</T>
        </Press>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  cover: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  play: { width: 62, height: 62, borderRadius: 31, alignItems: "center", justifyContent: "center", paddingLeft: 4 },
});
