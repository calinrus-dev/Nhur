import { useState } from "react";
import { View } from "react-native";
import { languageName, type SocialSpace } from "@nhur/domain";
import { RatingBadge } from "@/features/safety";
import { Badge, Button, T } from "@/ui";

/** What a Space is about, before joining and in its menu. */
export function About({ space, rules = false }: { space: SocialSpace; rules?: boolean }) {
  const [open, setOpen] = useState(false);
  const long = space.description.length > 130;
  return (
    <View style={{ gap: 10 }}>
      <T tone="muted" numberOfLines={open || !long ? undefined : 3}>{space.description}</T>
      {long && <Button size="sm" variant="ghost" onPress={() => setOpen(!open)} style={{ paddingHorizontal: 0 }}>{open ? "Ver menos" : "Seguir leyendo"}</Button>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
        {space.visibility === "private" && <Badge icon="lock">Privado</Badge>}
        <Badge icon="compass">{space.category}</Badge>
        {!!space.presentation?.language && <Badge icon="global">{languageName(space.presentation.language)}</Badge>}
        {space.presentation?.tags?.map((tag) => <Badge key={tag}>{`#${tag}`}</Badge>)}
        <RatingBadge rating={space.presentation?.rating} />
      </View>
      {rules && space.rules.length > 0 && <T variant="heading">Normas</T>}
      {rules && space.rules.map((rule, index) => (
        <View key={index} style={{ flexDirection: "row", gap: 12 }}>
          <T variant="subheading" tone="accent">{index + 1}</T>
          <T style={{ flex: 1 }}>{rule}</T>
        </View>
      ))}
    </View>
  );
}
