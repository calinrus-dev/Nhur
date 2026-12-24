import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import type { SocialMask } from "@nhur/domain";
import { useIsMember, useMySpaces, useOwnerId } from "@/data/social/selectors";
import { useSocialSelector } from "@/features/social/social-context";
import { Button, Empty, Reveal, routes, Row, Screen, ScreenHeader, Section, Segmented, Sheet, SpaceIcon, useWide } from "@/ui";
import { MaskCard, visibleMask } from "./mask-parts";

const GAP = 12, PAGE = 24;

/** Your characters, wherever they live. */
export function MasksScreen() {
  const router = useRouter(), wide = useWide(), mySpaces = useMySpaces();
  const masks = useSocialSelector((s) => (s.masks ?? []).filter((mask) => mask.ownerId === s.ownerId && visibleMask(s, mask)));
  const spaces = useSocialSelector((s) => s.spaces.filter((space) => masks.some((mask) => mask.spaceId === space.id)));
  const [choosing, setChoosing] = useState(false);
  return (
    <Screen
      title="Tus Máscaras"
      maxWidth={wide ? 960 : 760}
      header={<ScreenHeader title="Tus Máscaras" right={mySpaces.length > 0 && <Button size="sm" icon="plus" onPress={() => setChoosing(true)}>Nueva</Button>} />}
    >
      {spaces.map((space) => (
        <Section key={space.id} title={space.name} action={<Button size="sm" variant="ghost" iconRight="chevronRight" href={routes.masks(space.id)}>Ver todas</Button>}>
          <MaskGrid masks={masks.filter((mask) => mask.spaceId === space.id)} />
        </Section>
      ))}
      {!masks.length && (
        <Empty
          icon="mask"
          title="Aún no tienes personajes"
          body={mySpaces.length ? "Una Máscara es un personaje de un Entorno. Con ella hablas en sus Canales de rol." : "Cada Máscara vive en un Entorno. Entra en uno para crear la primera."}
          action={mySpaces.length ? { children: "Crear una Máscara", icon: "plus", onPress: () => setChoosing(true) } : { children: "Descubrir Entornos", icon: "compass", href: routes.discover() }}
        />
      )}
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="¿En qué Entorno?" subtitle="Será un personaje de ese mundo y hablará en sus Canales.">
        <View style={{ marginHorizontal: -8 }}>
          {mySpaces.map((space) => (
            <Row
              key={space.id}
              title={space.name}
              left={<SpaceIcon space={space} size={40} />}
              onPress={() => {
                setChoosing(false);
                router.push(routes.editMask(space.id));
              }}
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}

/** Everyone's characters in one Space. */
export function SpaceMasks({ spaceId }: { spaceId: string }) {
  const member = useIsMember(spaceId), ownerId = useOwnerId();
  const masks = useSocialSelector((s) => (s.masks ?? []).filter((mask) => mask.spaceId === spaceId && visibleMask(s, mask)));
  const [scope, setScope] = useState<"all" | "mine">("all"), [limit, setLimit] = useState(PAGE);
  const mine = masks.filter((mask) => mask.ownerId === ownerId);
  const shown = scope === "mine" && mine.length ? mine : masks;
  if (!masks.length)
    return (
      <Empty
        icon="mask"
        title="Todavía no hay personajes"
        body={member ? "Crea el primero y habla con él en los Canales de rol." : "Entra en el Entorno para crear el tuyo."}
        action={member ? { children: "Crear una Máscara", icon: "plus", href: routes.editMask(spaceId) } : undefined}
      />
    );
  return (
    <View style={{ gap: 16 }}>
      {mine.length > 0 && mine.length < masks.length && (
        <Segmented label="Qué personajes ver" value={scope} onChange={setScope} options={[{ value: "all", label: "De todos", icon: "drama" }, { value: "mine", label: "Los tuyos", icon: "user" }]} />
      )}
      <MaskGrid masks={shown.slice(0, limit)} markOwn={scope === "all"} />
      {shown.length > limit && <Button variant="glass" full onPress={() => setLimit(limit + PAGE)}>Ver más Máscaras</Button>}
    </View>
  );
}

function MaskGrid({ masks, markOwn = false }: { masks: SocialMask[]; markOwn?: boolean }) {
  const router = useRouter(), ownerId = useOwnerId();
  const [width, setWidth] = useState(0);
  const columns = width >= 700 ? 4 : width >= 480 ? 3 : 2;
  const cardWidth = Math.floor((width - GAP * (columns - 1)) / columns);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP }}>
      {width > 0 && masks.map((mask, index) => (
        <Reveal key={mask.id} index={index}>
          <MaskCard mask={mask} width={cardWidth} tilt caption={markOwn && mask.ownerId === ownerId ? "Tuya" : undefined} onPress={() => router.push(routes.mask(mask.id))} />
        </Reveal>
      ))}
    </View>
  );
}
