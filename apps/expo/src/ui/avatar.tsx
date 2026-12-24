import { View, type StyleProp, type ViewStyle } from "react-native";
import type { Cosmetics, PictureRef, SocialSpace } from "@nhur/domain";
import { hueColor, legible, mixHex } from "@nhur/ui";
import { useMember } from "@/data/social/selectors";
import type { PresenceStatus } from "@/data/realtime";
import { useFormat, useText } from "@/i18n";
import { AvatarFrame } from "./frames";
import { GlowEdge } from "./glow";
import { gradient } from "./gradient";
import { Picture } from "./picture";
import { T } from "./text";
import { useTheme } from "./theme";

const hueOf = (text: string) => [...text].reduce((hash, letter) => (hash * 31 + letter.codePointAt(0)!) % 360, 7);
const initials = (name: string) =>
  name
    .split(/[\s·._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join("")
    .toUpperCase();

export interface AvatarProps {
  name: string;
  picture?: PictureRef | null;
  size?: number;
  /** Base colour of the generated picture. Each name has its own when this is missing. */
  color?: string;
  ring?: "none" | "glow" | "prism";
  /** Frame the person wears. It takes the place of the ring. */
  frame?: Cosmetics["frame"];
  /** Whether the frame moves. By default only on large pictures, so lists stay still. */
  live?: boolean;
  presence?: PresenceStatus;
  shape?: "circle" | "squircle";
  style?: StyleProp<ViewStyle>;
}
export function Avatar({ name, picture, size = 42, color, ring = "none", frame = "none", live = size >= 72, presence, shape = "squircle", style }: AvatarProps) {
  const theme = useTheme(), { kit } = useText();
  const hue = hueOf(name);
  // Dark enough for white initials whatever the colour is.
  const from = legible(color ?? hueColor(hue, 0.62, 0.56), ["#FFFFFF"], 2.6);
  const to = color ? mixHex(from, "#000000", 0.5) : hueColor((hue + 48) % 360, 0.7, 0.3);
  const radius = shape === "circle" ? size / 2 : size * (theme.corners === "sharp" ? 0.16 : 0.34);
  const gap = ring === "none" ? 0 : Math.max(3, size * 0.075);
  const dot = Math.max(9, size * 0.26);
  return (
    <View style={[{ width: size, height: size }, style]}>
      {frame !== "none" ? <AvatarFrame kind={frame} size={size} radius={radius} live={live} /> : ring !== "none" && (
        <View style={{ position: "absolute", inset: -gap }}>
          <GlowEdge radius={radius + gap} width={ring === "prism" ? 2.2 : 1.6} colors={ring === "prism" ? ["#F0ABFC", "#67E8F9"] : undefined} />
        </View>
      )}
      <View style={{ flex: 1, borderRadius: radius, borderCurve: "continuous", overflow: "hidden" }}>
        {picture ? (
          <Picture source={picture} style={{ flex: 1 }} />
        ) : (
          <View
            style={[
              { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: from },
              gradient(`linear-gradient(140deg, ${from}, ${to})`),
            ]}
          >
            <T variant="label" weight="display" color="#FFFFFF" allowFontScaling={false} style={{ fontSize: size * 0.36, lineHeight: size * 0.46, textShadowColor: "rgba(0, 0, 0, 0.35)", textShadowRadius: size * 0.08, textShadowOffset: { width: 0, height: 1 } }}>
              {initials(name) || "N"}
            </T>
          </View>
        )}
      </View>
      {presence && (
        <View
          accessibilityLabel={kit[presence]}
          style={{
            position: "absolute",
            right: -dot * 0.18,
            bottom: -dot * 0.18,
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            borderWidth: Math.max(2, dot * 0.2),
            borderColor: theme.canvas,
            backgroundColor: presence === "online" ? theme.success : theme.warning,
          }}
        />
      )}
    </View>
  );
}

/** Avatar of a person as seen in a Space, or in Global when `spaceId` is empty. */
export function MemberAvatar({ userId, spaceId, name, ...props }: Omit<AvatarProps, "name" | "picture" | "ring" | "frame"> & { userId: string; spaceId?: string | null; name?: string }) {
  const member = useMember(userId, spaceId, name);
  return (
    <Avatar {...props} name={member.name} picture={member.avatar} frame={member.cosmetics?.frame} ring={member.plan === "glow_up" ? "prism" : member.plan === "glow" ? "glow" : "none"} />
  );
}

export function SpaceIcon({ space, size = 48, active = false }: { space: SocialSpace; size?: number; active?: boolean }) {
  return (
    <Avatar
      name={space.name}
      picture={space.presentation?.avatar ?? space.presentation?.cover ?? `asset:${space.art}`}
      size={size}
      ring={active ? "glow" : "none"}
    />
  );
}
export const spaceCover = (space: SocialSpace): PictureRef => space.presentation?.cover ?? `asset:${space.art}`;

/** Overlapping faces with the total at the end. */
export function AvatarStack({ people, size = 28, max = 5, total }: { people: { id: string; name: string; picture?: PictureRef | null }[]; size?: number; max?: number; total?: number }) {
  const theme = useTheme(), { number } = useFormat();
  const count = total ?? people.length, shown = people.slice(0, max);
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {shown.map((person, index) => (
        <View key={person.id} style={{ marginLeft: index ? -size * 0.32 : 0, borderRadius: size, borderWidth: 2, borderColor: theme.canvas }}>
          <Avatar name={person.name} picture={person.picture} size={size} shape="circle" />
        </View>
      ))}
      {count > shown.length && (
        <T variant="caption" tone="muted" style={{ marginLeft: 6 }}>
          +{number(count - shown.length)}
        </T>
      )}
    </View>
  );
}
