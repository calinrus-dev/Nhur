import { useState } from "react";
import { View } from "react-native";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { create } from "zustand";
import { hasSpacePermission, spaceUsesMasks } from "@nhur/domain";
import { useSpace } from "@/data/social/selectors";
import { openGroup, openNewMessage } from "@/features/chat/new-chat";
import { useAreaReady } from "@/features/social/areas";
import { useSocialSelector } from "@/features/social/social-context";
import { InviteSheet } from "@/features/spaces/invitations";
import { accentGradient, Icon, Press, routes, Row, Sheet, T, ThemeScope, useTheme, type IconName } from "@/ui";

type Thing = "entry" | "message" | "group" | "space" | "wiki" | "mask" | "channel" | "invite";
/** What can live outside a Space, and what can live inside one. The order never changes, so the hand learns it. */
const outside: Thing[] = ["entry", "message", "group", "space"];
const inside: Thing[] = ["entry", "wiki", "mask", "channel", "invite"];
/** What each section is about goes first. Everywhere else it is an Entry. */
const sections: Partial<Record<string, Thing>> = { "/spaces": "space", "/explore": "space", "/chats": "message", channels: "channel", wiki: "wiki", members: "invite" };

const useCreate = create<{ open: boolean; spaceId: string | null }>(() => ({ open: false, spaceId: null }));
/** Creates where this person is: inside a Space, or outside all of them. */
export const openCreate = (spaceId: string | null | undefined = null) => useCreate.setState({ open: true, spaceId: spaceId ?? null });

export function CreateHost() {
  const { spaceId } = useCreate();
  return (
    <ThemeScope spaceId={spaceId}>
      <CreateSheet />
    </ThemeScope>
  );
}
function CreateSheet() {
  const { open, spaceId } = useCreate();
  const router = useRouter(), theme = useTheme(), space = useSpace(spaceId), groups = useAreaReady("groups");
  const pathname = usePathname(), { view, part } = useGlobalSearchParams<{ view?: string; part?: string }>();
  const [inviting, setInviting] = useState(false);
  const can = useSocialSelector((s) => ({
    mask: !!space && spaceUsesMasks(s, space.id),
    channel: !!space && hasSpacePermission(s, space, "manage_channels"),
    invite: !!space && hasSpacePermission(s, space, "manage_invites"),
    group: groups,
  }));
  const things: Record<Thing, { icon: IconName; title: string; line: string; run: () => void }> = {
    entry: {
      icon: "feather", title: "Entrada",
      line: space ? `Algo que publicas para la gente de ${space.name}` : "Un escrito, fotos o una pregunta. Sale en Global",
      run: () => router.push(routes.compose(spaceId)),
    },
    message: { icon: "edit", title: "Mensaje", line: "En privado, a una persona", run: openNewMessage },
    group: { icon: "users", title: "Grupo", line: "Un chat privado con quien tú elijas", run: () => openGroup() },
    space: { icon: "spaces", title: "Entorno", line: "Una comunidad con sus Canales, su wiki y su aspecto", run: () => router.push(routes.newSpace()) },
    wiki: { icon: "books", title: "Página de wiki", line: "Un lugar, una historia o una norma que se consulta", run: () => router.push(routes.editWikiPage(spaceId!)) },
    mask: { icon: "mask", title: "Máscara", line: "Un personaje para hablar en los Canales de rol", run: () => router.push(routes.editMask(spaceId!)) },
    channel: { icon: "hash", title: "Canal", line: "Un sitio donde hablar: texto, rol o voz", run: () => router.push(routes.channelSettings(spaceId!)) },
    invite: { icon: "userPlus", title: "Invitación", line: "Un código para traer a alguien", run: () => setInviting(true) },
  };
  const wanted = part === "wiki" && view === "masks" ? "mask" : ((space ? sections[part ?? ""] : sections[pathname]) ?? "entry");
  const offered = (space ? inside : outside).filter((thing) => !(thing in can) || can[thing as keyof typeof can]);
  const first = offered.includes(wanted) ? wanted : "entry";
  const pick = (thing: Thing) => {
    useCreate.setState({ open: false });
    things[thing].run();
  };
  const main = things[first];
  return (
    <>
      <Sheet open={open} onClose={() => useCreate.setState({ open: false })} title={space ? `Crear en ${space.name}` : "Crear"}>
        <Press
          label={`${main.title}. ${main.line}`}
          pressScale={0.98}
          onPress={() => pick(first)}
          style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 15, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.lineStrong, backgroundColor: theme.wash }}
        >
          <View style={[{ width: 50, height: 50, borderRadius: theme.radius.md, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent }, accentGradient(theme)]}>
            <Icon name={main.icon} size={24} color={theme.onAccent} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <T variant="heading">{main.title}</T>
            <T variant="callout" tone="muted">{main.line}</T>
          </View>
        </Press>
        <View style={{ marginHorizontal: -8 }}>
          {offered.filter((thing) => thing !== first).map((thing) => (
            <Row key={thing} icon={things[thing].icon} title={things[thing].title} subtitle={things[thing].line} right={null} onPress={() => pick(thing)} />
          ))}
        </View>
      </Sheet>
      {space && <InviteSheet space={space} open={inviting} onClose={() => setInviting(false)} />}
    </>
  );
}
