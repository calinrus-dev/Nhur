import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { backdropKinds, identityLimits as max, type BackdropKind, type PictureRef, type ThemeSpec } from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { useIsMember, useOwnerId, useSpace } from "@/data/social/selectors";
import {
  Button, Card, Chip, ColorPicker, confirm, Empty, Field, FooterBar, IconButton, PageTabs, routes, Screen, ScreenHeader, Section, Skeleton, T, toast, useTheme, useWide,
} from "@/ui";
import { LookPicker } from "./look-picker";
import { PicturePickers } from "./picture-pickers";
import { moods } from "./quick-edit";

const backdrops: Record<BackdropKind, string> = {
  aurora: "Aurora", nebula: "Nebulosa", stars: "Estrellas", rain: "Lluvia", embers: "Ascuas",
  petals: "Pétalos", snow: "Nieve", grid: "Rejilla", waves: "Olas", plain: "Liso",
};
const parts = [
  { value: "about", label: "Sobre ti", icon: "user" },
  { value: "status", label: "Estado y enlaces", icon: "smile" },
  { value: "look", label: "Aspecto", icon: "palette" },
] as const;

export function ProfileEditScreen() {
  const params = useLocalSearchParams<{ space?: string }>();
  const space = useSpace(params.space);
  const isMember = useIsMember(params.space);
  // The form copies the profile once, so it waits for the stored one.
  const { ready } = useSocialStatus();
  if (!ready)
    return (
      <Screen title="Editar perfil" header={<ScreenHeader title="Editar perfil" />}>
        <Skeleton height={150} radius={20} /><Skeleton height={260} radius={20} />
      </Screen>
    );
  if (params.space && !(space && isMember))
    return (
      <Screen title="Editar perfil" header={<ScreenHeader title="Editar perfil" />}>
        <Empty icon="spaces" title="No estás en este Entorno" body="Únete para tener un perfil propio dentro." action={{ children: "Editar el perfil global", href: routes.editProfile() }} />
      </Screen>
    );
  return <ProfileForm key={space?.id ?? "global"} spaceId={space?.id ?? null} />;
}

interface Draft {
  name: string;
  bio: string;
  photo: PictureRef | null;
  cover: PictureRef | null;
  interests: string;
  pronouns: string;
  emoji: string;
  status: string;
  links: { label: string; url: string }[];
  theme: ThemeSpec | undefined;
}

