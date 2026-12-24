import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { hasSpacePermission, spaceChannelGroups, type ChannelGroup, type SocialSpace } from "@nhur/domain";
import { useConversationList } from "@/data/social/selectors";
import { openPasteSheet } from "@/features/packs";
import { MovedChannels } from "@/features/portability";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { useText } from "@/i18n";
import { Button, Chip, Field, routes, ScrollRow, SearchField, Sheet, toast } from "@/ui";
import { ChannelArranger } from "./channel-arranger";
import { isRoom } from "./channel-kinds";
import { ChannelList, type ChannelFilter } from "./channel-list";

/** With fewer, looking is faster than writing. */
const SEARCH_FROM = 9;

/** Channels of a Space, and arranging them for whoever may. */
export function ChannelsPart({ space }: { space: SocialSpace }) {
  const spaceId = space.id, { channels: t } = useText();
  const canManage = useSocialSelector((s) => hasSpacePermission(s, space, "manage_channels"));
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
    <View style={{ gap: 14, width: "100%", maxWidth: 760, alignSelf: "center" }}>
      {arranging ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Button icon="plus" href={routes.channelSettings(spaceId)}>{t.newChannel}</Button>
            <Button
              variant="glass"
              icon="folderPlus"
              onPress={() => setGroup({ id: randomUUID(), spaceId, name: "", position: (groups.at(-1)?.position ?? -1) + 1 })}
            >
              {t.newGroup}
            </Button>
            <Button variant="glass" icon="download" onPress={() => openPasteSheet({ spaceId })}>{t.bring}</Button>
            <Button variant="glass" icon="check" onPress={() => setEditing(false)}>{t.done}</Button>
          </View>
          <ChannelArranger spaceId={spaceId} onRenameGroup={setGroup} />
        </>
      ) : (
        <>
          {(many || !!query) && <SearchField value={query} onChangeText={setQuery} placeholder={t.search} />}
          <ScrollRow label={t.filter}>
            <Chip selected={filter === "all"} onPress={() => setFilter("all")}>{t.all}</Chip>
            <Chip selected={filter === "unread"} onPress={() => setFilter("unread")}>{waiting ? t.unreadCount(waiting) : t.unread}</Chip>
            {rooms && <Chip icon="headphones" selected={filter === "voice"} onPress={() => setFilter("voice")}>{t.voice}</Chip>}
          </ScrollRow>
          <ChannelList spaceId={spaceId} query={query} filter={filter} />
          <MovedChannels spaceId={spaceId} />
          {canManage && <Button variant="glass" icon="edit" onPress={() => setEditing(true)}>{t.arrange}</Button>}
        </>
      )}
      <Sheet
        open={!!group}
        onClose={() => setGroup(null)}
        title={group && groups.some((item) => item.id === group.id) ? t.renameGroup : t.newGroup}
        footer={
          <Button full disabled={!group?.name.trim()} onPress={() => group && void saveGroup(group)}>
            {t.save}
          </Button>
        }
      >
        <Field
          label={t.name}
          value={group?.name ?? ""}
          maxLength={40}
          counter
          onChangeText={(name) => group && setGroup({ ...group, name })}
          onSubmitEditing={() => group?.name.trim() && void saveGroup(group)}
        />
      </Sheet>
    </View>
  );
}
