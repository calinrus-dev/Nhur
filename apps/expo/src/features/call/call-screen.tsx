import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { demoSpeakerAt } from "@/data/social/demo/call";
import { useSpacePresence } from "@/data/realtime";
import { useSpace } from "@/data/social/selectors";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { useNow } from "@/hooks/use-now";
import { Badge, Button, Empty, Glass, IconButton, Reveal, routes, Screen, ScreenHeader, T, type IconName } from "@/ui";
import { findRoom, type Room, type RoomParams } from "./room";
import { Seat } from "./seat";
import { useCallSound } from "./use-call-sound";

export function CallScreen() {
  const params = useLocalSearchParams() as RoomParams;
  const room = useSocialSelector((s) => findRoom(s, params));
  if (!room)
    return (
      <Screen title="Canal de voz" header={<ScreenHeader title="Canal de voz" fallback={routes.spaces()} />}>
        <Empty icon="headphones" title="Este Canal no está disponible" body="No existe o no tienes acceso." action={{ children: "Ir a tus Entornos", href: routes.spaces() }} />
      </Screen>
    );
  return <VoiceRoom room={room} />;
}

function VoiceRoom({ room }: { room: Room }) {
  const router = useRouter();
  const space = useSpace(room.spaceId);
  const ownerId = useSocialSelector((s) => s.ownerId);
  const blocked = useSocialSelector((s) => s.blocked);
  const { demo } = useSocialStatus();
  const presence = useSpacePresence(room.spaceId);
  const play = useCallSound();
  const [joinedAt, setJoinedAt] = useState<number | null>(null);
  const [muted, setMuted] = useState(true);
  const [camera, setCamera] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [sharing, setSharing] = useState(false);
  const now = useNow(joinedAt !== null);
  const joined = joinedAt !== null;
  const elapsed = joinedAt === null ? 0 : Math.max(0, Math.floor((now - joinedAt) / 1000));
  const others = room.participantIds.filter((id) => id !== ownerId && !blocked.includes(id) && presence[id]);
  const talking = demo && joined && speaker ? demoSpeakerAt(others, elapsed) : undefined;
  const size = others.length > 3 ? 68 : 88;
  const time = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;

  function join() {
    play();
    setJoinedAt(Date.now());
  }
  function leave() {
    play();
    setJoinedAt(null);
    setMuted(true);
    setCamera(false);
    setSpeaker(true);
    setSharing(false);
  }
  const own = !joined ? "Aún fuera" : sharing ? "Compartiendo pantalla" : camera ? "Cámara (vista previa)" : muted ? "En silencio" : "Micro (vista previa)";
  return (
    <Screen
      title={room.name}
      spaceId={room.spaceId}
      channelId={room.channelId}
      header={
        <ScreenHeader
          title={room.name}
          subtitle={space?.name ?? "Llamada"}
          fallback={room.spaceId ? routes.space(room.spaceId) : routes.chats()}
        />
      }
      footer={
        <View style={{ padding: 12, alignItems: "center" }}>
          <Glass overlay glow={joined ? 0.4 : 0} radius={32} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 10, padding: 10, maxWidth: 440, alignSelf: joined ? "center" : "stretch" }}>
            {joined ? (
              <>
                <Control icon={muted ? "micOff" : "mic"} label={muted ? "Activar micrófono" : "Silenciar"} on={!muted} onPress={() => setMuted(!muted)} />
                <Control icon="video" label={camera ? "Apagar cámara" : "Encender cámara"} on={camera} onPress={() => setCamera(!camera)} />
                <Control icon={speaker ? "volume" : "volumeOff"} label={speaker ? "Apagar altavoz" : "Encender altavoz"} on={speaker} onPress={() => setSpeaker(!speaker)} />
                <Control icon="upload" label={sharing ? "Dejar de compartir pantalla" : "Compartir pantalla"} on={sharing} onPress={() => setSharing(!sharing)} />
                <Button variant="danger" icon="phoneOff" onPress={leave}>Salir</Button>
              </>
            ) : (
              <Button full size="lg" icon="headphones" onPress={join} style={{ flex: 1 }}>Entrar</Button>
            )}
          </Glass>
        </View>
      }
    >
      <View style={{ alignItems: "center", gap: 8 }}>
        <T variant="display" align="center" numberOfLines={2}>{room.name}</T>
        <Badge style={{ alignSelf: "center" }} icon={joined ? "radio" : "headphones"}>{joined ? `Dentro · ${time}` : others.length ? `${others.length} dentro` : "Nadie dentro"}</Badge>
        <T variant="caption" tone="faint" align="center">Vista previa local, sin activar cámara ni micro. La voz entre personas llegará después.</T>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 18, paddingVertical: 20 }}>
        <Reveal>
          <Seat userId={ownerId} spaceId={room.spaceId} size={size} speaking={joined && !muted} muted={joined && muted} present={joined} note={own} onPress={() => openMemberSheet(ownerId, room.spaceId)} />
        </Reveal>
        {others.map((id, index) => (
          <Reveal key={id} index={index + 1}>
            <Seat userId={id} spaceId={room.spaceId} size={size} speaking={talking === id} away={presence[id] === "away"} onPress={() => openMemberSheet(id, room.spaceId)} />
          </Reveal>
        ))}
      </View>
      {room.channelId && (
        <Button variant="glass" icon="chat" style={{ alignSelf: "center" }} onPress={() => router.push(routes.chat(room.channelId!))}>Escribir en el Canal</Button>
      )}
    </Screen>
  );
}

function Control({ icon, label, on, onPress }: { icon: IconName; label: string; on: boolean; onPress: () => void }) {
  return <IconButton icon={icon} label={label} size="lg" variant={on ? "primary" : "glass"} selected={on} onPress={onPress} />;
}
