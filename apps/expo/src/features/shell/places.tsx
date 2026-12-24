import { useState } from "react";
import { View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { create } from "zustand";
import { foldText, type SocialSpace } from "@nhur/domain";
import { useMySpaces } from "@/data/social/selectors";
import { Button, Icon, Press, routes, SearchField, Sheet, SpaceIcon, T, useTheme, type IconName } from "@/ui";
import { useCurrentSpaceId } from "./current-space";
import { SignalMark } from "./signal-mark";
import { signalText, useSignals, type Signal } from "./unread";

const usePlaces = create<{ open: boolean }>(() => ({ open: false }));
/** The way out of a Space and into another, from anywhere. */
export const openPlaces = () => usePlaces.setState({ open: true });
const close = () => usePlaces.setState({ open: false });

/** With fewer, a search box would be in the way. */
const SEARCH_FROM = 9;
export function PlacesHost() {
  const { open } = usePlaces();
  return <Sheet open={open} onClose={close} title="Ir a"><Places /></Sheet>;
}
function Places() {
  const router = useRouter(), spaces = useMySpaces(), signals = useSignals(), current = useCurrentSpaceId();
  const [query, setQuery] = useState("");
  const words = foldText(query.trim());
  const out = (href: Href) => {
    close();
    router.dismissTo(href);
  };
  const enter = (space: SocialSpace) => {
    close();
    // From one Space to another, Back still leads outside.
    if (current) router.replace(routes.space(space.id));
    else router.push(routes.space(space.id));
  };
  return (
    <>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Tab icon="global" title="Global" onPress={() => out(routes.global())} />
        <Tab icon="chats" title="Chats" signal={{ calls: signals.chats, fresh: signals.chats > 0 }} onPress={() => out(routes.chats())} />
        <Tab icon="user" title="Perfil" onPress={() => out(routes.profile())} />
      </View>
      <T variant="label" tone="muted">Tus Entornos</T>
      {spaces.length >= SEARCH_FROM && <SearchField value={query} onChangeText={setQuery} placeholder="Buscar entre los tuyos" />}
      {spaces.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12 }}>
          {spaces.filter((space) => foldText(space.name).includes(words)).map((space) => (
            <SpaceTile key={space.id} space={space} signal={signals.spaces[space.id]} here={space.id === current} onPress={() => enter(space)} />
          ))}
        </View>
      ) : (
        <T tone="muted">Aún no estás en ninguno. Encuentra uno que te guste o crea el tuyo.</T>
      )}
      <Button variant="glass" icon="compass" onPress={() => out(routes.discover())}>Descubrir más Entornos</Button>
    </>
  );
}
function Tab({ icon, title, signal, onPress }: { icon: IconName; title: string; signal?: Signal; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press label={signal?.calls ? `${title}, ${signal.calls} sin leer` : title} onPress={onPress} style={{ flex: 1, minHeight: 72, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.fill }}>
      <View>
        <Icon name={icon} size={22} color={theme.ink} />
        <SignalMark signal={signal} style={{ position: "absolute", top: -8, left: 14 }} />
      </View>
      <T variant="caption" weight="medium">{title}</T>
    </Press>
  );
}
function SpaceTile({ space, signal, here, onPress }: { space: SocialSpace; signal?: Signal; here: boolean; onPress: () => void }) {
  return (
    <Press label={[space.name, here && "estás aquí", signalText(signal)].filter(Boolean).join(", ")} selected={here} onPress={onPress} style={{ width: "25%", alignItems: "center", gap: 6, paddingVertical: 4 }}>
      <View>
        <SpaceIcon space={space} size={54} active={here} />
        <SignalMark signal={signal} style={{ position: "absolute", top: -4, right: -5 }} />
      </View>
      <T variant="caption" tone={signal || here ? "ink" : "muted"} weight={here ? "semibold" : "regular"} align="center" numberOfLines={1} style={{ width: "100%" }}>{here ? "Aquí" : space.name}</T>
    </Press>
  );
}
