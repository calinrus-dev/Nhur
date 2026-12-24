import { View } from "react-native";
import { useLocalSearchParams, type Href } from "expo-router";
import { useSocialStatus } from "@/features/social/social-context";
import { Empty, FooterBar, Screen, ScreenHeader, Skeleton } from "@/ui";
import { PackBody, PackButtons, usePack } from "./pack-sheet";

const library = "/library?tab=packs" as Href;
/** Address of a pack. The ones of the house open for anybody; the own ones, on the device that keeps them. */
export function PackScreen() {
  const { id = "" } = useLocalSearchParams<{ id?: string }>(), pack = usePack(id), { ready } = useSocialStatus();
  return (
    <Screen title={pack?.title ?? "Pack"} header={<ScreenHeader title={pack?.title ?? "Pack"} fallback={library} />} footer={pack && <FooterBar><PackButtons pack={pack} /></FooterBar>}>
      {pack ? <View style={{ gap: 14 }}><PackBody pack={pack} /></View>
        : ready ? <Empty icon="gift" title="Este pack no está aquí" body="Pide su código a quien te lo ha pasado y tráelo a tu Biblioteca." action={{ children: "Ir a la Biblioteca", href: library }} />
        : <Skeleton height={136} />}
    </Screen>
  );
}
