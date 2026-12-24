import { useLocalSearchParams } from "expo-router";
import { WikiCategoryScreen } from "@/features/content/wiki-screen";
import { SpaceScreen } from "@/features/spaces/space-page";

/** The wiki is a part of its Space, and each category opens on top. */
export default function Wiki() {
  const { category } = useLocalSearchParams<{ category?: string }>();
  return category ? <WikiCategoryScreen /> : <SpaceScreen part="wiki" />;
}
