import type { ProfilePin } from "@nhur/domain";
import { pinToProfile, unpinFromProfile, useIsPinned } from "@/features/profile/use-identity";
import { Chip, IconButton, useTheme } from "@/ui";

/** Keeps something at the top of the own profile, or takes it down. */
export function PinButton({ pin, chip = false }: { pin: ProfilePin; chip?: boolean }) {
  const theme = useTheme(), pinned = useIsPinned(pin);
  const toggle = () => (pinned ? unpinFromProfile(pin) : pinToProfile(pin));
  if (chip) return <Chip icon="pin" selected={pinned} onPress={toggle}>{pinned ? "Fijada en tu perfil" : "Fijar en mi perfil"}</Chip>;
  return <IconButton icon="pin" label={pinned ? "Quitar de mi perfil" : "Fijar en mi perfil"} selected={pinned} filled={pinned} color={pinned ? theme.accentInk : theme.inkMuted} onPress={toggle} />;
}
