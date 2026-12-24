import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { maskIsShut, ratingRole, type SocialMask } from "@nhur/domain";
import { openCopySheet } from "@/features/packs";
import { openExport } from "@/features/portability";
import { openReport, RateSheet, RatingBadge, Unavailable, useVeil, Veil } from "@/features/safety";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { useIsMember, useMember, useOwnerId, useSpace, useSpaceChannels } from "@/data/social/selectors";
import {
  ActionSheet, Avatar, Button, confirm, CoverHeader, Empty, Halo, IconButton, MemberAvatar, Reveal, routes, Row, Screen, ScreenHeader, Sheet, T, toast, useWide,
} from "@/ui";
import { MaskSections, visibleMask } from "./mask-parts";
import { openMemberSheet } from "./member-sheet";
import { pinToProfile, unpinFromProfile, useIsPinned } from "./use-identity";

/** Portrait, name and motto. Shared with the preview of the editor. */
export function MaskIdentity({ mask }: { mask: SocialMask }) {
  return (
    <>
      <CoverHeader picture={mask.cover} height={300}>
        <View style={{ width: 132, height: 132 }}>
          <Halo size={260} color={mask.color} />
          <Avatar name={mask.name || "Máscara"} picture={mask.avatar} color={mask.color} size={132} ring="glow" />
        </View>
      </CoverHeader>
      <View style={{ gap: 6 }}>
        <T variant="display">{mask.name || "Sin nombre"}</T>
        {!!mask.tagline && <T variant="subheading" tone="accent" weight="regular" style={{ fontStyle: "italic" }}>«{mask.tagline}»</T>}
      </View>
    </>
  );
}

export function MaskScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const wide = useWide();
  const ownerId = useOwnerId();
  const mask = useSocialSelector((s) => s.masks?.find((item) => item.id === id && visibleMask(s, item) && !maskIsShut(s, item)));
  const space = useSpace(mask?.spaceId);
  const isMember = useIsMember(mask?.spaceId);
  const channels = useSpaceChannels(mask?.spaceId);
  const player = useMember(mask?.ownerId ?? "", mask?.spaceId);
  const { mutate } = useSocialActions();
  const [choosing, setChoosing] = useState(false), [menu, setMenu] = useState(false);
  const [rating, setRating] = useState(false), veil = useVeil(`mask:${id}`, mask?.rating, mask?.ownerId === ownerId);
  const mayRate = useSocialSelector((s) => !!id && !!ratingRole(s, { kind: "mask", id })), canRate = useAreaReady("age") && mayRate;
  const pinned = useIsPinned({ kind: "mask", id: id ?? "" });

  if (!mask)
    return (
      <Screen title="Máscara" header={<ScreenHeader title="Máscara" />}>
        <Unavailable target={{ kind: "mask", id: id ?? "" }}>
          <Empty icon="mask" title="Máscara no encontrada" body="Puede que se haya eliminado o que no tengas acceso." action={{ children: "Ver la galería", href: routes.masks() }} />
        </Unavailable>
      </Screen>
    );

  const own = mask.ownerId === ownerId;
  const playable = channels
    .filter((channel) => channel.features?.masks !== "off" && channel.kind !== "voice" && channel.kind !== "stage")
    .sort((a, b) => Number(b.kind === "roleplay") - Number(a.kind === "roleplay"));
  const remove = async () => {
    const accepted = await confirm({ title: `¿Eliminar a ${mask.name}?`, body: "Se borra la ficha. Lo que ya escribió seguirá en los Canales.", action: "Eliminar Máscara", danger: true });
    if (!accepted) return;
    const result = await mutate({ type: "mask_remove", maskId: mask.id });
    if (!result.ok) return toast.error(result.error.message);
    toast.success("Máscara eliminada.");
    if (router.canGoBack()) router.back();
    else router.replace(routes.masks(mask.spaceId));
  };

  return (
    <Screen
      title={mask.name}
      spaceId={mask.spaceId}
      theme={{ accent: mask.color }}
      maxWidth={wide ? 860 : 760}
      header={
        <ScreenHeader
          title={mask.name}
          subtitle={space?.name}
          right={
            <>
              {own && <IconButton icon="edit" label="Editar Máscara" variant="glass" href={routes.editMask(mask.spaceId, mask.id)} />}
              <IconButton icon="more" label="Más opciones" variant="glass" onPress={() => setMenu(true)} />
            </>
          }
        />
      }
    >
      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={mask.name}
        actions={[
          own && { label: pinned ? "Quitar de mi perfil" : "Fijar en mi perfil", icon: pinned ? "pinOff" : "pin", onPress: () => void (pinned ? unpinFromProfile : pinToProfile)({ kind: "mask", id: mask.id }) },
          { label: "Copiar", hint: own ? "A otro Entorno, o su ficha como plantilla" : "Su ficha en blanco, para un personaje tuyo", icon: "copy", onPress: () => openCopySheet({ kind: "mask", maskId: mask.id, as: own ? "character" : "sheet" }) },
          own && { label: "Guardar una copia", icon: "archive", onPress: () => openExport({ kind: "mask", id: mask.id }) },
          canRate && { label: mask.rating ? "Cambiar el aviso" : "Poner un aviso", icon: "shield", onPress: () => setRating(true) },
          !own && { label: "Denunciar", icon: "flag", danger: true, onPress: () => openReport({ kind: "person", id: mask.ownerId, spaceId: mask.spaceId }) },
          own && { label: "Eliminar", icon: "trash", danger: true, onPress: () => void remove() },
        ]}
      />
      <Veil id={`mask:${mask.id}`} rating={mask.rating} own={own} style={{ minHeight: 260 }}>
        <MaskIdentity mask={mask} />
        <RatingBadge rating={mask.rating} />
      </Veil>
      <Reveal>
        <Row
          title={own ? "La interpretas tú" : `La interpreta ${player.name}`}
          subtitle={space?.name}
          left={<MemberAvatar userId={mask.ownerId} spaceId={mask.spaceId} size={40} />}
          onPress={() => openMemberSheet(mask.ownerId, mask.spaceId)}
        />
      </Reveal>
      {isMember ? (
        <Button full size="lg" icon="chat" onPress={() => setChoosing(true)}>
          {own ? "Hablar con esta Máscara" : "Ir a un Canal para hablarle"}
        </Button>
      ) : (
        <Button full size="lg" icon="leave" iconRight="chevronRight" href={routes.space(mask.spaceId)}>Unirte al Entorno</Button>
      )}
      {!veil.covered && <MaskSections mask={mask} />}
      <RateSheet target={{ kind: "mask", id: mask.id }} open={rating} onClose={() => setRating(false)} />
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Elige un Canal" subtitle={space?.name}>
        {playable.map((channel) => (
          <Row
            key={channel.id}
            title={channel.name}
            subtitle={channel.description}
            icon={channel.kind === "roleplay" ? "drama" : "hash"}
            onPress={() => {
              setChoosing(false);
              router.push(routes.chat(channel.id, own ? mask.id : undefined));
            }}
          />
        ))}
        {!playable.length && <Empty icon="chat" title="Sin Canales para personajes" body="Este Entorno todavía no tiene Canales que admitan Máscaras." />}
      </Sheet>
    </Screen>
  );
}
