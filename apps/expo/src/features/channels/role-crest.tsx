/** Crest, badge and name colour of the roles of a Space, and of its team. */
import { useId, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Stop } from "react-native-svg";
import { roleLook, roleTier, type Cosmetics, type MemberView, type RoleShape, type SpaceRole } from "@nhur/domain";
import { accentPalette, contrastRatio, legible, mixHex, withAlpha, type GlowTheme } from "@nhur/ui";
import { gradient, Halo, Icon, MemberName, Press, readingRatio, T, useTheme, type IconName, type TProps } from "@/ui";
import { icons } from "@/ui/icons";

/** Points of a star of `points` tips around the centre of a 48 × 48 box. */
const burst = (points: number, outer: number, inner: number) =>
  `M${Array.from({ length: points * 2 }, (_, index) => {
    const angle = (index * Math.PI) / points - Math.PI / 2, radius = index % 2 ? inner : outer;
    return `${(24 + Math.cos(angle) * radius).toFixed(2)} ${(24 + Math.sin(angle) * radius).toFixed(2)}`;
  }).join("L")}Z`;
const outlines: Record<RoleShape, string> = {
  shield: "M24 4 L41 9.5 V23 C41 33.5 33.5 40.5 24 44.5 C14.5 40.5 7 33.5 7 23 V9.5 Z",
  hexagon: "M24 4 L41.5 14 V34 L24 44 L6.5 34 V14 Z",
  star: burst(8, 21.5, 16.5),
  gem: "M24 3.5 L44.5 24 L24 44.5 L3.5 24 Z",
  round: "M24 4 A20 20 0 1 1 23.99 4 Z",
  banner: "M8.5 5 H39.5 V43 L24 36.5 L8.5 43 Z",
};
const rays = burst(16, 24, 15);

/** Both ends of the gradient of a role. With a single colour, the second one is a deeper tone of it. */
export function roleColors(role: SpaceRole): [string, string] {
  const from = role.customColor ?? accentPalette[role.color].border;
  return [from, role.background ?? mixHex(from, "#000000", 0.42)];
}
/** Colour of the role, moved only as far as needed to read a name over the surfaces of the theme. */
export const roleInk = (theme: GlowTheme, role: SpaceRole) => legible(roleColors(role)[0], [theme.canvas, theme.raised], readingRatio(theme));

const staffRole = (id: string, name: string, rank: number, customColor: string, background: string, icon: IconName, shape: RoleShape): SpaceRole => ({
  id, name, rank, customColor, background, icon, shape, glow: true, color: "amber", memberIds: [],
});
/** The team is built in, so its crests are too. */
export const staffRoles: Record<NonNullable<MemberView["staff"]>, SpaceRole> = {
  owner: staffRole("owner", "Propietario", 1000, "#FCD34D", "#EA580C", "crown", "star"),
  admin: staffRole("admin", "Administración", 900, "#F472B6", "#7C3AED", "shieldCheck", "shield"),
  moderator: staffRole("moderator", "Moderación", 500, "#38BDF8", "#1D4ED8", "gavel", "hexagon"),
};
/** What stands out about a person: their place in the team or, without one, their highest role. */
export const topRole = (person: Pick<MemberView, "staff" | "role">) => person.role ?? (person.staff ? staffRoles[person.staff] : null);

export const roleIcon = (role: SpaceRole): IconName => {
  const { icon } = roleLook(role);
  return Object.hasOwn(icons, icon) ? (icon as IconName) : "shield";
};

