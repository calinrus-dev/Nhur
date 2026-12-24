import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { LegendList } from "@legendapp/list/react-native";
import { randomUUID } from "expo-crypto";
import { create } from "zustand";
import { foldText, groupLimits, type SocialConversation } from "@nhur/domain";
import { useConversationList } from "@/data/social/selectors";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, Chip, confirm, Empty, Field, Icon, MemberAvatar, Press, routes, Row, ScrollRow, SearchField, Sheet, T, toast, useTheme, useWide } from "@/ui";
import { useMemberNames } from "./people";

type Mode = { kind: "direct" } | { kind: "group"; id: string | null };
const useNewChat = create<{ open: boolean; mode: Mode }>(() => ({ open: false, mode: { kind: "direct" } }));
export const openNewMessage = () => useNewChat.setState({ open: true, mode: { kind: "direct" } });
/** Without `id` it starts a group; with it, changes who is in and its name. */
export const openGroup = (id: string | null = null) => useNewChat.setState({ open: true, mode: { kind: "group", id } });
const close = () => useNewChat.setState({ open: false });

/** Wide screens open private conversations next to their list. */
export function useOpenChat() {
  const router = useRouter(), wide = useWide();
  return (id: string) => router.push(wide ? routes.chats(id) : routes.chat(id));
}

export function NewChatHost() {
  const { open, mode } = useNewChat(), openChat = useOpenChat();
  const group = useSocialSelector((s) => (mode.kind === "group" && mode.id ? s.conversations?.find((item) => item.id === mode.id) : undefined));
  if (mode.kind === "group")
    return (
      <Sheet open={open} onClose={close} title={group ? "Cambiar el grupo" : "Nuevo grupo"} subtitle="Un chat privado: solo lo lee quien está dentro" size="tall" scroll={false}>
        <GroupForm key={group?.id ?? "new"} group={group} />
      </Sheet>
    );
  return (
    <Sheet open={open} onClose={close} title="Nuevo mensaje" subtitle="En privado, con una persona" size="tall" scroll={false}>
      <PeopleList
        groups
        onPick={(userId) => {
          close();
          openChat(`dm:${userId}`);
        }}
      />
    </Sheet>
  );
}

/** People this account can write to. */
function useReachable(extra: readonly string[] = []) {
  const { demo } = useSocialStatus();
  return useSocialSelector((s) => {
    const known = demo
      ? [...(s.follows ?? []), ...(s.spaceProfiles ?? []).map((profile) => profile.userId)]
      : (s.directContacts ?? []).filter((contact) => contact.canSend).map((contact) => contact.userId);
    return [...new Set([...extra, ...known])].filter((id) => id !== s.ownerId && !s.blocked.includes(id));
  });
}
function PeopleList({ onPick, chosen, groups = false, extra }: { onPick: (userId: string) => void; chosen?: readonly string[]; groups?: boolean; extra?: readonly string[] }) {
  const theme = useTheme(), ids = useReachable(extra), canGroup = useAreaReady("groups");
  const [query, setQuery] = useState("");
  // The last ones they talked to go first, so writing again takes two touches.
  const recent = useConversationList().filter((item) => item.kind === "direct").map((item) => item.id.slice(3)).filter((id) => ids.includes(id)).slice(0, 8);
  const wanted = foldText(query.trim());
  const everyone = useMemberNames(ids, null);
  const people = everyone.filter((person) => foldText(person.name).includes(wanted)).sort((a, b) => a.name.localeCompare(b.name, "es"));
  return (
    <View style={{ flex: 1, minHeight: 0, paddingHorizontal: 14, gap: 8 }}>
      <SearchField placeholder="Buscar persona" value={query} onChangeText={setQuery} />
      {!chosen && !wanted && recent.length > 0 && (
        <ScrollRow label="Hablasteis hace poco" gap={6} bleed={14}>
          {recent.map((id) => {
            const name = everyone.find((person) => person.userId === id)!.name;
            return (
              <Press key={id} label={`Escribir a ${name}`} onPress={() => onPick(id)} style={{ width: 76, alignItems: "center", gap: 7, paddingVertical: 8 }}>
                <MemberAvatar userId={id} name={name} size={56} shape="circle" />
                <T variant="caption" weight="medium" numberOfLines={1}>{name}</T>
              </Press>
            );
          })}
        </ScrollRow>
      )}
      {groups && canGroup && !wanted && <Row icon="users" title="Nuevo grupo" subtitle="Varias personas en el mismo chat" onPress={() => openGroup()} />}
      <LegendList
        data={people}
        extraData={chosen}
        keyExtractor={(person) => person.userId}
        estimatedItemSize={56}
        recycleItems
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const inside = chosen?.includes(item.userId);
          return (
            <Row
              title={item.name}
              left={<MemberAvatar userId={item.userId} name={item.name} size={42} />}
              selected={inside}
              right={chosen && <Icon name={inside ? "circleCheck" : "circle"} size={22} color={inside ? theme.accentInk : theme.inkFaint} />}
              onPress={() => onPick(item.userId)}
            />
          );
        }}
        ListEmptyComponent={<Empty icon="users" title={wanted ? "Nadie con ese nombre" : "Aún no hay nadie"} body={wanted ? "Prueba con otra parte del nombre." : "Cuando compartas Entorno con más gente, podrás escribirle desde aquí."} />}
        style={{ flex: 1 }}
      />
    </View>
  );
}

