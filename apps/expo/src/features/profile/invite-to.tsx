import { useState } from "react";
import { Platform } from "react-native";
import { hasSpacePermission, type SocialSpace } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";
import { useSendMessage } from "@/features/chat/use-conversation";
import { resourceLink } from "@/features/social/content-links";
import { InviteSheet } from "@/features/spaces/invitations";
import { Row, Sheet, SpaceIcon, toast } from "@/ui";

/** Own Spaces to which this person could be invited: public ones, and private ones where codes can be made. */
export const useInvitableSpaces = (userId: string): SocialSpace[] =>
  useSocialSelector((s) =>
    s.spaces.filter((space) =>
      s.memberships.includes(space.id) && !s.spaceProfiles?.some((row) => row.userId === userId && row.spaceId === space.id) &&
      (space.visibility === "public" || hasSpacePermission(s, space, "manage_invites"))));

/** Sends the way into a public Space by direct message. A private one opens its codes. */
export function InviteTo({ userId, name, open, onClose }: { userId: string; name: string; open: boolean; onClose: () => void }) {
  const spaces = useInvitableSpaces(userId), send = useSendMessage(`dm:${userId}`);
  const [coding, setCoding] = useState<SocialSpace | null>(null), [busy, setBusy] = useState(false);
  const invite = async (space: SocialSpace) => {
    if (space.visibility === "private") {
      onClose();
      return setCoding(space);
    }
    setBusy(true);
    const link = resourceLink("space", space.id, Platform.OS === "web" ? window.location.origin : undefined);
    const problem = await send({ kind: "text", body: `Te invito a ${space.name}. Pásate cuando quieras: ${link}` });
    setBusy(false);
    if (problem) return toast.error(problem);
    onClose();
    toast.success(`Invitación enviada a ${name}.`);
  };
  return (
    <>
      <Sheet open={open} onClose={onClose} title={`Invitar a ${name}`} subtitle="Elige un Entorno y le llega por mensaje directo.">
        {spaces.map((space) => (
          <Row
            key={space.id}
            title={space.name}
            subtitle={space.visibility === "private" ? "Privado: crea un código para pasárselo" : space.presentation?.tagline}
            left={<SpaceIcon space={space} size={42} />}
            disabled={busy}
            onPress={() => void invite(space)}
          />
        ))}
      </Sheet>
      {coding && <InviteSheet space={coding} open onClose={() => setCoding(null)} />}
    </>
  );
}
