import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from "react-native-reanimated";
import { maskIsShut, type MaskSection, type PictureRef, type SocialMask, type SocialState } from "@nhur/domain";
import { mixHex, withAlpha } from "@nhur/ui";
import { useOwnerId } from "@/data/social/selectors";
import { useVeil, VeilPanel } from "@/features/safety";
import { Badge, Card, GlowEdge, glowShadow, gradient, Picture, Press, Reveal, Row, Section, Sheet, springs, T, useTheme } from "@/ui";

/** A character can be seen when its Space can, and its account is not blocked. */
export const visibleMask = (state: SocialState, mask: SocialMask) =>
  !mask.archived &&
  !state.blocked.includes(mask.ownerId) &&
  !maskIsShut(state, mask) &&
  (state.memberships.includes(mask.spaceId) || state.spaces.some((space) => space.id === mask.spaceId && space.visibility === "public"));

export const maskColors = (color: string): [string, string] => [color, mixHex(color, "#FFFFFF", 0.45)];

const limit = (value: number, edge: number) => {
  "worklet";
  return Math.min(edge, Math.max(-edge, value));
};

/** Collectible card of a character. With `tilt`, it follows the finger and catches the light. */
export function MaskCard({ mask, width, tilt = false, caption, onPress }: {
  mask: SocialMask;
  width: number;
  tilt?: boolean;
  caption?: string;
  onPress: () => void;
}) {
  const theme = useTheme(), veil = useVeil(`mask:${mask.id}`, mask.rating, mask.ownerId === useOwnerId());
  const rotateX = useSharedValue(0), rotateY = useSharedValue(0);
  const radius = theme.radius.lg;
  const settle = () => {
    "worklet";
    rotateX.set(withSpring(0, springs.bouncy));
    rotateY.set(withSpring(0, springs.bouncy));
  };
  const pan = Gesture.Pan()
    .enabled(tilt && theme.motion)
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onUpdate((event) => {
      rotateY.set(limit(event.translationX / 5, 16));
      rotateX.set(limit(-event.translationY / 7, 11));
    })
    .onFinalize(settle);
  const body = useAnimatedStyle(() => ({
    transform: [{ perspective: 700 }, { rotateX: `${rotateX.get()}deg` }, { rotateY: `${rotateY.get()}deg` }],
  }));
  const sheen = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.abs(rotateY.get()) / 9),
    transform: [{ translateX: rotateY.get() * width * 0.045 }],
  }));
  if (veil.covered) return <VeilPanel small rating={mask.rating!} state={veil.state} onOpen={onPress} style={{ width, height: width * 1.45, borderRadius: radius }} />;
  return (
    <GestureDetector gesture={pan} touchAction="pan-y">
      <Animated.View style={[{ width, height: width * 1.45 }, body]}>
        <Press
          label={`${mask.name}. ${mask.tagline}`}
          onPress={onPress}
          style={{ flex: 1, borderRadius: radius, borderCurve: "continuous", boxShadow: glowShadow(theme, 0.45, mask.color) }}
        >
          <View style={{ flex: 1, borderRadius: radius, borderCurve: "continuous", overflow: "hidden" }}>
            <Picture source={mask.avatar ?? mask.cover} style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha(mask.color, 0.28)} 0%, rgba(0, 0, 0, 0) 38%, rgba(0, 0, 0, 0.9) 100%)`)]} />
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, gradient("linear-gradient(115deg, rgba(255, 255, 255, 0) 32%, rgba(255, 255, 255, 0.3) 50%, rgba(255, 255, 255, 0) 68%)"), sheen]}
            />
            <View style={{ flex: 1, justifyContent: "flex-end", padding: 11, gap: 3 }}>
              {!!caption && <Badge color="#FFFFFF">{caption}</Badge>}
              <T variant="subheading" weight="display" color="#FFFFFF" numberOfLines={2}>{mask.name}</T>
              {!!mask.tagline && <T variant="caption" color="rgba(255, 255, 255, 0.78)" numberOfLines={2}>{mask.tagline}</T>}
            </View>
          </View>
          <GlowEdge radius={radius} colors={maskColors(mask.color)} />
        </Press>
      </Animated.View>
    </GestureDetector>
  );
}

function StatBar({ label, value, max, color, index }: { label: string; value: number; max: number; color: string; index: number }) {
  const theme = useTheme();
  const ratio = max ? Math.min(1, value / max) : 0;
  const filled = useSharedValue(0);
  useEffect(() => {
    filled.set(theme.motion ? withDelay(index * 70, withSpring(ratio, springs.smooth)) : ratio);
  }, [filled, index, ratio, theme.motion]);
  const bar = useAnimatedStyle(() => ({ width: `${Math.max(0, filled.get()) * 100}%` }));
  return (
    <View accessible accessibilityLabel={`${label}: ${value} de ${max}`} style={{ gap: 5 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <T variant="label" style={{ flex: 1 }}>{label}</T>
        <T variant="label" tone="muted">{value}</T>
      </View>
      <View style={{ height: 9, borderRadius: 5, backgroundColor: theme.fill }}>
        <Animated.View
          style={[{ height: "100%", borderRadius: 5, boxShadow: `0 0 ${12 * theme.glow}px ${withAlpha(color, 0.7 * theme.glow)}` }, gradient(`linear-gradient(90deg, ${maskColors(color).join(", ")})`), bar]}
        />
      </View>
    </View>
  );
}

function SectionBody({ section, color, onOpen }: { section: MaskSection; color: string; onOpen: (picture: PictureRef) => void }) {
  const theme = useTheme();
  if (section.kind === "text") return <Card><T selectable style={{ lineHeight: 25 }}>{section.text}</T></Card>;
  if (section.kind === "fields")
    return (
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {section.fields?.map((field, index) => (
          <View key={index} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, paddingVertical: 10, borderTopWidth: index ? StyleSheet.hairlineWidth : 0, borderTopColor: theme.lineStrong }}>
            <T variant="caption" tone="muted" style={{ minWidth: 96 }}>{field.label}</T>
            <T variant="callout" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 160 }}>{field.value}</T>
          </View>
        ))}
      </Card>
    );
  if (section.kind === "stats")
    return (
      <Card>
        {section.stats?.map((stat, index) => <StatBar key={index} {...stat} color={color} index={index} />)}
      </Card>
    );
  if (section.kind === "tags")
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {section.tags?.map((tag, index) => (
          <View key={index} style={{ paddingHorizontal: 13, paddingVertical: 7, borderRadius: theme.radius.pill, backgroundColor: withAlpha(color, 0.16), borderWidth: 1, borderColor: withAlpha(color, 0.45) }}>
            <T variant="callout">{tag}</T>
          </View>
        ))}
      </View>
    );
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {section.images?.map((image, index) => (
        <Press key={index} label={`Ver imagen ${index + 1} de ${section.title}`} onPress={() => onOpen(image)} style={{ flexGrow: 1, flexBasis: "30%", aspectRatio: 1 }}>
          <Picture source={image} style={{ flex: 1, borderRadius: theme.radius.md }} />
        </Press>
      ))}
    </View>
  );
}

/** Templates come with blank facts. They are for whoever writes the sheet and not for whoever reads it. */
const written = (section: MaskSection): MaskSection => (section.fields ? { ...section, fields: section.fields.filter((field) => field.value.trim()) } : section);
const hasContent = (section: MaskSection) =>
  !!(section.text?.trim() || section.fields?.length || section.stats?.length || section.tags?.length || section.images?.length);

/** The written part of a character sheet. */
export function MaskSections({ mask }: { mask: SocialMask }) {
  const [open, setOpen] = useState<PictureRef | null>(null);
  const sections = mask.sections.map(written).filter(hasContent);
  return (
    <>
      {sections.map((section, index) => (
        <Reveal key={section.id} index={index + 1}>
          <Section title={section.title}>
            <SectionBody section={section} color={mask.color} onOpen={setOpen} />
          </Section>
        </Reveal>
      ))}
      {!sections.length && <Row title="Ficha en blanco" subtitle="Esta Máscara todavía no tiene historia." icon="scroll" />}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={mask.name}>
        <Picture source={open} fit="contain" style={{ width: "100%", aspectRatio: 1, borderRadius: 16 }} />
      </Sheet>
    </>
  );
}
