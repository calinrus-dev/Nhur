import { useState } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useRouter } from "@/hooks/use-router";
import { compareChannels, hasSpacePermission, spaceChannelGroups, type ChannelGroup, type SocialChannel } from "@nhur/domain";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { ActionSheet, Button, confirm, Field, Glass, haptics, Icon, IconButton, routes, Row, Section, Sheet, springs, T, toast, useTheme } from "@/ui";
import { channelIcon } from "./channel-kinds";

const ROW = 56;
type Item = { key: string; channel: SocialChannel } | { key: string; group: ChannelGroup | null };
type Drag = { key: string; from: number; to: number } | null;

/** Flat list of groups and Channels. Moving a Channel past a group header changes its group. */
export function ChannelArranger({ spaceId, onRenameGroup }: { spaceId: string; onRenameGroup: (group: ChannelGroup) => void }) {
  const router = useRouter();
  const { mutate } = useSocialActions();
  const all = useSocialSelector((s) => s.channels.filter((channel) => channel.spaceId === spaceId).sort(compareChannels));
  const groups = useSocialSelector((s) => spaceChannelGroups(s, spaceId));
  const canArchive = useSocialSelector((s) => {
    const space = s.spaces.find((item) => item.id === spaceId);
    return !!space && hasSpacePermission(s, space, "delete_channels");
  });
  const drag = useSharedValue<Drag>(null);
  const dragY = useSharedValue(0);
  const [menu, setMenu] = useState<SocialChannel | null>(null);
  const [groupMenu, setGroupMenu] = useState<ChannelGroup | null>(null);
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null);

  const open = all.filter((channel) => !channel.archivedAt);
  const archived = all.filter((channel) => channel.archivedAt);
  const items: Item[] = [null, ...groups].flatMap((group) => [
    { key: `group:${group?.id ?? ""}`, group },
    ...open
      .filter((channel) => (groups.some((item) => item.id === channel.groupId) ? channel.groupId : null) === (group?.id ?? null))
      .map((channel) => ({ key: channel.id, channel })),
  ]);

  async function report(pending: ReturnType<typeof mutate>) {
    const result = await pending;
    if (!result.ok) toast.error(result.error.message);
    return result.ok;
  }
  function commit(next: Item[]) {
    let groupId: string | null = null, position = 0;
    const order = next.flatMap((item) => {
      if ("group" in item) {
        groupId = item.group?.id ?? null;
        position = 0;
        return [];
      }
      return [{ channelId: item.channel.id, groupId, position: position++ }];
    });
    return report(mutate({ type: "channel_arrange", spaceId, order }));
  }
  function move(from: number, to: number) {
    // Index 0 is the header of ungrouped Channels: nothing goes above it.
    const target = Math.min(items.length - 1, Math.max(1, to));
    if (target !== from) {
      const next = [...items];
      next.splice(target, 0, ...next.splice(from, 1));
      void commit(next);
    }
    drag.set(null);
  }
  function moveGroup(group: ChannelGroup, direction: 1 | -1) {
    const next = [...groups];
    const index = next.findIndex((item) => item.id === group.id);
    next.splice(index + direction, 0, ...next.splice(index, 1));
    next.forEach((item, position) => {
      if (item.position !== position) void report(mutate({ type: "channel_group_save", group: { ...item, position } }));
    });
  }
  async function removeGroup(group: ChannelGroup) {
    const sure = await confirm({ title: `¿Quitar «${group.name}»?`, body: "Sus Canales se conservan y quedan sin grupo.", action: "Quitar grupo", danger: true });
    if (sure) void report(mutate({ type: "channel_group_remove", groupId: group.id }));
  }
  async function archive(channel: SocialChannel, value: boolean) {
    if (value && !(await confirm({ title: `¿Archivar «${channel.name}»?`, body: "Deja de verse, conserva sus mensajes y puedes recuperarlo.", action: "Archivar", danger: true }))) return;
    if (await report(mutate({ type: "channel_archive", channelId: channel.id, archived: value, at: new Date().toISOString() })))
      toast.success(value ? "Canal archivado" : "Canal recuperado");
  }
  async function saveName() {
    if (!rename) return;
    if (await report(mutate({ type: "channel_update", channelId: rename.id, patch: { name: rename.name.trim() } }))) setRename(null);
  }
  const menuIndex = items.findIndex((item) => item.key === menu?.id);
  const groupIndex = groups.findIndex((item) => item.id === groupMenu?.id);

  return (
    <>
      <T variant="caption" tone="muted">Mantén pulsado el asa para arrastrar, o usa las flechas.</T>
      <Glass style={{ padding: 6 }}>
        <View style={{ height: items.length * ROW }}>
          {items.map((item, index) => (
            <ArrangeRow key={item.key} item={item} index={index} last={items.length - 1} drag={drag} dragY={dragY} onDrop={move} onMenu={() => ("group" in item ? setGroupMenu(item.group) : setMenu(item.channel))} />
          ))}
        </View>
      </Glass>
      {archived.length > 0 && (
        <Section title="Archivados" subtitle="Conservan sus mensajes">
          <Glass style={{ padding: 6 }}>
            {archived.map((channel) => (
              <Row
                key={channel.id}
                title={channel.name}
                icon={channelIcon(channel)}
                right={canArchive ? <Button size="sm" variant="ghost" icon="restore" onPress={() => void archive(channel, false)}>Recuperar</Button> : null}
              />
            ))}
          </Glass>
        </Section>
      )}
      <ActionSheet
        open={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.name}
        actions={
          menu
            ? [
                { label: "Renombrar", icon: "edit", onPress: () => setRename({ id: menu.id, name: menu.name }) },
                { label: "Ajustes del Canal", icon: "sliders", onPress: () => router.push(routes.channelSettings(spaceId, menu.id)) },
                menuIndex > 1 && { label: "Subir", icon: "up", onPress: () => move(menuIndex, menuIndex - 1) },
                menuIndex < items.length - 1 && { label: "Bajar", icon: "down", onPress: () => move(menuIndex, menuIndex + 1) },
                canArchive && { label: "Archivar", icon: "archive", danger: true, onPress: () => void archive(menu, true) },
              ]
            : []
        }
      />
      <ActionSheet
        open={!!groupMenu}
        onClose={() => setGroupMenu(null)}
        title={groupMenu?.name}
        actions={
          groupMenu
            ? [
                { label: "Renombrar", icon: "edit", onPress: () => onRenameGroup(groupMenu) },
                groupIndex > 0 && { label: "Subir grupo", icon: "up", onPress: () => moveGroup(groupMenu, -1) },
                groupIndex < groups.length - 1 && { label: "Bajar grupo", icon: "down", onPress: () => moveGroup(groupMenu, 1) },
                { label: "Quitar grupo", icon: "trash", danger: true, onPress: () => void removeGroup(groupMenu) },
              ]
            : []
        }
      />
      <Sheet open={!!rename} onClose={() => setRename(null)} title="Renombrar Canal" footer={<Button full disabled={!rename?.name.trim()} onPress={() => void saveName()}>Guardar</Button>}>
        <Field label="Nombre" value={rename?.name ?? ""} maxLength={60} counter onChangeText={(name) => rename && setRename({ ...rename, name })} onSubmitEditing={() => void saveName()} />
      </Sheet>
    </>
  );
}

