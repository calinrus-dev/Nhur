import { StyleSheet, View } from "react-native";
import { languageName, type SocialSpace } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useIsMember, useSpace } from "@/data/social/selectors";
import { glowShadow, gradient, Icon, Picture, Press, routes, SpaceIcon, spaceCover, T, ThemeScope, useTheme } from "@/ui";
import { SignalMark } from "@/features/shell/signal-mark";
import { signalText, useSignals, type Signal } from "@/features/shell/unread";
import { countLabel, JoinButton } from "./space-bits";

type SpaceCardLayout = "hero" | "tile" | "row";
/** A Space in a list: `hero` fills the width, `tile` goes in grids and carousels, `row` in dense lists. */
export function SpaceCard({ spaceId, layout = "tile" }: { spaceId: string; layout?: SpaceCardLayout }) {
  const space = useSpace(spaceId);
  if (!space) return null;
  const Layout = layouts[layout];
  return (
    <ThemeScope spaceId={spaceId}>
      <Layout space={space} />
    </ThemeScope>
  );
}

function Cover({ space, from = 0.05 }: { space: SocialSpace; from?: number }) {
  const theme = useTheme();
  // Dark ink over a picture needs more of the canvas behind it than white ink does.
  const light = theme.scheme === "light";
  return (
    <>
      <Picture source={spaceCover(space)} style={StyleSheet.absoluteFill} />
      <View
        style={[
          StyleSheet.absoluteFill,
          gradient(`linear-gradient(180deg, ${withAlpha(theme.canvas, from)} 0%, ${withAlpha(theme.canvas, light ? 0.55 : 0.3)} 34%, ${withAlpha(theme.canvas, light ? 0.88 : 0.66)} 62%, ${withAlpha(theme.canvas, 0.95)} 100%)`),
        ]}
      />
    </>
  );
}
function People({ space }: { space: SocialSpace }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {space.visibility === "private" && <Icon name="lock" size={13} color={theme.inkMuted} />}
      {space.memberCount !== undefined && (
        <T variant="caption" tone="muted" numberOfLines={1}>{countLabel(space.memberCount, "miembro", "miembros")}</T>
      )}
      {!!space.onlineCount && (
        <>
          <View style={{ width: 7, height: 7, borderRadius: 4, marginLeft: 4, backgroundColor: theme.success }} />
          <T variant="caption" tone="muted" numberOfLines={1}>{space.onlineCount.toLocaleString("es-ES")}</T>
        </>
      )}
    </View>
  );
}
const describe = (space: SocialSpace, signal?: Signal) =>
  [
    space.name,
    space.presentation?.tagline,
    space.memberCount !== undefined && countLabel(space.memberCount, "miembro", "miembros"),
    signalText(signal),
  ].filter(Boolean).join(". ");

function Hero({ space }: { space: SocialSpace }) {
  const theme = useTheme(), member = useIsMember(space.id), signal = useSignals().spaces[space.id];
  return (
    <View style={{ borderRadius: theme.radius.xl, borderCurve: "continuous", boxShadow: glowShadow(theme, signal ? 0.6 : 0.25) || undefined }}>
      <Press
        href={routes.space(space.id)}
        label={describe(space, signal)}
        pressScale={0.98}
        style={{ minHeight: 220, padding: 16, justifyContent: "flex-end", borderRadius: theme.radius.xl, borderCurve: "continuous", overflow: "hidden", backgroundColor: theme.canvas, borderWidth: 1, borderColor: signal ? withAlpha(theme.accent, 0.6) : theme.line }}
      >
        <Cover space={space} />
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12, paddingTop: 84 }}>
          <SpaceIcon space={space} size={56} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <T variant="title" numberOfLines={2}>{space.name}</T>
            {!!space.presentation?.tagline && <T variant="callout" tone="muted" numberOfLines={1}>{space.presentation.tagline}</T>}
          </View>
        </View>
        <View style={{ minHeight: 36, marginTop: 10, paddingRight: member ? 0 : 124, justifyContent: "center" }}>
          <People space={space} />
        </View>
      </Press>
      <SignalMark signal={signal} style={{ position: "absolute", top: 16, right: 16 }} />
      <JoinButton space={space} size="sm" style={{ position: "absolute", right: 14, bottom: 16 }} />
    </View>
  );
}

function Tile({ space }: { space: SocialSpace }) {
  const theme = useTheme(), member = useIsMember(space.id), signal = useSignals().spaces[space.id];
  return (
    <Press
      href={routes.space(space.id)}
      label={describe(space, signal)}
      style={{ minHeight: 214, padding: 13, gap: 4, justifyContent: "flex-end", borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", backgroundColor: theme.canvas, borderWidth: 1, borderColor: theme.line }}
    >
      <Cover space={space} />
      <SpaceIcon space={space} size={42} />
      <T variant="subheading" weight="display" numberOfLines={2} style={{ marginTop: 5 }}>{space.name}</T>
      <T variant="caption" tone="muted" numberOfLines={2}>{space.presentation?.tagline || space.description}</T>
      <People space={space} />
      {signal ? (
        <SignalMark signal={signal} style={{ position: "absolute", top: 12, right: 12 }} />
      ) : (
        member && (
          <View style={{ position: "absolute", top: 10, right: 10, width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(theme.canvas, 0.8) }}>
            <Icon name="check" size={15} color={theme.accentInk} />
          </View>
        )
      )}
    </Press>
  );
}

function RowCard({ space }: { space: SocialSpace }) {
  const theme = useTheme(), member = useIsMember(space.id), signal = useSignals().spaces[space.id];
  const details = [space.category, languageName(space.presentation?.language)].filter(Boolean).join(" · ");
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Press href={routes.space(space.id)} label={describe(space, signal)} pressScale={0.985} hoverStyle={{ backgroundColor: theme.wash }} style={{ flex: 1, minWidth: 0, minHeight: 64, flexDirection: "row", alignItems: "center", gap: 13, padding: 8, borderRadius: theme.radius.md }}>
        <SpaceIcon space={space} size={48} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <T variant="label" weight="semibold" numberOfLines={1}>{space.name}</T>
          <T variant="caption" tone="muted" numberOfLines={1}>{space.presentation?.tagline || details}</T>
          {/* Next to the button to join there is no room for both lines. */}
          {member && <People space={space} />}
        </View>
        <SignalMark signal={signal} />
      </Press>
      <JoinButton space={space} size="sm" variant="glass" />
    </View>
  );
}
const layouts = { hero: Hero, tile: Tile, row: RowCard };
