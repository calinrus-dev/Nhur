import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";
import Animated, { FadeIn, FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { canManageSpace, sameValue, spaceLimits, spacePatchError, themePresets, type ContentRating, type SocialSpace, type SpacePatch } from "@nhur/domain";
import { useSpace } from "@/data/social/selectors";
import { CharterEditor } from "@/features/governance";
import { RatingField } from "@/features/safety";
import { useAreaReady } from "@/features/social/areas";
import { useSocialSelector } from "@/features/social/social-context";
import { Button, confirm, Empty, Field, Glass, IconButton, mark, Notice, PageTabs, routes, Screen, ScreenHeader, Segmented, T, toast, useScreen, useTheme, useWide, type IconName } from "@/ui";
import { draftOf, patchBetween, useDraftHistory, type EditDraft, type SpaceDraft } from "./draft";
import { CategoryField, LanguageField, PictureField, RulesField, TagsField } from "./fields";
import { useSaveSpace } from "./save-space";
import { HomePanel, LevelsPanel } from "./studio-home";
import { BackdropPanel, ColorPanel, FontPanel, GlassPanel, ReadingNotice, ShapesPanel, ThemesPanel, type LookPanelProps } from "./studio-look";
import { SpacePreview } from "./theme-preview";

const tabs = [
  { value: "themes", label: "Temas", icon: "wand" }, { value: "color", label: "Color", icon: "palette" }, { value: "backdrop", label: "Fondo", icon: "image" },
  { value: "glass", label: "Cristal y luz", icon: "sparkles" }, { value: "font", label: "Letra", icon: "type" }, { value: "shapes", label: "Formas y burbujas", icon: "chat" },
  { value: "cover", label: "Portada e icono", icon: "camera" }, { value: "home", label: "Inicio", icon: "home" }, { value: "levels", label: "Niveles", icon: "star" },
  { value: "about", label: "Ficha y normas", icon: "scrollText" },
] as const satisfies readonly { value: string; label: string; icon: IconName }[];
type Tab = (typeof tabs)[number]["value"];
const lookTabs: readonly Tab[] = ["themes", "color", "backdrop", "glass"];

export function SpaceStudioScreen() {
  const { space: spaceId } = useLocalSearchParams<{ space: string }>();
  const space = useSpace(spaceId);
  const allowed = useSocialSelector((s) => canManageSpace(s, spaceId));
  if (!space || !allowed)
    return (
      <Screen title="Estudio" header={<ScreenHeader title="Estudio" fallback={routes.spaces()} />}>
        <Empty icon="lock" title="No puedes abrir este estudio" body="Lo usan quienes tienen permiso para gestionar el Entorno." action={{ children: "Ir a Entornos", href: routes.spaces() }} />
      </Screen>
    );
  return <Studio key={space.id} space={space} />;
}

function Studio({ space }: { space: SocialSpace }) {
  const saveSpace = useSaveSpace(), navigation = useNavigation(), insets = useSafeAreaInsets();
  const [saved, setSaved] = useState(() => draftOf(space));
  const { draft, edit, undo, redo, canUndo, canRedo } = useDraftHistory(saved);
  const [busy, setBusy] = useState(false);
  const [savedRating, setSavedRating] = useState(space.presentation?.rating), [rating, setRating] = useState(savedRating);
  const look = patchBetween(saved, draft);
  // JSON drops what is undefined, so being for everyone says so with a value.
  const patch: SpacePatch = sameValue(savedRating, rating) ? look : { ...look, presentation: { ...look.presentation, rating: rating ?? { age: 0, reasons: [] } } };
  const dirty = Object.keys(patch).length > 0;
  const themed = sameValue(patch, { presentation: { theme: draft.theme } }) ? themePresets.find((preset) => sameValue(preset.theme, draft.theme)) : undefined;
  usePreventRemove(dirty, ({ data }) => {
    void confirm({ title: "Salir sin guardar", body: "Se perderán los cambios que has hecho en el estudio.", action: "Salir sin guardar", danger: true }).then(
      (accepted) => accepted && navigation.dispatch(data.action),
    );
  });
  const save = async () => {
    const problem = spacePatchError(patch);
    if (problem) return toast.error(problem);
    setBusy(true);
    const result = await saveSpace(space.id, patch);
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    setSaved(draft);
    setSavedRating(rating);
    toast.success("Cambios guardados");
  };
  return (
    // Controls keep the readable base look and only borrow the colours being chosen.
    <Screen
      title={`Estudio de ${space.name}`}
      theme={{ accent: draft.theme.accent, accentAlt: draft.theme.accentAlt }}
      scroll={false}
      footer={
        dirty ? (
          <Animated.View entering={FadeInDown.duration(180)}>
            <Glass overlay radius={0} style={{ flexDirection: "row", justifyContent: "center", gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 10 }}>
              <Button variant="glass" disabled={busy} onPress={() => { edit(saved, `discard:${Date.now()}`); setRating(savedRating); }}>Descartar</Button>
              <Button style={{ flex: 1, maxWidth: 420 }} icon="check" loading={busy} onPress={() => void save()}>{themed ? `Aplicar «${themed.name}»` : "Aplicar cambios"}</Button>
            </Glass>
          </Animated.View>
        ) : undefined
      }
      header={
        <ScreenHeader
          title="Estudio"
          fallback={routes.space(space.id)}
          right={
            <>
              <IconButton icon="undo" label="Deshacer" disabled={!canUndo} onPress={undo} />
              <IconButton icon="redo" label="Rehacer" disabled={!canRedo} onPress={redo} />
            </>
          }
        />
      }
    >
      <Workbench space={space} draft={draft} edit={edit} rating={rating} onRate={setRating} />
    </Screen>
  );
}

interface Rate { rating: ContentRating | undefined; onRate: (rating: ContentRating | undefined) => void }
function Workbench({ space, draft, edit, ...rate }: { space: SocialSpace; draft: SpaceDraft; edit: EditDraft } & Rate) {
  const { top, bottom } = useScreen(), wide = useWide(), theme = useTheme();
  const [tab, setTab] = useState<Tab>("themes"), [large, setLarge] = useState(false);
  const look: LookPanelProps = { theme: draft.theme, onChange: (change, key) => edit({ theme: { ...draft.theme, ...change } }, key && `theme:${key}`) };
  const preview = (
    <Animated.View layout={theme.motion ? LinearTransition.duration(220) : undefined}>
      <SpacePreview name={draft.name} tagline={draft.tagline} cover={draft.cover} avatar={draft.avatar} theme={draft.theme} compact={!wide && !large} />
      {!wide && (
        <IconButton icon={large ? "minimize" : "maximize"} size="sm" variant="glass" label={large ? "Reducir la vista previa" : "Ampliar la vista previa"} style={{ position: "absolute", top: 8, right: 8 }} onPress={() => setLarge(!large)} />
      )}
    </Animated.View>
  );
  const picker = (
    <View style={{ paddingHorizontal: 16 }}>
      <PageTabs label="Partes del estudio" options={tabs} value={tab} onChange={setTab} />
    </View>
  );
  const panel = (
    <ScrollView key={tab} {...mark("nhurFade")} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 16, paddingBottom: bottom + 40 }}>
      <Animated.View entering={theme.motion ? FadeIn.duration(180) : undefined} style={{ gap: 16 }}>
        {lookTabs.includes(tab) && <ReadingNotice {...look} />}
        <Panel tab={tab} space={space} draft={draft} edit={edit} look={look} {...rate} />
      </Animated.View>
    </ScrollView>
  );
  if (wide)
    return (
      <View style={{ flex: 1, flexDirection: "row", gap: 12, paddingTop: top + 12, width: "100%", maxWidth: 1180, alignSelf: "center" }}>
        <View style={{ width: 400, paddingLeft: 16 }}>{preview}</View>
        <View style={{ flex: 1, minWidth: 0 }}>{picker}{panel}</View>
      </View>
    );
  return (
    <View style={{ flex: 1, paddingTop: top + 4, gap: 12 }}>
      <View style={{ paddingHorizontal: 16 }}>{preview}</View>
      {picker}
      {panel}
    </View>
  );
}

