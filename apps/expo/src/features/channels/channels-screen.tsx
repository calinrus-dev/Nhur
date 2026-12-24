import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import { hasSpacePermission, spaceChannelGroups, type ChannelGroup } from "@nhur/domain";
import { useConversationList, useSpace } from "@/data/social/selectors";
import { openPasteSheet } from "@/features/packs";
import { MovedChannels } from "@/features/portability";
import { SpaceHeader } from "@/features/shell/headers";
import { SpaceDock } from "@/features/shell/space-dock";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { Button, Chip, Empty, Field, IconButton, routes, Screen, ScreenHeader, ScrollRow, SearchField, Sheet, toast } from "@/ui";
import { ChannelArranger } from "./channel-arranger";
import { isRoom } from "./channel-kinds";
import { ChannelList, type ChannelFilter } from "./channel-list";

/** With fewer, looking is faster than writing. */
const SEARCH_FROM = 9;

export function ChannelsScreen() {
  const { space: spaceId = "" } = useLocalSearchParams<{ space?: string }>();
  const space = useSpace(spaceId);
  const canManage = useSocialSelector((s) => {
    const found = s.spaces.find((item) => item.id === spaceId);
    return !!found && hasSpacePermission(s, found, "manage_channels");
  });
  const groups = useSocialSelector((s) => spaceChannelGroups(s, spaceId));
  const { mutate } = useSocialActions();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ChannelFilter>("all");
  const waiting = useConversationList(spaceId).filter((conversation) => conversation.unread > 0).length;
  const many = useSocialSelector((s) => s.channels.filter((channel) => channel.spaceId === spaceId && !channel.archivedAt).length >= SEARCH_FROM);
  const rooms = useSocialSelector((s) => s.channels.some((channel) => channel.spaceId === spaceId && !channel.archivedAt && isRoom(channel)));
  const [editing, setEditing] = useState(false);
  const [group, setGroup] = useState<ChannelGroup | null>(null);
  const arranging = editing && canManage;

  async function saveGroup(draft: ChannelGroup) {
    const result = await mutate({ type: "channel_group_save", group: { ...draft, name: draft.name.trim() } });
    if (result.ok) setGroup(null);
    else toast.error(result.error.message);
  }

  return (
    <Screen
      title="Canales"
      spaceId={spaceId}
      dock={space ? <SpaceDock spaceId={spaceId} active="channels" /> : false}
      header={
        space ? (
          <SpaceHeader
            space={space}
            section="Canales"
            right={canManage && <IconButton icon={editing ? "check" : "edit"} label={editing ? "Terminar de organizar" : "Organizar Canales"} variant="glass" selected={editing} onPress={() => setEditing(!editing)} />}
          />
        ) : <ScreenHeader title="Canales" fallback={routes.spaces()} />
      }
      contentStyle={{ gap: 14, paddingBottom: 120 }}
    >
      {!space ? (
        <Empty icon="spaces" title="Entorno no disponible" body="Puede que ya no tengas acceso." action={{ children: "Ver Entornos", href: routes.spaces() }} />
      ) : arranging ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Button icon="plus" href={routes.channelSettings(spaceId)}>Nuevo Canal</Button>
            <Button
              variant="glass"
              icon="folderPlus"
              onPress={() => setGroup({ id: randomUUID(), spaceId, name: "", position: (groups.at(-1)?.position ?? -1) + 1 })}
            >
              Nuevo grupo
            </Button>
            <Button variant="glass" icon="download" onPress={() => openPasteSheet({ spaceId })}>Traer</Button>
          </View>
          <ChannelArranger spaceId={spaceId} onRenameGroup={setGroup} />
        </>
      ) : (
        <>
          {(many || !!query) && <SearchField value={query} onChangeText={setQuery} placeholder="Buscar Canales" />}
          <ScrollRow label="Filtrar Canales">
            <Chip selected={filter === "all"} onPress={() => setFilter("all")}>Todos</Chip>
            <Chip selected={filter === "unread"} onPress={() => setFilter("unread")}>{waiting ? `Sin leer · ${waiting}` : "Sin leer"}</Chip>
            {rooms && <Chip icon="headphones" selected={filter === "voice"} onPress={() => setFilter("voice")}>Voz</Chip>}
          </ScrollRow>
          <ChannelList spaceId={spaceId} query={query} filter={filter} />
          <MovedChannels spaceId={spaceId} />
        </>
      )}
      <Sheet
        open={!!group}
        onClose={() => setGroup(null)}
        title={group && groups.some((item) => item.id === group.id) ? "Renombrar grupo" : "Nuevo grupo"}
        footer={
          <Button full disabled={!group?.name.trim()} onPress={() => group && void saveGroup(group)}>
            Guardar
          </Button>
        }
      >
        <Field
          label="Nombre"
          value={group?.name ?? ""}
          maxLength={40}
          counter
          onChangeText={(name) => group && setGroup({ ...group, name })}
          onSubmitEditing={() => group?.name.trim() && void saveGroup(group)}
        />
      </Sheet>
    </Screen>
  );
}