export function RoleCrest({ role, size = 40 }: { role: SpaceRole; size?: number }) {
  const theme = useTheme();
  const id = `crest-${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [from, to] = roleColors(role), { shape } = roleLook(role), tier = roleTier(role);
  const middle = mixHex(from, to, 0.5);
  const ink = contrastRatio("#FFFFFF", middle) >= contrastRatio("#0A0812", middle) ? "#FFFFFF" : "#0A0812";
  const outline = outlines[shape], small = size < 28;
  const light = role.glow ? theme.glow : 0;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {light > 0 && (size >= 72 ? (
        <Halo color={from} size={size * 2.1} />
      ) : (
        <View style={[{ position: "absolute", inset: -size * 0.3, pointerEvents: "none" }, gradient(`radial-gradient(circle at 50% 50%, ${withAlpha(from, 0.55 * light)} 0%, ${withAlpha(from, 0)} 68%)`)]} />
      ))}
      <Svg width={size} height={size} viewBox="0 0 48 48" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={mixHex(from, "#FFFFFF", 0.14)} />
            <Stop offset="0.45" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
          <LinearGradient id={`${id}-light`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.75} />
            <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.3} />
          </LinearGradient>
        </Defs>
        {tier === 3 && !small && <Path d={rays} fill={from} opacity={0.3} />}
        <G transform={tier >= 2 && !small ? "translate(2.9 2.9) scale(0.88)" : undefined}>
          <Path d={outline} fill={`url(#${id})`} stroke={`url(#${id})`} strokeWidth={3} strokeLinejoin="round" />
          {!small && <Path d={outline} fill="none" stroke={`url(#${id}-light)`} strokeWidth={1.4} strokeLinejoin="round" transform="translate(2.4 2.4) scale(0.9)" />}
        </G>
        {tier >= 2 && !small && <Path d={outline} fill="none" stroke={from} strokeOpacity={0.75} strokeWidth={1.1} strokeLinejoin="round" transform="translate(-0.7 -0.7) scale(1.03)" />}
      </Svg>
      <View style={{ marginBottom: shape === "banner" ? size * 0.1 : 0 }}>
        <Icon name={roleIcon(role)} size={size * (small ? 0.56 : 0.42)} color={ink} strokeWidth={small ? 2.6 : 2.1} />
      </View>
    </View>
  );
}

export function RoleBadge({ role, onPress }: { role: SpaceRole; onPress?: () => void }) {
  const theme = useTheme(), [from, to] = roleColors(role);
  const body = (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", flexShrink: 1, gap: 5, minHeight: 23, paddingLeft: 3, paddingRight: 9, borderRadius: theme.corners === "sharp" ? theme.radius.sm : 12, borderCurve: "continuous", borderWidth: 1, borderColor: withAlpha(from, 0.45), backgroundColor: theme.raised },
        gradient(`linear-gradient(100deg, ${withAlpha(from, 0.2)}, ${withAlpha(to, 0.12)})`),
      ]}
    >
      <RoleCrest role={role} size={17} />
      <T variant="micro" weight="semibold" color={legible(from, [mixHex(theme.raised, from, 0.2)], readingRatio(theme))} numberOfLines={1} style={{ flexShrink: 1 }}>
        {role.name}
      </T>
    </View>
  );
  return onPress ? <Press label={`Rol ${role.name}`} hitSlop={10} onPress={onPress}>{body}</Press> : body;
}

/** Name of a person painted with the colour of their role, unless they wear a style of their own. */
export function RoleName({ name, role, look = "plain", style, ...text }: { name: string; role: SpaceRole | null; look?: Cosmetics["name"] } & Omit<TProps, "children" | "role" | "stops">) {
  const theme = useTheme();
  if (!role || look !== "plain") return <MemberName name={name} look={look} style={style} {...text} />;
  const color = roleInk(theme, role);
  const light = role.glow && theme.glow > 0 && { textShadowColor: withAlpha(color, 0.7 * theme.glow), textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } };
  return <MemberName name={name} color={color} style={[light, style]} {...text} />;
}

/** Crest with its role under it, for the top of a sheet. */
export function RoleHero({ role, line, children }: { role: SpaceRole; line?: string; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: "center", gap: 14, paddingTop: 14, paddingBottom: 4 }}>
      {children ?? <RoleCrest role={role} size={116} />}
      <View style={{ alignItems: "center", gap: 3 }}>
        <T variant="title" align="center" color={roleInk(theme, role)}>{role.name || "Nuevo rol"}</T>
        {!!line && <T variant="callout" tone="muted" align="center">{line}</T>}
      </View>
    </View>
  );
}
