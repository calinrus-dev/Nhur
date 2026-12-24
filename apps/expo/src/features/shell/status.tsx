import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Brand } from "@/components/brand";
import { useSocialActions, useSocialStatus } from "@/features/social/social-context";
import { Backdrop, Button, Glass, Halo, Icon, T, useTheme } from "@/ui";

/** What the exported HTML shows before the app takes over. */
export function FirstFrame() {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.canvas }}>
      <Brand compact size={56} />
    </View>
  );
}

/** Covers the app while the local data opens, so nothing flashes empty. */
export function LoadingVeil() {
  const { ready, error } = useSocialStatus();
  const { reopenStore } = useSocialActions();
  const [late, setLate] = useState(false);
  useEffect(() => {
    // Local data usually opens in a few milliseconds: only a slow start deserves a screen.
    const timer = setTimeout(() => setLate(true), 220);
    return () => clearTimeout(timer);
  }, []);
  if (ready || (!late && !error)) return null;
  return (
    <Animated.View exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", gap: 22 }]}>
      <Backdrop />
      <View style={{ width: 84, height: 84, alignItems: "center", justifyContent: "center" }}>
        <Halo size={260} />
        <Brand compact size={56} />
      </View>
      {error && (
        <Animated.View entering={FadeInDown} style={{ alignItems: "center", gap: 14, paddingHorizontal: 32, maxWidth: 420 }}>
          <T tone="muted" align="center">{error}</T>
          <Button icon="refresh" onPress={reopenStore} style={{ alignSelf: "center" }}>Volver a intentar</Button>
        </Animated.View>
      )}
    </Animated.View>
  );
}

/** Tells when changes are waiting. Short drops of the connection stay silent. */
export function ConnectionPill() {
  const theme = useTheme(), insets = useSafeAreaInsets();
  const { demo, ready, online, error } = useSocialStatus();
  const { sync } = useSocialActions();
  const waiting = ready && !demo && (!online || !!error);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(waiting), waiting ? 2500 : 0);
    return () => clearTimeout(timer);
  }, [waiting]);
  if (!shown) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: "center", paddingTop: insets.top + 64 }]}>
      <Animated.View entering={FadeIn} exiting={FadeOut}>
        <Glass overlay radius={18} style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 36, paddingLeft: 12, paddingRight: online ? 4 : 14 }}>
          <Icon name={online ? "alert" : "refresh"} size={15} color={theme.warning} />
          <T variant="caption">{online ? "Hay cambios sin enviar" : "Sin conexión. Se guarda aquí"}</T>
          {online && <Button size="sm" variant="ghost" onPress={() => void sync()}>Reintentar</Button>}
        </Glass>
      </Animated.View>
    </View>
  );
}
