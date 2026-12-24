import type { ReactNode } from "react";
import { View } from "react-native";
import type { Href } from "expo-router";
import type { GovernanceMutation, SocialMutation } from "@nhur/domain";
import { useMember } from "@/data/social/selectors";
import { useSocialActions } from "@/features/social/social-context";
import { Badge, Icon, MemberAvatar, MemberName, Press, T, toast, useTheme, type IconName } from "@/ui";

export type GovernanceTab = "rules" | "votes" | "log" | "owner";
export const governanceHref = (space: string, tab?: GovernanceTab): Href => ({ pathname: "/governance", params: { space, ...(tab && { tab }) } }) as Href;
export const stamp = () => new Date().toISOString();
/** Sends an operation and tells how it went. Resolves to whether it was accepted. */
export function useAct() {
  const { mutate } = useSocialActions();
  return async (mutation: GovernanceMutation | SocialMutation, done?: string) => {
    const result = await mutate(mutation);
    if (!result.ok) toast.error(result.error.message);
    else if (done) toast.success(done);
    return result.ok;
  };
}

export function PersonLine({ userId, spaceId, name, subtitle, right, size = 40 }: { userId: string; spaceId: string; name?: string; subtitle?: string; right?: ReactNode; size?: number }) {
  const member = useMember(userId, spaceId, name || undefined);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <MemberAvatar userId={userId} spaceId={spaceId} name={member.name} size={size} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <MemberName name={member.name} look={member.cosmetics?.name} variant="subheading" />
        {!!subtitle && <T variant="caption" tone="muted" numberOfLines={2}>{subtitle}</T>}
      </View>
      {right}
    </View>
  );
}
/** One answer among several, when each one needs a line to be understood. */
export function Choice({ title, subtitle, icon, selected, badge, disabled, onPress }: { title: string; subtitle?: string; icon?: IconName; selected: boolean; badge?: string; disabled?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press
      role="radio" label={[title, subtitle, badge].filter(Boolean).join(". ")} selected={selected} disabled={disabled} haptic="select" pressScale={0.985} onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 13, paddingVertical: 9, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1.5, borderColor: selected ? theme.accentInk : theme.line, backgroundColor: selected ? theme.wash : undefined }}
    >
      {icon && <Icon name={icon} size={19} color={selected ? theme.accentInk : theme.inkMuted} />}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <T variant="label">{title}</T>
        {!!subtitle && <T variant="caption" tone="muted">{subtitle}</T>}
      </View>
      {!!badge && <Badge>{badge}</Badge>}
      <Icon name={selected ? "circleCheck" : "circle"} size={19} color={selected ? theme.accentInk : theme.inkFaint} />
    </Press>
  );
}
/** What someone wrote, as it was. */
export function Quote({ children, lines }: { children: string; lines?: number }) {
  const theme = useTheme();
  return (
    <View style={{ borderLeftWidth: 3, borderLeftColor: theme.lineStrong, paddingLeft: 12, paddingVertical: 2 }}>
      <T variant="callout" numberOfLines={lines}>{children}</T>
    </View>
  );
}
export const Wrap = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
