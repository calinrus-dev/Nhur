import { View } from "react-native";
import { useMySpaces } from "@/data/social/selectors";
import { Press, SpaceIcon, T } from "@/ui";
import type { Place } from "./profile-data";

/** Spaces that both share. It says at a glance what there is to talk about. */
export function InCommon({ places, onPress }: { places: Place[]; onPress: () => void }) {
  const mine = useMySpaces();
  const shared = places.filter((place) => mine.some((space) => space.id === place.space.id)).map((place) => place.space);
  if (!shared.length) return null;
  const names = shared.slice(0, 2).map((space) => space.name).join(" y ");
  return (
    <Press label={`En común: ${shared.map((space) => space.name).join(", ")}`} onPress={onPress} pressScale={0.985} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 }}>
      <View style={{ flexDirection: "row" }}>
        {shared.slice(0, 3).map((space, index) => <View key={space.id} style={{ marginLeft: index ? -9 : 0 }}><SpaceIcon space={space} size={28} /></View>)}
      </View>
      <T variant="caption" tone="muted" numberOfLines={2} style={{ flex: 1 }}>
        En común: {shared.length > 2 ? `${shared.slice(0, 2).map((space) => space.name).join(", ")} y ${shared.length - 2} más` : names}
      </T>
    </Press>
  );
}
