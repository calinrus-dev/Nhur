import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { create } from "zustand";
import { isPlainRating, ratingText, veilOf, type ContentRating, type VeilState } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";
import { Badge, Button, Icon, IconButton, Press, T, useTheme } from "@/ui";

/** What was uncovered on this visit. A thing that is open in a card is also open in its page. */
const useOpened = create<{ ids: Record<string, boolean> }>(() => ({ ids: {} }));
const setOpened = (id: string, open: boolean) => useOpened.setState(({ ids }) => ({ ids: { ...ids, [id]: open } }));

type Rating = ContentRating | null | undefined;
export interface VeilInfo {
  rating: Rating;
  state: VeilState;
  covered: boolean;
  /** It was uncovered with a touch, so another one covers it again. */
  lifted: boolean;
  toggle: () => void;
}
/** `id` is the same wherever that thing is drawn: `entry:…`, `message:…`, `picture:…`. */
export function useVeil(id: string, rating: Rating, own = false): VeilInfo {
  const state = useSocialSelector((s) => veilOf(s, rating, own)), opened = useOpened(({ ids }) => !!ids[id]);
  const covered = state === "closed" || (state !== "none" && !opened);
  return { rating, state, covered, lifted: state !== "none" && !covered, toggle: () => setOpened(id, covered) };
}
/** Whether something is covered at this moment, for what happens on a touch. */
export const coveredNow = (viewer: Parameters<typeof veilOf>[0], id: string, rating: Rating) => {
  const state = veilOf(viewer, rating);
  return state === "closed" || (state !== "none" && !useOpened.getState().ids[id]);
};
/** The same while drawing a list, for each of its items. */
export function useCoveredCheck() {
  const ids = useOpened((state) => state.ids);
  const viewer = useSocialSelector((s) => ({ age: s.age, sensitive: s.sensitive }));
  return (id: string, rating: Rating) => {
    const state = veilOf(viewer, rating);
    return state === "closed" || (state !== "none" && !ids[id]);
  };
}

/** Takes the place of what is covered. Nothing of it is drawn or downloaded underneath. */
export function VeilPanel({ rating, state, onOpen, small = false, style }: { rating: ContentRating; state: VeilState; onOpen?: () => void; /** For a tile: only the icon and the reason. */ small?: boolean; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme(), closed = state === "closed";
  const reason = closed ? "No está disponible para tu cuenta" : ratingText(rating);
  const box: ViewStyle = { minHeight: small ? undefined : 132, alignItems: "center", justifyContent: "center", gap: small ? 4 : 7, padding: small ? 8 : 18, overflow: "hidden", backgroundColor: theme.raised, borderRadius: theme.radius.md, borderCurve: "continuous" };
  const body = (
    <>
      <Icon name={closed ? "lock" : "eyeOff"} size={small ? 20 : 26} color={theme.accentInk} />
      <T variant={small ? "caption" : "label"} weight="semibold" align="center" numberOfLines={3}>{reason}</T>
      {!closed && !small && <T variant="caption" tone="muted" align="center">Toca para verlo</T>}
    </>
  );
  return closed || !onOpen ? (
    <View accessible accessibilityLabel={reason} style={[box, style]}>{body}</View>
  ) : (
    <Press label={`Contenido tapado: ${reason}`} hint="Lo enseña" haptic="select" pressScale={0.99} onPress={onOpen} style={[box, style]}>{body}</Press>
  );
}
/** Covers what is inside until the person opens it, and lets them cover it again. */
export function Veil({ id, rating, own, over = false, small, style, children }: {
  id: string;
  rating: Rating;
  /** Whoever made it already knows what it is. */
  own?: boolean;
  /** On a picture the button to cover it again floats; on a text it goes below. */
  over?: boolean;
  small?: boolean;
  /** Size of the panel, usually the one that the content will have. */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const veil = useVeil(id, rating, own);
  if (veil.covered) return <VeilPanel rating={rating!} state={veil.state} onOpen={veil.toggle} small={small} style={style} />;
  if (!veil.lifted) return children;
  return over ? (
    <View style={style}>
      {children}
      <IconButton icon="eyeOff" size="sm" label="Volver a tapar" color="#FFFFFF" onPress={veil.toggle} style={{ position: "absolute", top: 8, left: 8, backgroundColor: "rgba(0, 0, 0, 0.58)" }} />
    </View>
  ) : (
    <>
      {children}
      <Button size="sm" variant="ghost" icon="eyeOff" onPress={veil.toggle}>Volver a tapar</Button>
    </>
  );
}

/** Mark of something that asks for an age or a warning. Draws nothing for what is for everyone. */
export function RatingBadge({ rating, short = false, style }: { rating: Rating; /** Only the age, or an icon without it. */ short?: boolean; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  if (!rating || isPlainRating(rating)) return null;
  return (
    <View accessible accessibilityLabel={`Contenido marcado: ${ratingText(rating)}`} style={{ alignSelf: "flex-start" }}>
      <Badge color={rating.age === 18 ? theme.danger : theme.warning} icon={rating.age ? undefined : "eyeOff"} style={style}>
        {short ? (rating.age ? `+${rating.age}` : "Aviso") : ratingText(rating)}
      </Badge>
    </View>
  );
}
