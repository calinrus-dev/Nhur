import { Tabs } from "expo-router/js-tabs";
import { MainDock } from "@/features/shell/main-dock";
import { useTheme } from "@/ui";

export default function TabsLayout() {
  const theme = useTheme();
  return (
    <Tabs
      tabBar={(props) => <MainDock {...props} />}
      screenOptions={{ headerShown: false, animation: theme.motion ? "shift" : "none", sceneStyle: { backgroundColor: theme.canvas } }}
    >
      <Tabs.Screen name="global" />
      <Tabs.Screen name="spaces" />
      <Tabs.Screen name="chats" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
