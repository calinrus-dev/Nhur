import { useRouter } from "@/hooks/use-router";
import type { SocialMask } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { Avatar, Button, Empty, Icon, MemberAvatar, routes, Row, Sheet, useTheme } from "@/ui";

/** Chooses who speaks: the account itself (`null`) or one of its characters in this Space. */
export function MaskPicker({ open, onClose, spaceId, channelId, selectedId, required, onPick }: {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  /** Conversation to come back to with a character made on the way. */
  channelId?: string;
  selectedId: string | null;
  required?: boolean;
  onPick: (mask: SocialMask | null) => void;
}) {
  const theme = useTheme();
  const router = useRouter();
  const ownerId = useOwnerId();
  const me = useMember(ownerId, spaceId);
  const masks = useSocialSelector((s) => (s.masks ?? []).filter((mask) => mask.ownerId === ownerId && mask.spaceId === spaceId && !mask.archived));
  const pick = (mask: SocialMask | null) => {
    onPick(mask);
    onClose();
  };
  const check = <Icon name="check" size={20} color={theme.accentInk} />;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="¿Quién habla?"
      subtitle={required ? "Este Canal se habla en personaje." : undefined}
      footer={
        <Button
          full
          variant={masks.length ? "glass" : "primary"}
          icon="plus"
          onPress={() => {
            onClose();
            router.push(routes.editMask(spaceId, undefined, channelId));
          }}
        >
          Nueva Máscara
        </Button>
      }
    >
      {!required && (
        <Row title={me.name} subtitle="Tú, sin Máscara" selected={!selectedId} right={selectedId ? <></> : check} left={<MemberAvatar userId={ownerId} spaceId={spaceId} size={44} />} onPress={() => pick(null)} />
      )}
      {masks.map((mask) => (
        <Row
          key={mask.id}
          title={mask.name}
          subtitle={mask.tagline}
          selected={mask.id === selectedId}
          right={mask.id === selectedId ? check : <></>}
          left={<Avatar name={mask.name} picture={mask.avatar} color={mask.color} size={44} />}
          onPress={() => pick(mask)}
        />
      ))}
      {required && !masks.length && <Empty icon="mask" title="Aún no tienes Máscara" body="Crea un personaje para escribir aquí." />}
    </Sheet>
  );
}
