import { startTransition, useEffect, useEffectEvent, useLayoutEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, { scrollTo, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useFrameCallback, useSharedValue } from "react-native-reanimated";
import { withAlpha } from "@nhur/ui";
import { pageColumn, PageScope } from "@/blocks/renderer/page-scope";
import { formatInfo } from "@/features/content/formats";
import { Badge, haptics, Icon, Notice, Press, T, useFonts, useScreen, useTheme } from "@/ui";
import { BlockRow, GUTTER, type RowDrag } from "./block-row";
import { pageBlocks, titleKey, useCompose, useComposer } from "./composer";
import { CoverEditor, useCover } from "./cover";
import { isUntouched } from "./document";
import { PageInput } from "./page-input";
import { StarterRow } from "./templates";

const titlePlaceholder = {
  blog: "Título", question: "¿Qué quieres preguntar?", poll: "¿Sobre qué vamos a votar?", quiz: "Nombre del cuestionario", gallery: "Título de la galería", link: "¿Por qué merece la pena?",
} as const;
/** Fields drawn in each pass. A long draft shows its beginning at once and fills in the rest without blocking. */
const BATCH = 24;
const LIST = "list";

export function Canvas(props: { onLook: () => void; onDesigns: () => void; template: boolean }) {
  const look = useCompose((s) => s.look);
  return <PageScope style={look}><Page {...props} /></PageScope>;
}
function Page({ onLook, onDesigns, template }: { onLook: () => void; onDesigns: () => void; template: boolean }) {
  const { top, bottom, scrollY } = useScreen(), theme = useTheme(), fonts = useFonts(), composer = useComposer();
  const { height: windowHeight } = useWindowDimensions();
  const order = useCompose((s) => s.order), title = useCompose((s) => s.title), format = useCompose((s) => s.draft.format ?? "blog");
  const { titleProblem, bodyProblem, reveal } = useCompose((s) => ({ titleProblem: s.problems[titleKey], bodyProblem: s.problems.body, reveal: s.reveal }));
  const blank = useCompose((s) => !s.title.trim() && isUntouched(pageBlocks(s)));
  const cover = useCover(), look = useCompose((s) => s.look);
  const [shown, setShown] = useState(BATCH);
  useEffect(() => {
    if (shown < order.length) startTransition(() => setShown((count) => count + BATCH));
  }, [order.length, shown]);

  // A new page is ready to write from the first moment.
  const begun = useEffectEvent(() => blank && composer.focus(titleKey));
  useEffect(() => void begun(), []);

  const scroller = useAnimatedRef<Animated.ScrollView>();
  const onScroll = useAnimatedScrollHandler((event) => scrollY.set(event.contentOffset.y));

  // ── Moving blocks ─────────────────────────────────────────────────────────
  const held = useSharedValue(""), shift = useSharedValue(0), pointer = useSharedValue(0);
  const edges = useSharedValue<number[]>([]), from = useSharedValue(-1), to = useSharedValue(-1);
  const startScroll = useSharedValue(0), travelled = useSharedValue(0);
  const follow = useFrameCallback(() => {
    const index = from.get(), slots = edges.get();
    if (index < 0) return;
    // Near the edges the page scrolls by itself, faster the closer it gets.
    const above = top + 70 - pointer.get(), below = pointer.get() - (windowHeight - bottom - 70);
    const speed = above > 0 ? -Math.min(16, above / 5) : below > 0 ? Math.min(16, below / 5) : 0;
    if (speed) scrollTo(scroller, 0, Math.max(0, scrollY.get() + speed), false);
    const distance = shift.get() + scrollY.get() - startScroll.get();
    travelled.set(distance);
    const middle = (slots[index] + slots[index + 1]) / 2 + distance;
    let next = 0;
    for (let slot = 0; slot < slots.length - 1; slot++) if (slot !== index && (slots[slot] + slots[slot + 1]) / 2 < middle) next++;
    to.set(next);
  }, false);
  const begin = (id: string) => {
    const now = composer.getState().order, index = now.indexOf(id);
    const slots: number[] = [];
    for (const item of now) slots.push(composer.placeOf(item)?.top ?? slots.at(-1) ?? 0);
    const last = composer.placeOf(now[now.length - 1]);
    slots.push((last?.top ?? 0) + (last?.height ?? 0));
    edges.set(slots);
    startScroll.set(scrollY.get());
    travelled.set(0);
    to.set(index);
    from.set(index);
    held.set(id);
    follow.setActive(true);
    haptics.press();
  };
  const release = () => {
    follow.setActive(false);
    from.set(-1);
    held.set("");
    shift.set(0);
    travelled.set(0);
  };
  const drop = () => {
    const id = held.get(), target = to.get();
    if (!id) return;
    const same = composer.getState().order.indexOf(id) === target;
    if (same) return release();
    haptics.select();
    composer.move(id, target);
  };
  const key = order.join(" ");
  // The blocks are already in their new places: let go in the same frame.
  const settle = useEffectEvent(() => {
    if (held.get()) release();
  });
  useLayoutEffect(() => settle(), [key]);
  // Stable between renders, so writing the title or adding a block leaves the other rows alone.
  const drag: RowDrag = { held, shift: travelled, finger: shift, pointer, begin, drop };
  const mark = useAnimatedStyle(() => {
    const index = from.get(), target = to.get(), slots = edges.get();
    if (index < 0 || target === index) return { opacity: 0, transform: [{ translateY: 0 }] };
    return { opacity: 1, transform: [{ translateY: slots[target > index ? target + 1 : target] - 1.5 }] };
  });

  useEffect(() => {
    if (!reveal) return;
    const place = composer.placeOf(reveal.id);
    scroller.current?.scrollTo({ y: reveal.id === titleKey ? 0 : Math.max(0, (composer.placeOf(LIST)?.top ?? 0) + (place?.top ?? 0) - top - 24), animated: true });
    if (reveal.id === titleKey && !composer.getState().title.trim()) composer.focus(titleKey);
  }, [composer, reveal, scroller, top]);

  const size = format === "question" ? 36 : 31;
  return (
    <>
    {!!look.paper && <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.canvas }]} />}
    <KeyboardAwareScrollView
      ref={scroller as never}
      onScroll={onScroll as never}
      scrollEventThrottle={16}
      bottomOffset={bottom + 12}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      showsVerticalScrollIndicator={false}
      // Browsers keep the cursor in view on their own, but do not know about the bar that floats over the page.
      style={Platform.OS === "web" && ({ scrollPaddingTop: top + 12, scrollPaddingBottom: bottom + 24 } as object)}
      contentContainerStyle={{ flexGrow: 1, paddingTop: cover ? 0 : top + 10, paddingBottom: bottom + 20 }}
    >
      {!template && <CoverEditor />}
      <View style={pageColumn(look)}>
        <View style={{ paddingLeft: GUTTER, paddingRight: 16, paddingTop: cover ? 14 : 10, gap: 12 }}>
          {format !== "blog" && <Badge icon={formatInfo[format].icon}>{formatInfo[format].label}</Badge>}
          <PageInput
            field={titleKey}
            block={null}
            label="Título"
            placeholder={template ? "Nombre de la plantilla" : titlePlaceholder[format]}
            value={title}
            maxLength={120}
            textStyle={{ color: theme.ink, fontSize: size, lineHeight: Math.round(size * 1.22), letterSpacing: -0.6, ...(fonts.display ? { fontFamily: fonts.display } : { fontWeight: "700" }) }}
            onChangeText={(text) => composer.setTitle(text.replace(/\s*\n\s*/g, " "))}
            onEnter={() => composer.step(titleKey, 1)}
          />
          {!!look.icon && <Press label="Icono de la página" hint="Abre el aspecto" onPress={onLook} style={{ alignSelf: "flex-start" }}><T style={{ fontSize: 42, lineHeight: 54 }}>{look.icon}</T></Press>}
          {!!titleProblem && (
            <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 7 }}>
              <Icon name="alert" size={15} color={theme.danger} />
              <T variant="caption" tone="danger">{titleProblem}</T>
            </View>
          )}
          {!!bodyProblem && <Notice tone="danger">{bodyProblem}</Notice>}
        </View>
        <View onLayout={(event) => composer.measure(LIST, event.nativeEvent.layout.y, 0)} style={{ paddingTop: 10 }}>
          {order.slice(0, shown).map((id) => <BlockRow key={id} id={id} drag={drag} />)}
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: GUTTER, right: 16, top: 0, height: 3, borderRadius: 2, backgroundColor: theme.accent, boxShadow: `0 0 12px ${withAlpha(theme.accent, 0.6)}` }, mark]} />
        </View>
        {blank && !template && <StarterRow onLook={onLook} onDesigns={onDesigns} />}
      </View>
      <Pressable accessibilityLabel="Seguir escribiendo al final" onPress={() => composer.writeAtEnd()} style={{ flexGrow: 1, minHeight: 140 }} />
    </KeyboardAwareScrollView>
    </>
  );
}
