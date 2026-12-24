import { useRouter } from "@/hooks/use-router";
import { create } from "zustand";
import { hasConversationMark, hasSpacePermission, markConversation } from "@nhur/domain";
import { useChannel, useConversationList } from "@/data/social/selectors";
import { useLocalChange } from "@/features/chat/inbox-sheets";
import { shareLink } from "@/features/content/share";
import { openCopySheet } from "@/features/packs";
import { openExport, openMoveChannel, useCanMoveChannel } from "@/features/portability";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { ActionSheet, routes, ThemeScope } from "@/ui";
import { isRoom } from "./channel-kinds";

const useMenu = create<{ open: boolean; id: string | null }>(() => ({ open: false, id: null }));
/** Everything that can be done with a Channel without going into it. */
export const openChannelMenu = (id: string) => useMenu.setState({ open: true, id });
const close = () => useMenu.setState({ open: false });

export function ChannelMenuHost() {
  const { open, id } = useMenu(), channel = useChannel(id), router = useRouter();
  const { markConversationRead } = useSocialActions(), change = useLocalChange();
  const unread = useConversationList(channel?.spaceId).find((item) => item.id === id)?.unread ?? 0;
  const pinned = useSocialSelector((s) => !!id && hasConversationMark(s, id, "pinned")), muted = useSocialSelector((s) => !!id && hasConversationMark(s, id, "muted"));
  const manages = useSocialSelector((s) => {
    const space = s.spaces.find((item) => item.id === channel?.spaceId);
    return !!space && hasSpacePermission(s, space, "manage_channels");
  });
  const moves = useCanMoveChannel(id ?? "");
  if (!channel) return null;
  const mark = (name: "pinned" | "muted", on: boolean) => void change((s) => markConversation(s, channel.id, name, on));
  const talks = !isRoom(channel);
  return (
    <ThemeScope spaceId={channel.spaceId}>
      <ActionSheet
        open={open}
        onClose={close}
        title={channel.name}
        subtitle={channel.topic || channel.description || undefined}
        actions={[
          talks && unread > 0 && { label: "Marcar como leído", icon: "checkAll", onPress: () => void markConversationRead(channel.id) },
          talks && { label: pinned ? "Quitar de «A mano»" : "Tener a mano", hint: pinned ? undefined : "Sale siempre arriba en Entornos", icon: pinned ? "pinOff" : "pin", onPress: () => mark("pinned", !pinned) },
          talks && { label: muted ? "Activar novedades" : "Silenciar", hint: muted ? undefined : "Solo te enterarás si te hablan a ti", icon: muted ? "bell" : "bellOff", onPress: () => mark("muted", !muted) },
          { label: "Compartir", icon: "share", onPress: () => void shareLink(channel.name, routes.chat(channel.id)) },
          talks && { label: "Guardar una copia", hint: "Para leerla o para llevártela", icon: "archive", onPress: () => openExport({ kind: "channel", id: channel.id }) },
          manages && { label: "Copiar", hint: "Su configuración, para otro sitio o como plantilla", icon: "copy", onPress: () => openCopySheet({ kind: "channel", channelId: channel.id }) },
          moves && { label: "Mudar el Canal", hint: "A otro Entorno, o a uno propio", icon: "external", onPress: () => openMoveChannel(channel.id) },
          manages && { label: "Ajustes del Canal", icon: "settings", onPress: () => router.push(routes.channelSettings(channel.spaceId, channel.id)) },
        ]}
      />
    </ThemeScope>
  );
}