function ArrangeRow({ item, index, last, drag, dragY, onDrop, onMenu }: {
  item: Item;
  index: number;
  last: number;
  drag: SharedValue<Drag>;
  dragY: SharedValue<number>;
  onDrop: (from: number, to: number) => void;
  onMenu: () => void;
}) {
  const theme = useTheme();
  const { key } = item;
  const buzz = () => haptics.press();
  const place = useAnimatedStyle(() => {
    const current = drag.get();
    if (current?.key === key)
      return { zIndex: 10, transform: [{ translateY: current.from * ROW + dragY.get() }, { scale: 1.02 }] };
    let slot = index;
    if (current) {
      if (index > current.from && index <= current.to) slot--;
      else if (index < current.from && index >= current.to) slot++;
    }
    return { zIndex: 0, transform: [{ translateY: withSpring(slot * ROW, springs.smooth) }, { scale: 1 }] };
  });
  const lifted = useAnimatedStyle(() => ({ opacity: drag.get()?.key === key ? 1 : 0 }));
  const pan = Gesture.Pan()
    .activateAfterLongPress(160)
    .onStart(() => {
      dragY.set(0);
      drag.set({ key, from: index, to: index });
      scheduleOnRN(buzz);
    })
    .onUpdate((event) => {
      dragY.set(event.translationY);
      const to = Math.min(last, Math.max(1, index + Math.round(event.translationY / ROW)));
      if (drag.get()?.to !== to) drag.set({ key, from: index, to });
    })
    .onEnd(() => {
      scheduleOnRN(onDrop, index, drag.get()?.to ?? index);
    })
    .onFinalize((_event, success) => {
      if (!success) drag.set(null);
    });
  return (
    <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, height: ROW, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 6 }, place]}>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", inset: 2, borderRadius: theme.radius.md, backgroundColor: theme.raised }, lifted]} />
      {"channel" in item ? (
        <>
          <GestureDetector gesture={pan} touchAction="none">
            <View accessible accessibilityLabel={`Arrastrar ${item.channel.name}`} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="drag" size={18} />
            </View>
          </GestureDetector>
          <Icon name={channelIcon(item.channel)} size={18} />
          <T variant="label" numberOfLines={1} style={{ flex: 1 }}>{item.channel.name}</T>
          <IconButton icon="up" size="sm" label={`Subir ${item.channel.name}`} disabled={index <= 1} onPress={() => onDrop(index, index - 1)} />
          <IconButton icon="down" size="sm" label={`Bajar ${item.channel.name}`} disabled={index >= last} onPress={() => onDrop(index, index + 1)} />
          <IconButton icon="more" size="sm" label={`Opciones de ${item.channel.name}`} onPress={onMenu} />
        </>
      ) : (
        <>
          <T variant="caption" weight="semibold" tone="muted" numberOfLines={1} style={{ flex: 1, paddingHorizontal: 6 }}>
            {item.group?.name ?? "Sin grupo"}
          </T>
          {item.group && <IconButton icon="more" size="sm" label={`Opciones del grupo ${item.group.name}`} onPress={onMenu} />}
        </>
      )}
    </Animated.View>
  );
}
