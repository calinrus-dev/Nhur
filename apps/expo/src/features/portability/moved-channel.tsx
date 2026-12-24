import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { forwardOf, type ChannelForward } from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { Button, Card, Icon, routes, Section, T, toast, useTheme } from "@/ui";

function useFollow() {
  const store = useSocialStore(), { mutate } = useSocialActions(), router = useRouter();
  return async ({ channelId, toSpaceId, toChannelId, toName }: ChannelForward) => {
    const result = await mutate({ type: "channel_follow", channelId });
    if (!result.ok) return toast.error(result.error.message);
    // With an account, a private Space arrives a moment later.
    if (!store.getState().spaces.some((space) => space.id === toSpaceId)) return toast.info(`Ya puedes entrar en «${toName}». Aparecerá enseguida entre tus Entornos.`);
    router.push(toChannelId ? routes.chat(toChannelId) : routes.space(toSpaceId));
  };
}
/** Where an archived Channel went. Draws nothing for the rest. */
export function MovedChannel({ channelId }: { channelId: string }) {
  const theme = useTheme(), follow = useFollow();
  const forward = useSocialSelector((s) => forwardOf(s, channelId)), name = useSocialSelector((s) => s.channels.find((channel) => channel.id === channelId)?.name);
  const archived = useSocialSelector((s) => s.channels.some((channel) => channel.id === channelId && !!channel.archivedAt));
  if (!forward || !archived) return null;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Icon name="move" size={20} color={theme.accentInk} />
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="label" weight="semibold" numberOfLines={1}>{name ?? "Canal"}</T>
          <T variant="caption" tone="muted" numberOfLines={2}>{forward.toChannelId ? `Se ha mudado a otro Entorno, como «${forward.toName}».` : `Ahora es un Entorno: «${forward.toName}».`}</T>
        </View>
        <Button size="sm" onPress={() => void follow(forward)}>Entrar</Button>
      </View>
    </Card>
  );
}
/** Channels of a Space that now live somewhere else. */
export function MovedChannels({ spaceId }: { spaceId: string }) {
  const moved = useSocialSelector((s) => (s.channelForwards ?? []).filter((row) => row.spaceId === spaceId && s.channels.some((channel) => channel.id === row.channelId && !!channel.archivedAt)).map((row) => row.channelId));
  if (!moved.length) return null;
  return <Section title="Se han mudado">{moved.map((id) => <MovedChannel key={id} channelId={id} />)}</Section>;
}
