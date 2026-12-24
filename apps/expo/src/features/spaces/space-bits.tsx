import { useState } from "react";
import { Platform, Share } from "react-native";
import * as Clipboard from "expo-clipboard";
import { hasSpacePermission, type SocialSpace } from "@nhur/domain";
import { useIsMember } from "@/data/social/selectors";
import { RulesSheet } from "@/features/governance";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { Button, celebrate, routes, toast, type ButtonProps, type IconName } from "@/ui";
import { icons } from "@/ui/icons";

/** Icons stored in shared data are plain text, so an unknown one falls back. */
export const iconOr = (name: string | undefined, fallback: IconName): IconName =>
  name && Object.hasOwn(icons, name) ? (name as IconName) : fallback;

export const countLabel = (count: number, one: string, many: string) => `${count.toLocaleString("es-ES")} ${count === 1 ? one : many}`;
export const plain = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** People known in a Space: local profiles, most active first. */
export const useSpaceProfiles = (spaceId: string) =>
  useSocialSelector((s) =>
    (s.spaceProfiles ?? [])
      .filter((profile) => profile.spaceId === spaceId && !s.blocked.includes(profile.userId))
      .sort((a, b) => b.reputation - a.reputation),
  );

export function useSpacePowers(space: SocialSpace | undefined) {
  return useSocialSelector((s) => {
    const inside = !!space && s.memberships.includes(space.id);
    const can = (permission: Parameters<typeof hasSpacePermission>[2]) => inside && hasSpacePermission(s, space, permission);
    return {
      owner: inside && space.ownerId === s.ownerId,
      design: can("manage_space"),
      roles: can("manage_roles"),
      invite: can("manage_invites"),
      moderate: can("mute_members") || can("ban_members") || can("kick_members") || can("review_entries") || can("hide_entries"),
    };
  });
}

export function JoinButton({ space, onJoined, ...button }: { space: SocialSpace; onJoined?: () => void } & Pick<ButtonProps, "size" | "full" | "style" | "variant">) {
  const member = useIsMember(space.id), { mutate } = useSocialActions();
  const [busy, setBusy] = useState(false), [reading, setReading] = useState(false);
  if (member || space.visibility !== "public") return null;
  const join = async () => {
    setBusy(true);
    const result = await mutate({ type: "join", spaceId: space.id });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    celebrate();
    toast.success(`Ya formas parte de ${space.name}`);
    onJoined?.();
  };
  const enter = async () => {
    await join();
    setReading(false);
  };
  return (
    <>
      <Button {...button} icon="plus" loading={busy} onPress={() => (space.rules.length ? setReading(true) : void join())}>Unirme</Button>
      <RulesSheet space={space} open={reading} onAccept={enter} onClose={() => setReading(false)} />
    </>
  );
}

export async function copyText(text: string, done: string) {
  try {
    await Clipboard.setStringAsync(text);
    toast.success(done);
  } catch {
    toast.error("No se ha podido copiar. Inténtalo otra vez.");
  }
}
export async function shareText(message: string, copied: string) {
  if (Platform.OS === "web") return copyText(message, copied);
  try {
    await Share.share({ message });
  } catch {
    toast.error("No se ha podido abrir el menú de compartir.");
  }
}
export function shareSpace(space: SocialSpace) {
  const path = String(routes.space(space.id));
  const link = Platform.OS === "web" ? new URL(path, window.location.origin).href : `nhur:/${path}`;
  return shareText(Platform.OS === "web" ? link : `${space.name} en Nhur\n${link}`, "Enlace copiado");
}
