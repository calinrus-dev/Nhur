import { View } from "react-native";
import type { PictureRef } from "@nhur/domain";
import { pickPicture, pictureProblem } from "@/data/media/pick-picture";
import type { MediaPlace } from "@/data/media/remote-media";
import { Avatar, Button, Card, Picture, Press, toast, useTheme } from "@/ui";

/** Cover and portrait editor with the art that ships with the app as quick choices. */
export function PicturePickers({ ownerId, name, color, avatar, cover, onAvatar, onCover, place }: {
  ownerId: string;
  name: string;
  color?: string;
  avatar: PictureRef | null;
  cover: PictureRef | null;
  onAvatar: (picture: PictureRef | null) => void;
  onCover: (picture: PictureRef | null) => void;
  /** Who can see the picture. Global without it. */
  place?: MediaPlace;
}) {
  const theme = useTheme();
  const choose = async (aspect: [number, number], apply: (picture: PictureRef) => void) => {
    try {
      const picture = await pickPicture(ownerId, aspect, place);
      if (picture) apply(picture);
    } catch (reason) {
      toast.error(pictureProblem(reason));
    }
  };
  return (
    <Card>
      <Press label="Cambiar portada" pressScale={0.985} onPress={() => void choose([16, 9], onCover)}>
        <Picture source={cover} style={{ height: 128, borderRadius: theme.radius.md }} />
      </Press>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        {(["world", "valley", "dragon", "planet", "role", "pixel"] as const).map((art, index) => (
          <Press key={art} label={`Usar la portada incluida ${index + 1}`} selected={cover === `asset:${art}`} haptic="select" onPress={() => onCover(`asset:${art}`)} style={{ flexGrow: 1, flexBasis: 44, height: 44, borderRadius: theme.radius.sm, borderWidth: 2, borderColor: cover === `asset:${art}` ? theme.accent : "transparent" }}>
            <Picture source={`asset:${art}`} style={{ flex: 1, borderRadius: theme.radius.xs }} />
          </Press>
        ))}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Press label="Cambiar retrato" onPress={() => void choose([1, 1], onAvatar)}>
          <Avatar name={name} picture={avatar} color={color} size={76} ring="glow" />
        </Press>
        <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button size="sm" variant="glass" icon="camera" onPress={() => void choose([1, 1], onAvatar)}>Foto</Button>
          <Button size="sm" variant="glass" icon="image" onPress={() => void choose([16, 9], onCover)}>Portada</Button>
          {(!!avatar || !!cover) && (
            <Button size="sm" variant="ghost" onPress={() => { onAvatar(null); onCover(null); }}>Quitar ambas</Button>
          )}
        </View>
      </View>
    </Card>
  );
}
