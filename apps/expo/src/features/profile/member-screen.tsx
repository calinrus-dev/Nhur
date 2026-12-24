import { useState } from "react";
import { View } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { shareLink } from "@/features/content/share";
import { ActionSheet, Button, Empty, IconButton, PageTabs, routes, Screen, ScreenHeader, toast, useWide } from "@/ui";
import { InCommon } from "./in-common";
import { InviteTo, useInvitableSpaces } from "./invite-to";
import { ReportSheet, useBlock, useFollow, useTeamActions } from "./person-parts";
import { ProfileContent } from "./profile-content";
import { profileTabs, useAbout, usePlaces, useProfileTab } from "./profile-data";
import { ProfileHero } from "./profile-hero";

export function MemberScreen() {
  const params = useLocalSearchParams<{ user?: string; space?: string }>();
  const userId = params.user ?? "", ownerId = useOwnerId();
  const space = useSpace(params.space), spaceId = space?.id ?? null;
  const wide = useWide();
  const member = useMember(userId, spaceId), places = usePlaces(userId);
  const { theme } = useAbout(userId, spaceId);
  const blocked = useSocialSelector((s) => s.blocked.includes(userId));
  const { mutate } = useSocialActions();
  const { following, toggle } = useFollow(userId, member.name);
  const block = useBlock(userId, member.name);
  const invitable = useInvitableSpaces(userId), team = useTeamActions(userId, spaceId);
  const [tab, setTab] = useProfileTab();
  const [panel, setPanel] = useState<"menu" | "report" | "invite" | null>(null);
  const close = () => setPanel(null);

  if (userId && userId === ownerId) return <Redirect href={routes.profile(spaceId)} />;
  const unblock = async () => {
    const result = await mutate({ type: "unblock", userId });
    if (!result.ok) toast.error(result.error.message);
  };
  if (!userId || blocked)
    return (
      <Screen title="Miembro" header={<ScreenHeader title={userId ? member.name : "Miembro"} />}>
        {blocked ? (
          <Empty icon="ban" title="Has bloqueado esta cuenta" body="No verás nada suyo hasta que la desbloquees." action={{ children: "Desbloquear", onPress: () => void unblock() }} />
        ) : (
          <Empty icon="user" title="Perfil no disponible" body="El enlace no indica a quién quieres ver." action={{ children: "Ir a Global", href: routes.global() }} />
        )}
      </Screen>
    );

  return (
    <Screen
      title={member.name}
      spaceId={spaceId}
      theme={theme}
      maxWidth={wide ? 1080 : 760}
      header={<ScreenHeader title={space?.name ?? "Perfil"} right={<IconButton icon="more" label="Más opciones" variant="glass" onPress={() => setPanel("menu")} />} />}
      sticky={<PageTabs label={`Partes del perfil de ${member.name}`} options={profileTabs} value={tab} onChange={setTab} />}
    >
      <ProfileHero member={member} spaceId={spaceId} places={places}>
        <InCommon places={places} onPress={() => setTab("places")} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Button style={{ flex: 1 }} icon={following ? "userCheck" : "userPlus"} variant={following ? "glass" : "primary"} onPress={() => void toggle()}>{following ? "Siguiendo" : "Seguir"}</Button>
          <Button style={{ flex: 1 }} icon="send" variant={following ? "primary" : "glass"} href={routes.chat(`dm:${userId}`)}>Mensaje</Button>
          {invitable.length > 0 && <IconButton icon="ticket" label="Invitar a un Entorno" variant="glass" onPress={() => setPanel("invite")} />}
        </View>
      </ProfileHero>
      <ProfileContent userId={userId} spaceId={spaceId} own={false} viewer={null} places={places} tab={tab} onTab={setTab} />
      <ActionSheet
        open={panel === "menu"}
        onClose={close}
        title={member.name}
        actions={[
          { label: "Compartir perfil", icon: "share", onPress: () => void shareLink(member.name, routes.member(userId, spaceId)) },
          team.file && { label: "Ficha para el equipo", hint: "Su historial aquí y vuestras notas", icon: "scrollText", onPress: team.file },
          team.measure && { label: "Tomar una medida", icon: "gavel", onPress: team.measure },
          { label: "Denunciar", icon: "flag", onPress: () => setPanel("report") },
          { label: "Bloquear", icon: "ban", danger: true, onPress: () => void block() },
        ]}
      />
      <InviteTo userId={userId} name={member.name} open={panel === "invite"} onClose={close} />
      <ReportSheet open={panel === "report"} onClose={close} userId={userId} spaceId={spaceId} name={member.name} />
    </Screen>
  );
}
