import { useState } from "react";
import { View } from "react-native";
import { LegendList } from "@legendapp/list/react-native";
import { randomUUID } from "expo-crypto";
import type { Failure, Result } from "@nhur/core";
import { changeConversationFolders, conversationKey, folderNameLimit, type ConversationFolder, type SocialState } from "@nhur/domain";
import type { ConversationSummary } from "@/data/social/selectors";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { Button, confirm, Field, Icon, Row, Sheet, toast, useTheme } from "@/ui";

/** Changes something that belongs to this device and explains it when it is not possible. */
export function useLocalChange() {
  const { update } = useSocialActions();
  return async (change: (state: SocialState) => Result<SocialState, Failure>) => {
    const result = await update((s) => {
      const next = change(s);
      if (!next.ok) throw next.error;
      return next.value;
    });
    if (!result.ok) toast.error(result.error.message);
    return result.ok;
  };
}

/** Creates a folder or changes what is inside. */
export function FolderSheet({ open, folder, seed, conversations, onClose }: { open: boolean; folder: ConversationFolder | null; /** Conversation that a new folder starts with. */ seed: string | null; conversations: ConversationSummary[]; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={folder ? folder.name : "Nueva carpeta"} subtitle="Solo tú la ves, en este dispositivo" size="tall" scroll={false}>
      <FolderEditor key={folder?.id ?? `new:${seed}`} folder={folder} seed={seed} conversations={conversations} onClose={onClose} />
    </Sheet>
  );
}
function FolderEditor({ folder, seed, conversations, onClose }: { folder: ConversationFolder | null; seed: string | null; conversations: ConversationSummary[]; onClose: () => void }) {
  const theme = useTheme(), change = useLocalChange(), { update } = useSocialActions();
  const [name, setName] = useState("");
  const initial = useSocialSelector((s) => (folder ? conversations.filter((item) => folder.members.includes(conversationKey(s, item.id))).map((item) => item.id) : []));
  const [picked, setPicked] = useState<string[]>(folder ? initial : seed ? [seed] : []);
  const save = async () => {
    const saved = await change((s) => {
      const keys = (ids: string[]) => new Set(ids.map((id) => conversationKey(s, id)));
      if (!folder) return changeConversationFolders(s, { kind: "create", id: randomUUID(), name, members: keys(picked) });
      const removed = changeConversationFolders(s, { kind: "remove", id: folder.id, members: keys(initial.filter((id) => !picked.includes(id))) });
      return removed.ok ? changeConversationFolders(removed.value, { kind: "add", id: folder.id, members: keys(picked) }) : removed;
    });
    if (saved) onClose();
  };
  const remove = async () => {
    if (!folder || !(await confirm({ title: `Quitar «${folder.name}»`, body: "Las conversaciones siguen en tus chats.", action: "Quitar carpeta", danger: true }))) return;
    await update((s) => ({ ...s, conversationFolders: s.conversationFolders?.filter((item) => item.id !== folder.id) }));
    onClose();
  };
  return (
    <View style={{ flex: 1, minHeight: 0, paddingHorizontal: 14, gap: 10 }}>
      {!folder && <Field label="Nombre" placeholder="Partidas, equipo, amistades…" value={name} onChangeText={setName} maxLength={folderNameLimit} />}
      <LegendList
        data={conversations}
        extraData={picked}
        keyExtractor={(item) => item.id}
        estimatedItemSize={56}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const on = picked.includes(item.id);
          return (
            <Row
              title={item.name}
              icon={item.kind === "direct" ? "user" : item.kind === "conversation" ? "users" : "hash"}
              selected={on}
              right={<Icon name={on ? "circleCheck" : "circle"} size={22} color={on ? theme.accentInk : theme.inkFaint} />}
              onPress={() => setPicked(on ? picked.filter((id) => id !== item.id) : [...picked, item.id])}
            />
          );
        }}
        style={{ flex: 1 }}
      />
      <Button full disabled={!folder && !name.trim()} onPress={() => void save()}>{folder ? "Guardar" : "Crear carpeta"}</Button>
      {folder && <Button full variant="danger" onPress={() => void remove()}>Quitar carpeta</Button>}
    </View>
  );
}