function Panel({ tab, space, draft, edit, look, rating, onRate }: { tab: Tab; space: SocialSpace; draft: SpaceDraft; edit: EditDraft; look: LookPanelProps } & Rate) {
  const governed = useAreaReady("governance");
  switch (tab) {
    case "themes": return <ThemesPanel {...look} />;
    case "color": return <ColorPanel {...look} />;
    case "backdrop": return <BackdropPanel {...look} spaceId={space.id} />;
    case "glass": return <GlassPanel {...look} />;
    case "font": return <FontPanel {...look} sample={draft.name.trim() || "Tu Entorno"} />;
    case "shapes": return <ShapesPanel {...look} />;
    case "home": return <HomePanel space={space} home={draft.home} onChange={(home, key) => edit({ home }, key)} />;
    case "levels": return <LevelsPanel levels={draft.levels} onChange={(levels, key) => edit({ levels }, key)} />;
    case "cover":
      return (
        <>
          <PictureField spaceId={space.id} label="Portada" value={draft.cover} none="Solo color" aspect={[16, 9]} onChange={(cover) => edit({ cover })} />
          <PictureField spaceId={space.id} label="Icono" value={draft.avatar} none="Automático" aspect={[1, 1]} onChange={(avatar) => edit({ avatar })} />
          <Field label="Nombre" value={draft.name} counter maxLength={spaceLimits.name} error={draft.name.trim() ? undefined : "El Entorno necesita un nombre."} onChangeText={(name) => edit({ name })} />
          <Field label="Lema" value={draft.tagline} counter maxLength={spaceLimits.tagline} placeholder="Una frase con carácter" onChangeText={(tagline) => edit({ tagline })} />
        </>
      );
    case "about":
      return (
        <>
          <Field label="Descripción" value={draft.description} multiline counter maxLength={spaceLimits.description} error={draft.description.trim() ? undefined : "Cuenta en una frase de qué va."} onChangeText={(description) => edit({ description })} />
          <CategoryField value={draft.category} onChange={(category) => edit({ category })} />
          <LanguageField value={draft.language} onChange={(language) => edit({ language })} />
          <TagsField value={draft.tags} onChange={(tags) => edit({ tags }, `tags:${tags.length}`)} />
          <VisibilityField value={draft.visibility} onChange={(visibility) => edit({ visibility })} />
          <RatingField title="Para quién es el Entorno" value={rating} onChange={onRate} />
          {governed ? <CharterEditor space={space} /> : <RulesField value={draft.rules} onChange={(rules) => edit({ rules }, `rules:${rules.length}`)} />}
        </>
      );
  }
}
export function VisibilityField({ value, onChange }: { value: SocialSpace["visibility"]; onChange: (visibility: SocialSpace["visibility"]) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <T variant="label" tone="muted">Quién puede entrar</T>
      <Segmented label="Quién puede entrar" options={[{ value: "public", label: "Cualquiera", icon: "global" }, { value: "private", label: "Con invitación", icon: "lock" }]} value={value} onChange={onChange} />
      <Notice icon={value === "public" ? "compass" : "lock"}>{value === "public" ? "Aparece en Descubrir y se puede entrar sin permiso." : "Solo lo ve quien ya está dentro. Se entra con un código."}</Notice>
    </View>
  );
}
