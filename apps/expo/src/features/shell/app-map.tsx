import { View } from "react-native";
import { changeDevicePrefs, useDevicePrefs, useDevicePrefsReady } from "@/hooks/use-device-prefs";
import { Button, Card, Icon, T, useTheme, type IconName } from "@/ui";

const places: { icon: IconName; title: string; line: string }[] = [
  { icon: "global", title: "Global es la plaza", line: "Lo que publica la gente de todo Nhur." },
  { icon: "spaces", title: "Cada Entorno es una casa", line: "Con sus Canales para hablar, su wiki y su gente." },
  { icon: "chats", title: "Los Chats son tuyos", line: "Mensajes privados, solo con quien tú eliges." },
];
/** The whole app in three lines. */
export function AppMap() {
  const theme = useTheme();
  return (
    <View style={{ gap: 14 }}>
      {places.map(({ icon, title, line }) => (
        <View key={icon} style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
          <View style={{ width: 42, height: 42, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}>
            <Icon name={icon} size={21} color={theme.accentInk} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="label" weight="semibold">{title}</T>
            <T variant="caption" tone="muted">{line}</T>
          </View>
        </View>
      ))}
    </View>
  );
}
/** Shown until it is closed once. Afterwards it stays in Settings, in Help. */
export function FirstMap() {
  const seen = useDevicePrefs((prefs) => prefs.mapSeen), ready = useDevicePrefsReady();
  if (!ready || seen) return null;
  return (
    <Card>
      <T variant="heading">Así se mueve uno por aquí</T>
      <AppMap />
      <Button size="sm" variant="glass" onPress={() => changeDevicePrefs(() => ({ mapSeen: true }))}>Entendido</Button>
    </Card>
  );
}
