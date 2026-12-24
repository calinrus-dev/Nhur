import { useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { coverFocus, pageStyle } from "@nhur/blocks";
import { entryRating, isPlainRating, type Block, type ContentRating, type PictureRef } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { BlockRenderer, documentSections, SectionList } from "@/blocks/renderer/block-renderer";
import { RatingBadge, useRating, useVeil, VeilPanel } from "@/features/safety";
import { useSocialSelector } from "@/features/social/social-context";
import { accentGradient, Button, Card, CoverHeader, IconButton, Screen, ScreenHeader, Sheet, T, useScreen, useTheme, useWide } from "@/ui";

export interface ReaderProps {
  title: string;
  spaceId?: string | null;
  channelId?: string | null;
  picture: PictureRef | null;
  /** Over the picture: title and what goes with it. */
  hero: ReactNode;
  /** Between the picture and the text. */
  lead?: ReactNode;
  /** The document, or something else in its place such as a payment. */
  blocks: Block[] | null;
  locked?: ReactNode;
  entryId?: string;
  /** Reading ends here: what follows does not count for the progress. */
  after: ReactNode;
  /** Side column of wide screens. */
  aside?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  dock?: ReactNode;
  /** Opens the page at what follows the text. */
  startAfter?: boolean;
  /** What covers the page until it is opened. An Entry finds its own by `entryId`. */
  veil?: { id: string; rating: ContentRating | undefined; own: boolean };
}
/** Long document with its picture, index and progress. Entries and wiki pages share it. */
export function Reader({ veil: given, ...props }: ReaderProps) {
  const found = useRating((s) => {
    const entry = props.entryId ? s.entries.find((item) => item.id === props.entryId) : undefined;
    // Whoever is in the Space already accepted what it asks for: only what this Entry says for itself is left.
    return entry && (entry.spaceId && s.memberships.includes(entry.spaceId) ? entry.rating : entryRating(s, entry));
  });
  const written = useSocialSelector((s) => !!props.entryId && s.entries.find((item) => item.id === props.entryId)?.authorId === s.ownerId);
  const { id, rating, own } = given ?? { id: `entry:${props.entryId}`, rating: found, own: written };
  const veil = useVeil(id, rating, own);
  if (veil.covered)
    // The title is what was already read before coming in. The rest waits, comments included.
    return (
      <Page
        {...props}
        picture={null}
        lead={undefined}
        aside={undefined}
        blocks={null}
        locked={<VeilPanel rating={rating!} state={veil.state} onOpen={veil.toggle} style={{ minHeight: 240 }} />}
        after={null}
        startAfter={false}
      />
    );
  if (isPlainRating(rating)) return <Page {...props} />;
  return (
    <Page
      {...props}
      lead={
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <RatingBadge rating={rating} />
            {veil.lifted && <Button size="sm" variant="ghost" icon="eyeOff" onPress={veil.toggle}>Volver a tapar</Button>}
          </View>
          {props.lead}
        </>
      }
    />
  );
}
function Page({ title, spaceId, channelId, actions, footer, dock, ...page }: Omit<ReaderProps, "veil">) {
  const progress = useSharedValue(0), wide = useWide();
  const [index, setIndex] = useState(false);
  const sections = page.blocks ? documentSections(page.blocks) : [];
  return (
    <Screen
      title={title}
      spaceId={spaceId}
      channelId={channelId}
      scroll={false}
      footer={footer}
      dock={dock}
      header={
        <ReaderHeader title={title} progress={progress}>
          {!wide && sections.length > 2 && <IconButton icon="list" label="Índice" onPress={() => setIndex(true)} />}
          {actions}
        </ReaderHeader>
      }
    >
      <ReaderPage {...page} progress={progress} index={index} onIndex={setIndex} />
    </Screen>
  );
}
function ReaderHeader({ title, progress, children }: { title: string; progress: SharedValue<number>; children: ReactNode }) {
  const theme = useTheme(), { scrollY } = useScreen();
  const [width, setWidth] = useState(0);
  const name = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [150, 220], [0, 1], "clamp") }));
  const lit = theme.light === "immersive" && theme.motion;
  const bar = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [30, 90], [0, 1], "clamp"), transform: [{ translateX: (progress.get() - 1) * width }] }));
  return (
    <View style={{ flex: 1 }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <ScreenHeader right={<View style={{ flexDirection: "row" }}>{children}</View>}>
        <Animated.View style={name}><T variant="subheading" accessibilityRole="none" numberOfLines={1}>{title}</T></Animated.View>
      </ScreenHeader>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: lit ? 12 : 2.5, marginBottom: lit ? -9.5 : 0, overflow: "hidden" }}>
        <Animated.View style={[{ height: 2.5, width: "100%", boxShadow: lit ? `0 0 10px ${withAlpha(theme.accentAlt, 0.9)}` : undefined }, accentGradient(theme, 90), bar]} />
      </View>
    </View>
  );
}
function ReaderPage({ picture, hero, lead, blocks, locked, entryId, after, aside, startAfter = false, progress, index, onIndex }: Omit<ReaderProps, "veil" | "title" | "spaceId" | "channelId" | "actions" | "footer" | "dock"> & {
  progress: SharedValue<number>;
  index: boolean;
  onIndex: (open: boolean) => void;
}) {
  const { top, bottom, scrollY } = useScreen(), theme = useTheme(), wide = useWide();
  const scroller = useRef<Animated.ScrollView>(null), content = useRef<View>(null), tail = useRef<View>(null);
  const targets = useRef(new Map<string, View>());
  const pageHeight = useSharedValue(0), afterHeight = useSharedValue(0);
  const sections = blocks ? documentSections(blocks) : [], full = !!blocks && pageStyle(blocks).width === "full";
  const onScroll = useAnimatedScrollHandler((event) => {
    const y = event.contentOffset.y, end = pageHeight.get() - afterHeight.get() - event.layoutMeasurement.height;
    scrollY.set(y);
    progress.set(end <= 0 ? 1 : Math.min(1, Math.max(0, y / end)));
  });
  const scrollTo = (target: View | null | undefined) => {
    if (target && content.current)
      target.measureLayout(content.current, (_x, y) => scroller.current?.scrollTo({ y, animated: theme.motion }), () => {});
  };
  const start = useRef(startAfter);
  useEffect(() => {
    if (!start.current) return;
    start.current = false;
    // Pictures reserve their room from the first layout, so one wait is enough.
    const timer = setTimeout(() => {
      if (tail.current && content.current)
        tail.current.measureLayout(content.current, (_x, y) => scroller.current?.scrollTo({ y, animated: true }), () => {});
    }, 420);
    return () => clearTimeout(timer);
  }, []);
  const pick = (id: string) => {
    onIndex(false);
    scrollTo(targets.current.get(id));
  };
  return (
    <>
      <Animated.ScrollView
        ref={scroller}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={(_width, height) => pageHeight.set(height)}
        contentContainerStyle={{ paddingTop: top + 12, paddingBottom: bottom + 28, paddingHorizontal: 16, width: "100%", maxWidth: (full ? 1080 : 760) + (wide ? ASIDE + GAP : 0), alignSelf: "center" }}
      >
        <View ref={content} collapsable={false} style={{ gap: 22 }}>
          <CoverHeader picture={picture} focus={coverFocus(blocks ?? [])} height={picture ? (wide ? 400 : 330) : top + 170}>{hero}</CoverHeader>
          <View style={wide ? s.columns : undefined}>
            <View style={wide ? s.main : { gap: 22 }}>
              {lead}
              {blocks ? (
                <BlockRenderer
                  blocks={blocks}
                  entryId={entryId}
                  onJump={scrollTo}
                  onSectionRef={(id, section) => {
                    if (section) targets.current.set(id, section);
                    else targets.current.delete(id);
                  }}
                />
              ) : locked}
              <View ref={tail} collapsable={false} onLayout={(event) => afterHeight.set(event.nativeEvent.layout.height)} style={{ gap: 30, paddingTop: 10 }}>{after}</View>
            </View>
            {wide && (
              <View style={[s.aside, Platform.OS === "web" && ({ position: "sticky", top: top + 16 } as object)]}>
                {sections.length > 1 && (
                  <Card style={{ padding: 10, gap: 4 }}>
                    <T variant="label" tone="muted" style={{ paddingHorizontal: 10, paddingTop: 4 }}>En esta página</T>
                    <SectionList sections={sections} onPick={pick} />
                  </Card>
                )}
                {aside}
              </View>
            )}
          </View>
        </View>
      </Animated.ScrollView>
      <Sheet open={index} onClose={() => onIndex(false)} title="Índice">
        <View style={{ marginHorizontal: -8 }}><SectionList sections={sections} onPick={pick} /></View>
      </Sheet>
    </>
  );
}
const ASIDE = 300, GAP = 36;
const s = StyleSheet.create({
  columns: { flexDirection: "row", gap: GAP, alignItems: "flex-start" },
  main: { flex: 1, minWidth: 0, gap: 24 },
  aside: { width: ASIDE, gap: 18 },
});
