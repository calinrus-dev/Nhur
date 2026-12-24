import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { useMember, useSpace } from "@/data/social/selectors";
import { RoleBadge, RoleName, topRole } from "@/features/channels/role-crest";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { MemberAvatar, Press, routes, T } from "@/ui";
import { shortTime } from "./formats";

/** Who wrote something and where. The face opens the person, the second line the Space. */
export function AuthorLine({ userId, name, spaceId, createdAt, extra, hideSpace = false, size = 40 }: {
  userId: string;
  name: string;
  spaceId: string | null;
  createdAt: string;
  extra?: string;
  hideSpace?: boolean;
  size?: number;
}) {
  const router = useRouter();
  const member = useMember(userId, spaceId, name), space = useSpace(spaceId), role = topRole(member);
  const open = () => openMemberSheet(userId, spaceId);
  const details = [shortTime(createdAt), extra].filter(Boolean).join(" · ");
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 11 }}>
      <Press label={`Ver a ${member.name}`} onPress={open} hitSlop={4}>
        <MemberAvatar userId={userId} spaceId={spaceId} name={name} size={size} />
      </Press>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Press label={`Ver a ${member.name}`} onPress={open} pressScale={1} style={{ flexShrink: 1 }}>
            <RoleName name={member.name} role={role} look={member.cosmetics?.name} />
          </Press>
          {role && <RoleBadge role={role} />}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          {!hideSpace && (
            <Press
              role="link"
              label={space ? `Ir a ${space.name}` : "Ir a Inicio"}
              pressScale={1}
              hitSlop={{ top: 4, bottom: 10, left: 4, right: 4 }}
              onPress={() => router.push(space ? routes.space(space.id) : routes.global())}
              style={{ flexShrink: 1 }}
            >
              <T variant="caption" weight="medium" tone="accent" numberOfLines={1}>{space?.name ?? "Global"}</T>
            </Press>
          )}
          <T variant="caption" tone="muted" style={{ flexShrink: 0 }}>{hideSpace ? details : `\u00A0· ${details}`}</T>
        </View>
      </View>
    </View>
  );
}
