import { useState, type PropsWithChildren } from "react";
import { View } from "react-native";
import type { Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import type { SocialSpace } from "@nhur/domain";
import { useIsMember } from "@/data/social/selectors";
import { governanceHref } from "@/features/governance";
import { openExport } from "@/features/portability";
import { openReport } from "@/features/safety";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions } from "@/features/social/social-context";
import { confirm, routes, Row, Sheet, T, toast } from "@/ui";
import { About } from "./about";
import { InviteSheet } from "./invitations";
import { shareSpace, useSpacePowers } from "./space-bits";

function Group({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <View style={{ gap: 2 }}>
      <T variant="label" tone="muted">{title}</T>
      <View style={{ marginHorizontal: -8 }}>{children}</View>
    </View>
  );
}

/** What this place agrees on and what is yours in it. What its team does is in Team. */
export function SpaceMenu({ space, open, onClose }: { space: SocialSpace; open: boolean; onClose: () => void }) {
  const router = useRouter(), member = useIsMember(space.id), powers = useSpacePowers(space), governed = useAreaReady("governance");
  const { mutate } = useSocialActions();
  const [next, setNext] = useState<"invite" | "about" | null>(null);
  const then = (run: () => void) => () => {
    onClose();
    run();
  };
  const go = (href: Href) => then(() => router.push(href));
  const leave = async () => {
    const accepted = await confirm({
      title: `Salir de ${space.name}`,
      body: space.visibility === "private" ? "Dejarás de ver sus Canales y necesitarás otra invitación para volver." : "Dejarás de ver sus Canales. Puedes volver cuando quieras.",
      action: "Salir",
      danger: true,
    });
    if (!accepted) return;
    const result = await mutate({ type: "space_leave", spaceId: space.id });
    if (!result.ok) return toast.error(result.error.message);
    toast.info(`Has salido de ${space.name}`);
    router.replace(routes.global());
  };
  return (
    <>
      <Sheet open={open} onClose={onClose} title={space.name}>
        <Group title="Este Entorno">
          {governed && <Row icon="scrollText" title="Normas y votaciones" subtitle="Lo que se acuerda aquí y las medidas que se toman" onPress={go(governanceHref(space.id))} />}
          <Row icon="crown" title="Roles" subtitle="Quién es quién y qué puede hacer" onPress={go(routes.spaceRoles(space.id))} />
          <Row icon="info" title="Sobre este Entorno" onPress={then(() => setNext("about"))} />
        </Group>
        <Group title="Tú aquí">
          {member && <Row icon="user" title="Tu perfil aquí" subtitle="Otro nombre, otra cara y otra biografía" onPress={go(routes.editProfile(space.id))} />}
          {powers.invite
            ? <Row icon="userPlus" title="Invitar" onPress={then(() => setNext("invite"))} />
            : <Row icon="share" title="Compartir" onPress={then(() => void shareSpace(space))} />}
          {member && <Row icon="archive" title="Guardar una copia" subtitle="Para leerla sin conexión o para llevártela" onPress={then(() => openExport({ kind: "space", id: space.id }))} />}
          {!powers.owner && <Row icon="flag" title="Denunciar" right={null} onPress={then(() => openReport({ kind: "space", id: space.id }))} />}
          {member && !powers.owner && <Row icon="leave" title="Salir del Entorno" danger right={null} onPress={then(() => void leave())} />}
        </Group>
      </Sheet>
      <InviteSheet space={space} open={next === "invite"} onClose={() => setNext(null)} />
      <Sheet open={next === "about"} onClose={() => setNext(null)} title={space.name} subtitle={space.presentation?.tagline}>
        <About space={space} rules={!governed} />
      </Sheet>
    </>
  );
}