function GroupForm({ group }: { group?: SocialConversation }) {
  const { mutate } = useSocialActions(), openChat = useOpenChat();
  const before = useSocialSelector((s) => (group?.participantIds ?? []).filter((id) => id !== s.ownerId));
  const [name, setName] = useState(group?.name ?? ""), [members, setMembers] = useState(before), [busy, setBusy] = useState(false);
  const names = useMemberNames(members, null);
  // A name is a detail: without one, the group is called like its people.
  const title = name.trim() || names.map((person) => person.name).join(", ").slice(0, groupLimits.name).trim();
  const toggle = (userId: string) => setMembers((all) => (all.includes(userId) ? all.filter((id) => id !== userId) : [...all, userId]));
  async function save() {
    const id = group?.id ?? randomUUID();
    setBusy(true);
    const result = await mutate({ type: "group_save", group: { id, name: title, memberIds: members } });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    close();
    if (!group) openChat(id);
  }
  return (
    <View style={{ flex: 1, minHeight: 0, gap: 10 }}>
      <View style={{ paddingHorizontal: 14, gap: 10 }}>
        <Field accessibilityLabel="Nombre del grupo" placeholder={title || "Nombre, si quieres"} value={name} maxLength={groupLimits.name} onChangeText={setName} />
        {names.length > 0 && (
          <ScrollRow label="Quién está dentro" bleed={14}>
            {names.map((person) => <Chip key={person.userId} onRemove={() => toggle(person.userId)}>{person.name}</Chip>)}
          </ScrollRow>
        )}
      </View>
      <PeopleList chosen={members} extra={before} onPick={toggle} />
      <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}>
        <Button full loading={busy} disabled={members.length < (group ? 1 : 2)} onPress={() => void save()}>
          {group ? "Guardar" : members.length < 2 ? "Elige al menos a dos personas" : `Crear con ${members.length} personas`}
        </Button>
      </View>
    </View>
  );
}

/** Changes a group or gets out of it. */
export function GroupActions({ id }: { id: string }) {
  const { mutate } = useSocialActions(), router = useRouter();
  const group = useSocialSelector((s) => s.conversations?.find((item) => item.id === id && !item.spaceId && item.kind === "text"));
  const owned = useSocialSelector((s) => group?.ownerId === s.ownerId);
  if (!group) return null;
  const leave = async () => {
    if (!(await confirm({ title: `Salir de «${group.name}»`, body: "Dejarás de recibir lo que se diga y se borrará de este dispositivo.", action: "Salir", danger: true }))) return;
    const result = await mutate({ type: "group_leave", groupId: id });
    if (!result.ok) return toast.error(result.error.message);
    router.replace(routes.chats());
  };
  return (
    <View style={{ marginHorizontal: -8 }}>
      {owned && <Row icon="userPlus" title="Nombre y personas" subtitle="Solo tú puedes cambiarlos" onPress={() => openGroup(id)} />}
      <Row icon="leave" title="Salir del grupo" danger right={null} onPress={() => void leave()} />
    </View>
  );
}