function ProfileForm({ spaceId }: { spaceId: string | null }) {
  const router = useRouter();
  const wide = useWide();
  const ownerId = useOwnerId();
  const space = useSpace(spaceId);
  const profile = useSocialSelector((s) => s.profile);
  const local = useSocialSelector((s) => (spaceId ? s.spaceProfiles?.find((row) => row.userId === ownerId && row.spaceId === spaceId) : undefined));
  const { mutate } = useSocialActions();
  const [initial] = useState<Draft>(() => {
    const card = profile.card;
    return {
      name: spaceId ? local?.name || profile.identities[spaceId] || "" : profile.name,
      bio: spaceId ? (local?.bio ?? "") : profile.bio,
      photo: (spaceId ? local?.avatar : card?.photo) ?? null,
      cover: (spaceId ? local?.cover : card?.cover) ?? null,
      interests: profile.interests,
      pronouns: card?.pronouns ?? "",
      emoji: card?.status?.emoji ?? "",
      status: card?.status?.text ?? "",
      links: card?.links ?? [],
      theme: spaceId ? local?.theme : card?.theme,
    };
  });
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [part, setPart] = useState<(typeof parts)[number]["value"]>("about");
  const patch = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const patchLink = (index: number, change: Partial<Draft["links"][number]>) =>
    patch({ links: draft.links.map((link, position) => (position === index ? { ...link, ...change } : link)) });

  const leave = () => (router.canGoBack() ? router.back() : router.replace(routes.profile(spaceId)));
  const back = async () => {
    if (JSON.stringify(draft) !== JSON.stringify(initial)) {
      const accepted = await confirm({ title: "¿Salir sin guardar?", body: "Perderás los cambios del perfil.", action: "Salir sin guardar", danger: true });
      if (!accepted) return;
    }
    leave();
  };
  const write = async () => {
    if (spaceId)
      return mutate({
        type: "space_profile_save",
        spaceId,
        patch: { name: draft.name.trim(), bio: draft.bio.trim(), avatar: draft.photo, cover: draft.cover, theme: draft.theme ?? {} },
      });
    const links = draft.links
      .filter((link) => link.url.trim())
      .map((link) => {
        const url = /^https?:\/\//i.test(link.url.trim()) ? link.url.trim() : `https://${link.url.trim()}`;
        return { url, label: link.label.trim() || url.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0].slice(0, max.linkLabel) };
      });
    const saved = await mutate({ type: "profile", profile: { ...profile, name: draft.name.trim(), bio: draft.bio.trim(), interests: draft.interests.trim() } });
    if (!saved.ok) return saved;
    return mutate({
      type: "profile_card",
      card: {
        ...profile.card,
        photo: draft.photo,
        cover: draft.cover,
        theme: draft.theme,
        pronouns: draft.pronouns.trim(),
        status: draft.status.trim() || draft.emoji.trim() ? { emoji: draft.emoji.trim(), text: draft.status.trim() } : null,
        links,
      },
    });
  };
  const save = async () => {
    setSaving(true);
    const result = await write();
    setSaving(false);
    if (!result.ok) return toast.error(result.error.message);
    toast.success("Perfil guardado.");
    leave();
  };
  const shownName = draft.name.trim() || profile.name;

  return (
    <Screen
      title="Editar perfil"
      spaceId={spaceId}
      theme={draft.theme}
      maxWidth={wide ? 860 : 760}
      header={
        <ScreenHeader
          back={false}
          left={<IconButton icon="back" label="Volver" onPress={() => void back()} />}
          title="Editar perfil"
          subtitle={space ? space.name : "Global"}
        />
      }
      sticky={<PageTabs label="Partes de tu perfil" options={spaceId ? parts.filter((item) => item.value !== "status") : parts} value={part} onChange={setPart} />}
      footer={
        <FooterBar>
          <Button full size="lg" icon="check" loading={saving} disabled={!spaceId && !draft.name.trim()} onPress={() => void save()}>Guardar perfil</Button>
        </FooterBar>
      }
    >
      {part === "about" && (
        <>
          <PicturePickers ownerId={ownerId} place={spaceId ? { spaceId } : undefined} name={shownName} avatar={draft.photo} cover={draft.cover} onAvatar={(photo) => patch({ photo })} onCover={(cover) => patch({ cover })} />
          <Card>
            <Field label="Nombre" value={draft.name} onChangeText={(name) => patch({ name })} maxLength={max.name} placeholder={spaceId ? `${profile.name} (tu nombre global)` : "Tu nombre"} />
            {!spaceId && <Field label="Pronombres" value={draft.pronouns} onChangeText={(pronouns) => patch({ pronouns })} maxLength={max.pronouns} placeholder="Por ejemplo: ella" />}
            <Field label="Biografía" value={draft.bio} onChangeText={(bio) => patch({ bio })} multiline counter maxLength={spaceId ? max.bio : 240} placeholder={spaceId ? "Quién eres en este Entorno" : "Cuenta algo de ti"} />
            {!spaceId && <Field label="Intereses" value={draft.interests} onChangeText={(interests) => patch({ interests })} maxLength={160} hint="Sepáralos con comas." />}
          </Card>
        </>
      )}
      {part === "status" && (
        <>
          <Section title="Estado">
            <Card>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {moods.map((mood) => <Chip key={mood} selected={draft.emoji === mood} onPress={() => patch({ emoji: draft.emoji === mood ? "" : mood })}>{mood}</Chip>)}
              </View>
              <Field accessibilityLabel="Texto del estado" value={draft.status} onChangeText={(status) => patch({ status })} maxLength={max.status} placeholder="¿En qué andas?" />
            </Card>
          </Section>
          <Section title="Enlaces">
            <Card>
              {draft.links.map((link, index) => (
                <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View style={{ flex: 1, gap: 8 }}>
                    <Field accessibilityLabel={`Nombre del enlace ${index + 1}`} placeholder="Nombre" value={link.label} onChangeText={(label) => patchLink(index, { label })} maxLength={max.linkLabel} />
                    <Field accessibilityLabel={`Dirección del enlace ${index + 1}`} placeholder="https://" value={link.url} onChangeText={(url) => patchLink(index, { url })} maxLength={max.url} autoCapitalize="none" keyboardType="url" />
                  </View>
                  <IconButton size="sm" icon="close" label="Quitar enlace" onPress={() => patch({ links: draft.links.filter((_, position) => position !== index) })} />
                </View>
              ))}
              {draft.links.length < max.links && <Button size="sm" variant="ghost" icon="plus" onPress={() => patch({ links: [...draft.links, { label: "", url: "" }] })}>Añadir enlace</Button>}
            </Card>
          </Section>
        </>
      )}
      {part === "look" && (
        <>
          <Section title="Lo que llevas puesto" subtitle="Se ve en todos los Entornos y se guarda al elegirlo.">
            <LookPicker />
          </Section>
          <Appearance theme={draft.theme} onChange={(theme) => patch({ theme })} />
        </>
      )}
    </Screen>
  );
}

function Appearance({ theme, onChange }: { theme: ThemeSpec | undefined; onChange: (theme: ThemeSpec | undefined) => void }) {
  const current = useTheme();
  return (
    <Section
      title="Color y fondo"
      subtitle="La pantalla cambia mientras eliges."
      action={theme && Object.keys(theme).length ? <Button size="sm" variant="ghost" icon="undo" onPress={() => onChange(undefined)}>Restablecer</Button> : undefined}
    >
      <Card>
        <ColorPicker label="Color del perfil" value={theme?.accent ?? current.accent} onChange={(accent) => onChange({ ...theme, accent, accentAlt: undefined })} />
        <T variant="label" tone="muted">Fondo</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {backdropKinds.map((kind) => (
            <Chip key={kind} selected={current.backdrop.kind === kind} onPress={() => onChange({ ...theme, backdrop: kind })}>{backdrops[kind]}</Chip>
          ))}
        </View>
      </Card>
    </Section>
  );
}
