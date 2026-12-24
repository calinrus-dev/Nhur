import type { ComponentProps } from "react";
import { View } from "react-native";
import type { Tabs } from "expo-router/js-tabs";
import { ThemeScope, useWide, type IconName } from "@/ui";
import { openCreate } from "./create-sheet";
import { DockBar } from "./dock-bar";
import { openPlaces } from "./places";
import { signalText, useSignals } from "./unread";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];
const tabs: Record<string, { icon: IconName; label: string }> = {
  global: { icon: "global", label: "Global" },
  spaces: { icon: "spaces", label: "Entornos" },
  chats: { icon: "chats", label: "Chats" },
  profile: { icon: "user", label: "Perfil" },
};
/** Dock of the four main tabs. Wide screens use the side rail instead. */
export function MainDock({ state, navigation }: TabBarProps) {
  const wide = useWide(), { all, chats } = useSignals();
  if (wide) return null;
  return (
    <ThemeScope>
      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
        <DockBar
          label="Navegación principal"
          onCreate={() => openCreate()}
          items={state.routes.map((route, index) => ({
            key: route.name,
            ...tabs[route.name],
            active: state.index === index,
            ...(route.name === "chats" && chats > 0 ? { signal: { calls: chats, fresh: true }, news: `${chats} sin leer` } : {}),
            ...(route.name === "spaces" ? { signal: all, news: signalText(all), hint: "Mantén pulsado para ir a uno de los tuyos", onLongPress: openPlaces } : {}),
            onPress: () => {
              const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (state.index !== index && !event.defaultPrevented) navigation.navigate(route.name);
            },
          }))}
        />
      </View>
    </ThemeScope>
  );
}
