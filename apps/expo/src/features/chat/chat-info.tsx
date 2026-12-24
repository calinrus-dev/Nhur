import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { useMember } from "@/data/social/selectors";
import { RoleBadge, RoleName, topRole } from "@/features/channels/role-crest";
import { hasConversationMark, markConversation, messageExpired, messageUnlocked, parseMedia, type SocialMessage } from "@nhur/domain";
import { openChannelMenu } from "@/features/channels/channel-menu";
import { openExport } from "@/features/portability";
import { openMemberSheet } from "@/features/profile/member-sheet";
import type { PresenceStatus, SpacePresence } from "@/data/realtime";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { Button, Divider, MemberAvatar, Press, routes, Row, Section, SpaceIcon, Switch, T, toast, useTheme } from "@/ui";
import { useChat, useChatUi } from "./chat-context";
import { ChatSheet } from "./chat-sheet";
import { MessageLink, useChatPins } from "./chat-top";
import { ImageMessage } from "./media";
import { useParticipants } from "./people";
import { GroupActions } from "./new-chat";
import type { ConversationInfo } from "./use-conversation";

/** Everything about the conversation that is not the conversation. Mounted once. */
export function ChatInfoSheet({ info, messages, presence }: { info: ConversationInfo; messages: SocialMessage[]; presence: SpacePresence }) {
  const { ui, kind } = useChat();
  const open = useChatUi((state) => state.info);
  return (
    <ChatSheet open={open} onClose={() => ui.setState({ info: false })} title={info.name} subtitle={kind === "direct" ? "Mensaje directo" : info.space?.name} size="tall">
      <InfoBody info={info} messages={messages} presence={presence} />
    </ChatSheet>
  );
}
function InfoBody({ info, messages, presence }: { info: ConversationInfo; messages: SocialMessage[]; presence: SpacePresence }) {
  const router = useRouter(), theme = useTheme(), { id, kind, spaceId, channelId, ownerId, ui, jumpTo } = useChat();
  const { update } = useSocialActions();
  const muted = useSocialSelector((s) => hasConversationMark(s, id, "muted"));
  const pins = useChatPins(), people = useParticipants(id, spaceId, channelId);
  const [now] = useState(() => Date.now());
  const [everyone, setEveryone] = useState(false), [allFiles, setAllFiles] = useState(false);
  const files = useSocialSelector((s) =>
    messages.filter((message) => !message.deletedAt && !message.maxViews && !messageExpired(message, now) && messageUnlocked(s, message) && ["image", "file"].includes(parseMedia(message.body)?.kind ?? "")),
  );
  const close = () => ui.setState({ info: false });
  const go = (href: ReturnType<typeof routes.chats>) => {
    close();
    router.push(href);
  };
  const jump = (message: SocialMessage) => {
    close();
    jumpTo(message.id);
  };
  const online = (person: string) => (presence[person] === "online" ? 0 : presence[person] === "away" ? 1 : 2);
  const sorted = [...people].sort((a, b) => online(a.userId) - online(b.userId) || a.name.localeCompare(b.name, "es"));
  const images = files.filter((message) => parseMedia(message.body)!.kind === "image").reverse();
  const documents = files.filter((message) => parseMedia(message.body)!.kind === "file").reverse();
  const topic = info.channel?.topic || info.channel?.description || info.conversation?.description;
  const more = (label: string, onPress: () => void): ReactNode => <Button size="sm" variant="ghost" onPress={onPress}>{label}</Button>;
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Button size="sm" variant="glass" icon="search" onPress={() => ui.setState({ info: false, search: "" })}>Buscar</Button>
        {info.peerId && <Button size="sm" variant="glass" icon="user" onPress={() => { close(); openMemberSheet(info.peerId!, null); }}>Ver perfil</Button>}
        {info.channel
          ? <Button size="sm" variant="glass" icon="more" onPress={() => { close(); openChannelMenu(info.channel!.id); }}>Más del Canal</Button>
          : <Button size="sm" variant="glass" icon="archive" onPress={() => { close(); openExport({ kind: "chat", id }); }}>Guardar una copia</Button>}
      </View>
      <Row
        title="Silenciar"
        subtitle={kind === "channel" ? "Solo te enterarás si te hablan a ti" : "Sigue llegando, sin marcas ni avisos"}
        icon={muted ? "bellOff" : "bell"}
        right={
          <Switch
            label="Silenciar conversación"
            value={muted}
            onChange={(on) =>
              void update((s) => {
                const next = markConversation(s, id, "muted", on);
                if (!next.ok) throw next.error;
                return next.value;
              }).then((result) => !result.ok && toast.error(result.error.message))
            }
          />
        }
      />
      {!!topic && (
        <Section title="Tema">
          <T variant="callout" tone="muted">{topic}</T>
        </Section>
      )}
      {!!info.channel?.rules && (
        <Section title="Reglas del Canal">
          <T variant="callout" tone="muted">{info.channel.rules}</T>
        </Section>
      )}
      {pins.length > 0 && (
        <Section title="Fijados">
          <View style={{ marginHorizontal: -10 }}>
            {pins.map((message) => <MessageLink key={message.id} message={message} now={now} onPress={() => jump(message)} />)}
          </View>
        </Section>
      )}
      {files.length > 0 && (
        <Section title="Archivos" action={!allFiles && (images.length > 4 || documents.length > 3) ? more("Ver todos", () => setAllFiles(true)) : undefined}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {images.slice(0, allFiles ? undefined : 4).map((message) => (
              <View key={message.id} style={{ width: 112 }}>
                <ImageMessage media={parseMedia(message.body)!} ink={theme.ink} radius={theme.radius.sm} />
              </View>
            ))}
          </View>
          <View style={{ marginHorizontal: -10 }}>
            {documents.slice(0, allFiles ? undefined : 3).map((message) => <MessageLink key={message.id} message={message} now={now} onPress={() => jump(message)} />)}
          </View>
        </Section>
      )}
      {kind !== "direct" && (
        <Section title="Participantes" subtitle={people.length === 1 ? "1 persona" : `${people.length} personas`} action={!everyone && sorted.length > 8 ? more("Ver a todos", () => setEveryone(true)) : undefined}>
          <View style={{ marginHorizontal: -10 }}>
            {sorted.slice(0, everyone ? undefined : 8).map((person) => (
              <Participant key={person.userId} userId={person.userId} name={person.name} spaceId={spaceId} own={person.userId === ownerId} presence={presence[person.userId]} />
            ))}
          </View>
        </Section>
      )}
      {kind === "group" && <GroupActions id={id} />}
      {info.space && (
        <>
          <Divider />
          <Press label={`Ir a ${info.space.name}`} onPress={() => go(routes.space(info.space!.id))} pressScale={0.985} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 }}>
            <SpaceIcon space={info.space} size={44} />
            <View style={{ flex: 1 }}>
              <T variant="label" numberOfLines={1}>{info.space.name}</T>
              <T variant="caption" tone="muted">Ir al Entorno</T>
            </View>
          </Press>
        </>
      )}
    </>
  );
}
function Participant({ userId, name, spaceId, own, presence }: { userId: string; name: string; spaceId: string | null; own: boolean; presence?: PresenceStatus }) {
  const theme = useTheme(), member = useMember(userId, spaceId, name), role = topRole(member);
  const state = own ? "Tú" : presence === "online" ? "En línea" : presence === "away" ? "Ausente" : null;
  return (
    <Press label={[member.name, role?.name, state].filter(Boolean).join(", ")} onPress={() => openMemberSheet(userId, spaceId)} pressScale={0.985} hoverStyle={{ backgroundColor: theme.wash }} style={{ flexDirection: "row", alignItems: "center", gap: 13, minHeight: 54, paddingVertical: 8, paddingHorizontal: 12, borderRadius: theme.radius.md }}>
      <MemberAvatar userId={userId} spaceId={spaceId} name={name} size={38} presence={presence} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <RoleName name={member.name} role={role} look={member.cosmetics?.name} />
        {!!state && <T variant="caption" tone="muted">{state}</T>}
      </View>
      {role && <RoleBadge role={role} />}
    </Press>
  );
}
