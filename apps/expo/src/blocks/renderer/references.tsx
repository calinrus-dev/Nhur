import type { ReactNode } from "react";
import { View } from "react-native";
import type { Href } from "expo-router";
import { readRef, type RefKind } from "@nhur/blocks";
import { canReadEntry, canReadWikiPage, entryRating, maskIsShut, opensWiki, placedRating, ratingText, veilOf, type MaskSection, type PictureRef, type SocialMask } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useMember } from "@/data/social/selectors";
import { visibleMask } from "@/features/profile/mask-parts";
import { useSocialSelector } from "@/features/social/social-context";
import { Avatar, Icon, Picture, Press, Progress, routes, T, useTheme, type IconName } from "@/ui";

const hrefs: Record<RefKind, (id: string) => Href> = { entry: routes.entry, wiki: routes.wikiPage, mask: routes.mask, member: (id) => routes.member(id) };
export function refHref(ref: string): Href | undefined {
  const target = readRef(ref);
  return target ? hrefs[target.kind](target.id) : undefined;
}
const names: Record<RefKind, { label: string; icon: IconName }> = {
  entry: { label: "Entrada", icon: "feather" }, wiki: { label: "Página de wiki", icon: "book" }, mask: { label: "Máscara", icon: "mask" }, member: { label: "Perfil", icon: "user" },
};

/** Card that leads to something of Nhur. `title` is what it was called when it was linked. */
export function RefCard({ target, title, onPress }: { target: string; title: string; /** Replaces going there, while it is being edited. */ onPress?: () => void }) {
  const ref = readRef(target);
  const entry = useSocialSelector((s) => (ref?.kind === "entry" ? s.entries.find((item) => item.id === ref.id && canReadEntry(s, item)) : undefined));
  const page = useSocialSelector((s) => (ref?.kind === "wiki" ? s.wikiPages?.find((item) => item.id === ref.id && canReadWikiPage(s, item) && opensWiki(s, item.spaceId, item)) : undefined));
  const mask = useSocialSelector((s) => (ref?.kind === "mask" ? s.masks?.find((item) => item.id === ref.id && visibleMask(s, item) && !maskIsShut(s, item)) : undefined));
  // What carries a warning is announced by its title, without its picture.
  const warning = useSocialSelector((s) => {
    const rating = entry ? entryRating(s, entry) : page || mask ? placedRating(s, (page ?? mask)!) : undefined;
    const author = entry?.authorId ?? page?.authorId ?? mask?.ownerId;
    return rating && veilOf(s, rating, author === s.ownerId) !== "none" ? ratingText(rating) : null;
  });
  if (!ref) return null;
  const open = { onPress, href: onPress ? undefined : hrefs[ref.kind](ref.id) };
  if (mask && !warning) return <MaskCard mask={mask} {...open} />;
  if (ref.kind === "member") return <MemberCard id={ref.id} title={title} {...open} />;
  const found = entry ?? page, info = names[ref.kind];
  if (mask) return <CardFrame title={mask.name} subtitle={`${info.label} · ${warning}`} icon="eyeOff" {...open} />;
  const picture = warning ? null : entry ? (entry.cover ?? (entry.art ? `asset:${entry.art}` : null)) : (page?.cover ?? null);
  return (
    <CardFrame
      title={found?.title ?? title ?? ""}
      subtitle={found ? [info.label, warning ?? found.authorName].filter(Boolean).join(" · ") : "No está disponible para ti"}
      picture={picture}
      icon={found ? info.icon : "eyeOff"}
      {...(found || onPress ? open : {})}
    />
  );
}
function MemberCard({ id, title, ...open }: { id: string; title: string; onPress?: () => void; href?: Href }) {
  const member = useMember(id, null, title);
  return <CardFrame title={member.name} subtitle="Perfil" left={<Avatar name={member.name} picture={member.avatar} size={48} />} icon="user" {...open} />;
}
/** Shared by everything that is a line with a picture, a title and a detail. */
export function CardFrame({ title, subtitle, detail, picture, icon, left, right, onPress, href, label }: {
  title: string;
  subtitle?: string;
  detail?: string;
  picture?: PictureRef | null;
  icon: IconName;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  href?: Href;
  label?: string;
}) {
  const theme = useTheme(), live = !!onPress || !!href;
  return (
    <Press
      label={label ?? [title, subtitle].filter(Boolean).join(". ")}
      role={href ? "link" : undefined}
      disabled={!live}
      pressScale={0.985}
      onPress={onPress}
      href={href}
      style={{ minHeight: 72, flexDirection: "row", alignItems: "center", gap: 13, padding: 10, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}
    >
      {left ?? (picture ? (
        <Picture source={picture} style={{ width: 62, height: 62, borderRadius: theme.radius.sm, borderCurve: "continuous" }} />
      ) : (
        <View style={{ width: 48, height: 48, borderRadius: theme.radius.sm, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}>
          <Icon name={icon} size={22} color={theme.accentInk} />
        </View>
      ))}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <T variant="label" weight="semibold" numberOfLines={2}>{title || "Sin título"}</T>
        {!!detail && <T variant="caption" tone="muted" numberOfLines={2}>{detail}</T>}
        {!!subtitle && <T variant="caption" tone={detail ? "faint" : "muted"} numberOfLines={1}>{subtitle}</T>}
      </View>
      {right ?? (live && <Icon name="chevronRight" size={18} color={theme.inkFaint} />)}
    </Press>
  );
}

const rowsOf = (sections: MaskSection[]) => ({
  stats: sections.flatMap((section) => section.stats ?? []).filter((stat) => stat.max > 0).slice(0, 3),
  fields: sections.flatMap((section) => section.fields ?? []).filter((field) => field.value.trim()).slice(0, 4),
});
/** Short sheet of a character. */
function MaskCard({ mask, onPress, href }: { mask: SocialMask; onPress?: () => void; href?: Href }) {
  const theme = useTheme(), { stats, fields } = rowsOf(mask.sections);
  return (
    <Press label={`${mask.name}. Máscara`} role={href ? "link" : undefined} pressScale={0.985} onPress={onPress} href={href} style={{ borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: withAlpha(mask.color, 0.5), backgroundColor: theme.surface }}>
      {mask.cover ? <Picture source={mask.cover} style={{ height: 96 }} /> : <View style={{ height: 52, backgroundColor: withAlpha(mask.color, 0.3) }} />}
      <View style={{ padding: 14, paddingTop: 0, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: -30 }}>
          <Avatar name={mask.name} picture={mask.avatar} color={mask.color} size={72} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <T variant="subheading" accessibilityRole="none" numberOfLines={1}>{mask.name}</T>
            {!!mask.tagline && <T variant="caption" tone="muted" numberOfLines={1}>{mask.tagline}</T>}
          </View>
        </View>
        {fields.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {fields.map((field, index) => (
              <View key={index} style={{ flexGrow: 1, flexBasis: "40%", minWidth: 0 }}>
                <T variant="micro" tone="faint" numberOfLines={1}>{field.label}</T>
                <T variant="callout" numberOfLines={2}>{field.value}</T>
              </View>
            ))}
          </View>
        )}
        {stats.map((stat, index) => (
          <View key={index} style={{ gap: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
              <T variant="caption" tone="muted">{stat.label}</T>
              <T variant="caption" weight="semibold">{stat.value} / {stat.max}</T>
            </View>
            <Progress ratio={stat.value / stat.max} label={stat.label} height={6} />
          </View>
        ))}
      </View>
    </Press>
  );
}
