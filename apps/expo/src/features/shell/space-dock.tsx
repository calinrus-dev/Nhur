import { useRouter } from "expo-router";
import { useSpace } from "@/data/social/selectors";
import { routes, SpaceIcon, useWide, type IconName } from "@/ui";
import { openCreate } from "./create-sheet";
import { DockBar } from "./dock-bar";
import { openPlaces } from "./places";
import { signalText, useSignals } from "./unread";

export type SpaceTab = "home" | "channels" | "wiki" | "members";
const tabs: { key: SpaceTab; icon: IconName; label: string; to: (space: string) => ReturnType<typeof routes.space> }[] = [
  { key: "home", icon: "home", label: "Inicio", to: routes.space },
  { key: "channels", icon: "hash", label: "Canales", to: routes.channels },
  { key: "wiki", icon: "books", label: "Wiki", to: (space) => routes.wiki(space) },
  { key: "members", icon: "users", label: "Miembros", to: routes.spaceMembers },
];
/** Floating navigation inside a Space. Hidden on wide screens, where the side panel does its job. */
export function SpaceDock({ spaceId, active }: { spaceId: string; active: SpaceTab }) {
  const router = useRouter(), wide = useWide(), space = useSpace(spaceId), signal = useSignals().spaces[spaceId];
  if (wide || !space) return null;
  return (
    <DockBar
      label={`Navegación de ${space.name}`}
      onCreate={() => openCreate(spaceId)}
      items={tabs.map(({ key, icon, label, to }) => ({
        key,
        icon,
        label,
        active: key === active,
        // Its own picture, so a glance at the bar says whose house this is.
        ...(key === "home" ? { picture: <SpaceIcon space={space} size={26} active={active === "home"} />, hint: "Mantén pulsado para ir a otro sitio", onLongPress: openPlaces } : {}),
        ...(key === "channels" ? { signal, news: signalText(signal) } : {}),
        // Replaces instead of stacking, so Back leaves the Space in one step.
        onPress: () => key !== active && router.replace(to(spaceId)),
      }))}
    />
  );
}
