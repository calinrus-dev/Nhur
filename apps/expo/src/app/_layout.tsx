import { useEffect, useSyncExternalStore } from "react";
import { Platform, View } from "react-native";
import { DarkTheme, Stack, ThemeProvider as NavigationTheme, usePathname } from "expo-router";
import Head from "expo-router/head";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { colors } from "@nhur/ui";
import { SessionProvider } from "@/auth/session-provider";
import { SoundProvider } from "@/components/sound-provider";
import { SocialProvider } from "@/data/social/provider";
import { LiveNotices } from "@/features/activity/live-notices";
import { PushHost } from "@/features/activity/push";
import { ChannelMenuHost } from "@/features/channels/channel-menu";
import { RoleCeremonyHost } from "@/features/channels/role-ceremony";
import { NewChatHost } from "@/features/chat/new-chat";
import { GovernanceHost } from "@/features/governance";
import { PackHost } from "@/features/packs";
import { PortabilityHost } from "@/features/portability";
import { MemberSheetHost } from "@/features/profile/member-sheet";
import { SafetyHost } from "@/features/safety";
import { CreateHost } from "@/features/shell/create-sheet";
import { DrawerHost, EdgeSwipe } from "@/features/shell/drawer";
import { Rail } from "@/features/shell/rail";
import { ConnectionPill, FirstFrame, LoadingVeil } from "@/features/shell/status";
import { PlacesHost } from "@/features/shell/places";
import { StatusSheetHost } from "@/features/shell/status-sheet";
import { LanguageLoader } from "@/i18n";
import { DevicePrefsLoader } from "@/hooks/use-device-prefs";
import { CelebrationHost, ConfirmHost, GlowClockProvider, PortalHost, ThemeScope, ToastHost, useTheme, useWide } from "@/ui";
import "@/global.css";

void SplashScreen.preventAutoHideAsync().catch(() => {});
const subscribe = () => () => {};
/** The exported HTML cannot know the address parameters or the local data, so it only carries the first frame. */
const useHydrated = () => useSyncExternalStore(subscribe, () => true, () => false);
export default function RootLayout() {
  const [loaded, error] = useFonts({
    Figtree_400Regular: require("@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf"),
    Figtree_500Medium: require("@expo-google-fonts/figtree/500Medium/Figtree_500Medium.ttf"),
    Figtree_600SemiBold: require("@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf"),
    Outfit_400Regular: require("@expo-google-fonts/outfit/400Regular/Outfit_400Regular.ttf"),
    Outfit_500Medium: require("@expo-google-fonts/outfit/500Medium/Outfit_500Medium.ttf"),
    Outfit_600SemiBold: require("@expo-google-fonts/outfit/600SemiBold/Outfit_600SemiBold.ttf"),
    Outfit_700Bold: require("@expo-google-fonts/outfit/700Bold/Outfit_700Bold.ttf"),
  });
  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync();
  }, [loaded, error]);
  const hydrated = useHydrated();
  if (!loaded && !error && Platform.OS !== "web") return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <NavigationTheme value={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.background.base } }}>
          <Head>
            <title>Nhur</title>
            <meta name="description" content="Entornos, Canales y Entradas para conversar, crear y vivir otros mundos." />
            <meta name="theme-color" content={colors.background.base} />
          </Head>
          <StatusBar style="light" />
          <SessionProvider>
            <SocialProvider>
              <GlowClockProvider>
                <SoundProvider>
                  <ThemeScope>
                    {hydrated ? <Shell /> : <FirstFrame />}
                    <ConnectionPill />
                    <LoadingVeil />
                    <LanguageLoader />
                    <DevicePrefsLoader />
                    <DrawerHost />
                    <CreateHost />
                    <PlacesHost />
                    <NewChatHost />
                    <ChannelMenuHost />
                    <RoleCeremonyHost />
                    <StatusSheetHost />
                    <MemberSheetHost />
                    <GovernanceHost />
                    <PackHost />
                    <PortabilityHost />
                    <SafetyHost />
                    <ConfirmHost />
                    <PortalHost />
                    <CelebrationHost />
                    <LiveNotices />
                    <ToastHost />
                  </ThemeScope>
                </SoundProvider>
              </GlowClockProvider>
            </SocialProvider>
          </SessionProvider>
        </NavigationTheme>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

/** Before entering there is nothing to navigate to. */
const outside = new Set(["/", "/auth-callback", "/forgot-password", "/reset-password", "/onboarding"]);
/** Siblings of one place fade. Going deeper keeps the platform transition. */
const siblings = ["space", "channels", "wiki", "space-members"] as const;
function Shell() {
  const theme = useTheme(), wide = useWide(), pathname = usePathname();
  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: theme.canvas }}>
      {wide && !outside.has(pathname) && <Rail />}
      {!outside.has(pathname) && <PushHost />}
      <EdgeSwipe key="content">
        <Stack
          screenOptions={{
            headerShown: false,
            animation: theme.motion ? "default" : "none",
            fullScreenGestureEnabled: true,
            contentStyle: { backgroundColor: theme.canvas },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ animation: theme.motion ? "fade" : "none" }} />
          {siblings.map((name) => (
            <Stack.Screen key={name} name={name} options={{ animation: theme.motion ? "fade" : "none", animationDuration: 180 }} />
          ))}
          <Stack.Screen name="compose" options={{ animation: theme.motion ? "slide_from_bottom" : "none" }} />
        </Stack>
      </EdgeSwipe>
    </View>
  );
}
