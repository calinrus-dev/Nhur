import { useEffect, useEffectEvent, useState } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { AnimatedLegendList } from "@legendapp/list/reanimated";
import { activeModeration, hasSpacePermission, memberRank, type MemberView, type SocialSpace } from "@nhur/domain";
import { useSpacePresence, type PresenceStatus } from "@/data/realtime";
import { useMemberPages } from "@/data/social/members";
import { useIsMember, useOwnerId } from "@/data/social/selectors";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { useFormat, useText } from "@/i18n";
import {
  ActionSheet,
  Badge,
  Button,
  Chip,
  Empty,
  Icon,
  IconButton,
  LevelBadge,
  MemberAvatar,
  Notice,
  Press,
  Row,
  routes,
  ScrollRow,
  SearchField,
  Sheet,
  Skeleton,
  Switch,
  T,
  toast,
  useScreen,
  ListColumn,
  useTheme,
} from "@/ui";
import { ModerateSheet, type Measure } from "./moderate-sheet";
import { RoleBadge, RoleCrest, roleInk, RoleName, staffRoles, topRole } from "./role-crest";
import { RoleSheet } from "./role-sheet";
import { useSpacePeople } from "./use-people";


/** People of a Space, the team first. */
export function MemberList({ space }: { space: SocialSpace }) {
  const { top, bottom, scrollY } = useScreen();
  const router = useRouter(), { members: t } = useText(), { number } = useFormat();
  const people = useSpacePeople(space.id);
  const presence = useSpacePresence(space.id);
  const { hasMore, loading, error, loadMore } = useMemberPages(space.id, useIsMember(space.id));
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [menu, setMenu] = useState<MemberView | null>(null);
  const [rolesFor, setRolesFor] = useState<string | null>(null);
  const [viewing, setViewing] = useState(false);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const ownerId = useOwnerId();
  const can = useSocialSelector((s) => ({
    roles: hasSpacePermission(s, space, "manage_roles"),
    mute: hasSpacePermission(s, space, "mute_members"),
    kick: hasSpacePermission(s, space, "kick_members"),
    ban: hasSpacePermission(s, space, "ban_members"),
  }));
  const muted = useSocialSelector((s) => people.filter((person) => activeModeration(s, space.id, person.userId).some((action) => action.kind === "mute")).map((person) => person.userId));
  const roles = [...(space.presentation?.roles ?? [])].sort((a, b) => (b.rank ?? 10) - (a.rank ?? 10));
  const chosen = roles.find((role) => role.id === filter);
  const theme = useTheme();
  const rank = memberRank(space, ownerId);
  const needle = query.trim().toLowerCase();
  const rows = people
    .filter((person) => {
      if (needle && !person.name.toLowerCase().includes(needle)) return false;
      if (filter === "online") return !!presence[person.userId];
      if (filter === "team") return !!person.staff;
      return !chosen || chosen.memberIds.includes(person.userId);
    })
    .sort((a, b) => memberRank(space, b.userId) - memberRank(space, a.userId) || Number(!!presence[b.userId]) - Number(!!presence[a.userId]) || a.name.localeCompare(b.name, "es"));
  // Someone further down the list also counts for a search or a filter.
  const searching = !!needle || filter !== "all";
  const searchFurther = useEffectEvent(loadMore);
  useEffect(() => {
    if (searching && hasMore && !loading && !error) searchFurther();
  }, [searching, hasMore, loading, error]);
  const total = !searching && hasMore ? Math.max(rows.length, space.memberCount ?? 0) : rows.length;
  const below = !!menu && memberRank(space, menu.userId) < rank;
  const online = people.filter((person) => presence[person.userId]).length;
  const measureAction = (kind: Measure["kind"]) => () => menu && setMeasure({ kind, userId: menu.userId, name: menu.name });

  return (
    <>
      <AnimatedLegendList
        data={rows}
        keyExtractor={(person) => person.userId}
        extraData={`${muted.join()}|${JSON.stringify(presence)}`}
        estimatedItemSize={68}
        recycleItems
        onEndReached={loadMore}
        onEndReachedThreshold={1}
        sharedValues={{ scrollOffset: scrollY }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: top + 12, paddingBottom: bottom + 24 }}
        ListHeaderComponent={
          <ListColumn><View style={{ gap: 12, paddingHorizontal: 16, paddingBottom: 12 }}>
            <SearchField value={query} onChangeText={setQuery} placeholder={t.search} />
            <ScrollRow label={t.filter}>
              <Chip selected={filter === "all"} onPress={() => setFilter("all")}>{t.all}</Chip>
              <Chip selected={filter === "online"} onPress={() => setFilter("online")}>{t.onlineCount(online)}</Chip>
              <Chip selected={filter === "team"} onPress={() => setFilter("team")}>{t.team}</Chip>
              {roles.map((role) => (
                <Chip key={role.id} selected={filter === role.id} color={roleInk(theme, role)} onPress={() => setFilter(role.id)}>{role.name}</Chip>
              ))}
            </ScrollRow>
            {chosen && (
              <Row
                title={chosen.name}
                subtitle={t.roleLine}
                left={<RoleCrest role={chosen} size={42} />}
                onPress={() => setViewing(true)}
              />
            )}
            <T variant="caption" tone="muted">{t.people(total, number(total))}</T>
            {!!error && <Notice tone="warning">{error}</Notice>}
          </View></ListColumn>
        }
        ListFooterComponent={loading ? <Skeleton height={56} /> : error && hasMore ? <Button variant="glass" full icon="refresh" onPress={loadMore}>{t.loadRest}</Button> : null}
        ListEmptyComponent={<Empty icon="users" title={t.nobody} body={t.nobodyLine} action={{ children: t.seeAll, onPress: () => { setQuery(""); setFilter("all"); } }} />}
        renderItem={({ item }) => (
          <ListColumn><MemberRow
            person={item}
            space={space}
            presence={presence[item.userId]}
            muted={muted.includes(item.userId)}
            onMenu={can.roles || can.mute || can.kick || can.ban ? () => setMenu(item) : undefined}
          /></ListColumn>
        )}
      />
      <ActionSheet
        open={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.name}
        subtitle={menu && !below && !menu.own ? t.sameRank : undefined}
        actions={
          menu
            ? [
                { label: t.profile, icon: "user", onPress: () => openMemberSheet(menu.userId, space.id) },
                can.roles && (below || menu.own) && { label: t.giveRoles, icon: "shield", onPress: () => setRolesFor(menu.userId) },
                can.mute && below && !muted.includes(menu.userId) && { label: t.mute, icon: "volumeOff", onPress: measureAction("mute") },
                can.kick && below && { label: t.kick, icon: "leave", danger: true, onPress: measureAction("kick") },
                can.ban && below && { label: t.ban, icon: "ban", danger: true, onPress: measureAction("ban") },
                can.mute && below && muted.includes(menu.userId) && { label: t.measures, icon: "gavel", onPress: () => router.push(routes.spaceModeration(space.id)), hint: t.measuresLine },
              ]
            : []
        }
      />
      <AssignRoles space={space} userId={rolesFor} name={people.find((person) => person.userId === rolesFor)?.name} onClose={() => setRolesFor(null)} />
      <RoleSheet space={space} role={viewing && chosen ? chosen : null} onClose={() => setViewing(false)} />
      <ModerateSheet spaceId={space.id} measure={measure} onClose={() => setMeasure(null)} />
    </>
  );
}

