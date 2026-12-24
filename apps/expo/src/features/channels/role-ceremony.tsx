import { useEffect, useEffectEvent, useState } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from "react-native-reanimated";
import { powerGroups, type SocialSpace, type SocialState, type SpaceRole } from "@nhur/domain";
import { useMySpaces } from "@/data/social/selectors";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, celebrate, Icon, Sheet, springs, T, ThemeScope, useTheme } from "@/ui";
import type { DeviceState } from "./device-state";
import { RoleCrest, RoleHero, staffRoles } from "./role-crest";

function ownRoles(state: SocialState, space: SocialSpace): SpaceRole[] {
  if (!state.memberships.includes(space.id)) return [];
  const me = state.ownerId;
  return [
    ...(space.admins?.includes(me) ? [staffRoles.admin] : []),
    ...(space.moderators?.includes(me) ? [staffRoles.moderator] : []),
    ...(space.presentation?.roles ?? []).filter((role) => role.memberIds.includes(me)),
  ];
}

/** Celebrates each role this account receives in any Space, also the ones given while it was away. Goes once, in the root layout. */
export function RoleCeremonyHost() {
  const { ready } = useSocialStatus(), spaces = useMySpaces();
  const waiting = useSocialSelector((s: DeviceState) => spaces.find((space) => freshRole(s, space))?.id);
  // Stays after the last role is accepted, so its sheet can leave with movement.
  const [shown, setShown] = useState(waiting);
  if (waiting && waiting !== shown) setShown(waiting);
  const space = spaces.find((item) => item.id === shown);
  return (
    <>
      <RoleNotes />
      {ready && space && <ThemeScope key={space.id} spaceId={space.id}><Celebration space={space} /></ThemeScope>}
    </>
  );
}
const freshRole = (state: DeviceState, space: SocialSpace) => {
  const seen = state.seenRoles?.[space.id];
  return seen && ownRoles(state, space).find((role) => !seen.includes(role.id));
};
/** The first visit only takes note. A role that was lost is forgotten, so getting it back counts again. */
function noted(state: DeviceState) {
  const next: Record<string, string[]> = {};
  for (const space of state.spaces) {
    if (!state.memberships.includes(space.id)) continue;
    const seen = state.seenRoles?.[space.id], held = ownRoles(state, space).map((role) => role.id);
    const kept = seen ? seen.filter((id) => held.includes(id)) : held;
    if (kept.length !== seen?.length) next[space.id] = kept;
  }
  return next;
}
function RoleNotes() {
  const { update } = useSocialActions(), { ready } = useSocialStatus();
  const outdated = useSocialSelector((s: DeviceState) => ready && Object.keys(noted(s)).length > 0);
  const note = useEffectEvent(() => void update((s: DeviceState): DeviceState => ({ ...s, seenRoles: { ...s.seenRoles, ...noted(s) } })));
  useEffect(() => {
    if (!outdated) return;
    // Effects of a child run first: at this moment the store above still refuses to write.
    const timer = setTimeout(note);
    return () => clearTimeout(timer);
  }, [outdated]);
  return null;
}

function Celebration({ space }: { space: SocialSpace }) {
  const { update } = useSocialActions();
  const fresh = useSocialSelector((s: DeviceState) => freshRole(s, space));
  const accept = () =>
    fresh && void update((s: DeviceState): DeviceState => ({ ...s, seenRoles: { ...s.seenRoles, [space.id]: [...(s.seenRoles?.[space.id] ?? []), fresh.id] } }));
  return (
    <Sheet open={!!fresh} onClose={accept} title="Nuevo rol" subtitle={space.name} footer={<Button full size="lg" onPress={accept}>A lucirlo</Button>}>
      {fresh && <Ceremony key={fresh.id} role={fresh} />}
    </Sheet>
  );
}

function Ceremony({ role }: { role: SpaceRole }) {
  const theme = useTheme();
  const arrival = useSharedValue(theme.motion ? 0 : 1);
  useEffect(() => {
    arrival.set(withDelay(180, withSpring(1, springs.bouncy)));
    celebrate();
  }, [arrival]);
  const crest = useAnimatedStyle(() => ({
    opacity: Math.min(1, arrival.get() * 2),
    transform: [{ perspective: 700 }, { scale: 0.4 + arrival.get() * 0.6 }, { rotateY: `${(1 - arrival.get()) * 200}deg` }],
  }));
  const powers = powerGroups.flatMap((group) => group.powers).filter((power) => role.permissions?.includes(power.id)).slice(0, 4);
  return (
    <>
      <RoleHero role={role} line="Tu nombre ya lleva su color y su escudo.">
        <Animated.View style={crest}><RoleCrest role={{ ...role, glow: true }} size={132} /></Animated.View>
      </RoleHero>
      {powers.length > 0 && (
        <View style={{ gap: 10, padding: 14, borderRadius: theme.radius.md, backgroundColor: theme.fill }}>
          <T variant="label" weight="semibold">Desde ahora puedes</T>
          {powers.map((power) => (
            <View key={power.id} style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
              <Icon name="check" size={16} color={theme.success} strokeWidth={2.6} />
              <T variant="callout" style={{ flex: 1 }}>{power.name}</T>
            </View>
          ))}
        </View>
      )}
    </>
  );
}
