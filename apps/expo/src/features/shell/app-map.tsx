import { View } from "react-native";
import { useText } from "@/i18n";
import { changeDevicePrefs, useDevicePrefs, useDevicePrefsReady } from "@/hooks/use-device-prefs";
import { Button, Card, Icon, T, useTheme } from "@/ui";

/** The whole app in three lines. */
export function AppMap() {
  const theme = useTheme(), { map } = useText().shell;
  return (
    <View style={{ gap: 14 }}>
      {(["global", "spaces", "chats"] as const).map((place) => (
        <View key={place} style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
          <View style={{ width: 42, height: 42, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}>
            <Icon name={place} size={21} color={theme.accentInk} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="label" weight="semibold">{map[place][0]}</T>
            <T variant="caption" tone="muted">{map[place][1]}</T>
          </View>
        </View>
      ))}
    </View>
  );
}
/** Shown until it is closed once. Afterwards it stays in Settings, in Help. */
export function FirstMap() {
  const seen = useDevicePrefs((prefs) => prefs.mapSeen), ready = useDevicePrefsReady(), { map } = useText().shell;
  if (!ready || seen) return null;
  return (
    <Card>
      <T variant="heading">{map.title}</T>
      <AppMap />
      <Button size="sm" variant="glass" onPress={() => changeDevicePrefs(() => ({ mapSeen: true }))}>{map.done}</Button>
    </Card>
  );
}