function MemberRow({ person, space, presence, muted, onMenu }: { person: MemberView; space: SocialSpace; presence?: PresenceStatus; muted: boolean; onMenu?: () => void }) {
  const theme = useTheme(), { members: t } = useText();
  const role = topRole(person);
  const status = muted ? t.muted : presence === "online" ? t.online : presence === "away" ? t.away : t.offline;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 8, paddingRight: 6 }}>
      <Press
        label={[person.name, person.staff && staffRoles[person.staff].name, person.role?.name, `nivel ${person.level}`, status].filter(Boolean).join(", ")}
        pressScale={0.985}
        hoverStyle={{ backgroundColor: theme.wash }}
        onPress={() => openMemberSheet(person.userId, space.id)}
        onLongPress={onMenu}
        style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 68, paddingHorizontal: 8, paddingVertical: 8, borderRadius: theme.radius.md }}
      >
        <MemberAvatar userId={person.userId} spaceId={space.id} name={person.name} size={44} presence={presence} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <RoleName name={person.name} role={role} look={person.cosmetics?.name} variant="subheading" style={{ flexShrink: 1 }} />
            {person.own && <T variant="caption" tone="faint">{t.you}</T>}
            {muted && <Icon name="volumeOff" size={14} color={theme.warning} />}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
            <LevelBadge reputation={person.reputation} compact />
            {person.staff && <RoleBadge role={staffRoles[person.staff]} />}
            {person.role && <RoleBadge role={person.role} />}
            {person.titles.slice(0, 1).map((title) => (
              <Badge key={title.text} color={title.color}>{title.text}</Badge>
            ))}
          </View>
        </View>
      </Press>
      {onMenu && <IconButton icon="more" label={t.actions(person.name)} onPress={onMenu} />}
    </View>
  );
}

function AssignRoles({ space, userId, name, onClose }: { space: SocialSpace; userId: string | null; name?: string; onClose: () => void }) {
  const { mutate } = useSocialActions(), { members: t } = useText();
  const ownerId = useOwnerId();
  const rank = memberRank(space, ownerId);
  const roles = [...(space.presentation?.roles ?? [])].sort((a, b) => (b.rank ?? 10) - (a.rank ?? 10));
  async function assign(roleId: string, on: boolean) {
    const result = await mutate({ type: "role_assign", spaceId: space.id, roleId, userId: userId!, on });
    if (!result.ok) toast.error(result.error.message);
  }
  return (
    <Sheet open={!!userId} onClose={onClose} title={t.giveRoles} subtitle={name}>
      {!!userId && userId !== ownerId && [staffRoles.admin, staffRoles.moderator].filter((role) => role.rank! < rank).map((role) => (
        <Row
          key={role.id}
          title={role.name}
          subtitle={role.id === "admin" ? t.canAlmostAll : t.canReview}
          left={<RoleCrest role={role} size={36} />}
          right={<Switch label={role.name} value={(role.id === "admin" ? space.admins : space.moderators)?.includes(userId) ?? false} onChange={(on) => void assign(role.id, on)} />}
        />
      ))}
      {roles.map((role) => (
        <Row
          key={role.id}
          title={role.name}
          subtitle={(role.rank ?? 10) >= rank ? t.above : undefined}
          left={<RoleCrest role={role} size={36} />}
          right={<Switch label={role.name} disabled={(role.rank ?? 10) >= rank} value={!!userId && role.memberIds.includes(userId)} onChange={(on) => void assign(role.id, on)} />}
        />
      ))}
      {!roles.length && <Empty icon="shield" title={t.noRoles} body={t.noRolesLine} action={{ children: t.goRoles, href: routes.spaceRoles(space.id), onPress: onClose }} />}
    </Sheet>
  );
}
