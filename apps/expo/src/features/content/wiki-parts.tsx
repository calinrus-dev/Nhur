import { StyleSheet, View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { isPlainRating, type SocialSpace, type WikiCategory, type WikiPage, type WikiStatus } from "@nhur/domain";
import { RatingBadge } from "@/features/safety";
import { Badge, Glass, gradient, Icon, Picture, Press, routes, spaceCover, T, useTheme, type IconName } from "@/ui";
import { shortTime } from "./formats";

/** Icons a category can use. Its name is stored, so removing one leaves old categories with the default. */
export const wikiIcons = [
  "book", "users", "user", "map", "castle", "compass", "shield", "swords", "sword", "wandMagic", "potion", "gem", "scroll", "crown",
  "drama", "ghost", "paw", "leaf", "flame", "stars", "history", "music", "palette", "gamepad", "rocket", "ticket",
] as const satisfies readonly IconName[];
export const wikiIcon = (name: string): IconName => wikiIcons.find((icon) => icon === name) ?? "folder";

export const wikiStatus: Record<WikiStatus, { label: string; tone: "warning" | "accent" | "success" | "danger"; icon: IconName }> = {
  draft: { label: "Borrador", tone: "accent", icon: "edit" },
  submitted: { label: "En revisión", tone: "warning", icon: "clock" },
  approved: { label: "Publicada", tone: "success", icon: "circleCheck" },
  rejected: { label: "Necesita cambios", tone: "danger", icon: "alert" },
};
export function WikiStatusBadge({ status }: { status: WikiStatus }) {
  const theme = useTheme(), { label, tone, icon } = wikiStatus[status];
  return <Badge icon={icon} color={tone === "accent" ? undefined : theme[tone]}>{label}</Badge>;
}

/** Picture of a page: its own, or the one of the place where it is kept. A page with a warning lends none of its own. */
export function wikiCover(page: Pick<WikiPage, "cover" | "categoryId" | "rating">, categories: readonly WikiCategory[], space?: SocialSpace) {
  return (isPlainRating(page.rating) ? page.cover : null) ?? categories.find((category) => category.id === page.categoryId)?.cover ?? (space ? spaceCover(space) : null);
}

export function CategoryTile({ category, pages, onPress, onLongPress }: { category: WikiCategory; pages: number; onPress: () => void; onLongPress?: () => void }) {
  const theme = useTheme();
  return (
    <Press
      label={`${category.name}. ${pages === 1 ? "1 página" : `${pages} páginas`}`}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{ flex: 1, height: 112, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: theme.line, justifyContent: "flex-end" }}
    >
      <Picture source={category.cover} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, gradient("linear-gradient(180deg, rgba(0, 0, 0, 0.12) 0%, rgba(0, 0, 0, 0.78) 100%)")]} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 9, padding: 12 }}>
        <Icon name={wikiIcon(category.icon)} size={20} color="#FFFFFF" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="label" weight="semibold" color="#FFFFFF" numberOfLines={1}>{category.name}</T>
          <T variant="micro" color="rgba(255, 255, 255, 0.78)">{pages === 1 ? "1 página" : `${pages.toLocaleString("es-ES")} páginas`}</T>
        </View>
      </View>
    </Press>
  );
}
export function PageTile({ page, cover }: { page: WikiPage; cover: string | null }) {
  const router = useRouter(), theme = useTheme();
  return (
    <Press role="link" label={isPlainRating(page.rating) ? `${page.title}. ${page.summary}` : page.title} onPress={() => router.push(routes.wikiPage(page.id))} style={{ flex: 1 }}>
      <Glass solid style={{ overflow: "hidden" }}>
        <Picture source={cover} style={{ height: 116 }} />
        <View style={{ height: 88, padding: 12, gap: 3 }}>
          <T variant="label" weight="semibold" numberOfLines={2}>{page.title}</T>
          {isPlainRating(page.rating) ? <T variant="caption" tone="muted" numberOfLines={page.title.length > 22 ? 1 : 2}>{page.summary}</T> : <RatingBadge rating={page.rating} />}
        </View>
        {page.status !== "approved" && <View style={{ position: "absolute", top: 8, left: 8, borderRadius: theme.radius.xs, backgroundColor: theme.canvas }}><WikiStatusBadge status={page.status} /></View>}
      </Glass>
    </Press>
  );
}
/** Page in the lists of proposals, where its state matters more than its picture. */
export function PageRow({ page, cover, byline }: { page: WikiPage; cover: string | null; byline: boolean }) {
  const router = useRouter(), theme = useTheme();
  return (
    <Press role="link" label={`${page.title}. ${wikiStatus[page.status].label}`} pressScale={0.985} onPress={() => router.push(routes.wikiPage(page.id))}>
      <Glass solid style={{ flexDirection: "row", alignItems: "center", gap: 13, padding: 10 }}>
        <Picture source={cover} style={{ width: 66, height: 66, borderRadius: theme.radius.sm }} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <T variant="label" weight="semibold" numberOfLines={1}>{page.title}</T>
          <T variant="caption" tone="muted" numberOfLines={1}>{byline ? `${page.authorName} · ` : ""}{shortTime(page.updatedAt)}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}><WikiStatusBadge status={page.status} /><RatingBadge rating={page.rating} /></View>
          {page.status === "rejected" && !!page.reviewNote && <T variant="caption" tone="muted" numberOfLines={2}>{page.reviewNote}</T>}
        </View>
        <Icon name="chevronRight" size={18} color={theme.inkFaint} />
      </Glass>
    </Press>
  );
}
