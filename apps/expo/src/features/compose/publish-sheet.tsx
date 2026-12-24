import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { canPromoteEntry, channelRating, managesSpace, popularTags, spaceRating, type EntryAudience, type EntryDraft, type SocialChannel, type SocialSpace } from "@nhur/domain";
import { useChannel, useMySpaces, useOwnerId, useSpace, useSpaceChannels } from "@/data/social/selectors";
import { RatingField, useAge, useRating } from "@/features/safety";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, Chip, Field, Icon, MemberAvatar, Notice, Press, ScrollRow, Segmented, Sheet, SpaceIcon, Switch, T, useTheme, type IconName } from "@/ui";
import { useCompose, useComposer } from "./composer";
import { placeProblem, reachOf, type Publishing } from "./publish";

const defaultCatalog = ["General", "Arte", "Rol", "Preguntas y respuestas", "Guías", "Recursos"];
const reachNames: Record<EntryAudience, { label: string; icon: IconName }> = {
  global: { label: "Todo el mundo", icon: "global" }, space: { label: "Miembros", icon: "users" }, channel: { label: "Solo el Canal", icon: "hash" },
};

function explain(reach: EntryAudience, space: SocialSpace | undefined, channel: SocialChannel | undefined) {
  if (!space) return "Aparecerá en Global y podrá leerla cualquiera.";
  if (reach === "channel" && channel) return `Aparecerá en #${channel.name} y solo la leerá quien pueda entrar en ese Canal.`;
  const place = channel ? `en ${space.name}, dentro de #${channel.name}` : `en la portada de ${space.name}`;
  return reach === "global" ? `Aparecerá ${place} y también en Global, para cualquiera.` : `Aparecerá ${place}. La leerán sus miembros.`;
}

export function PublishSheet({ open, onClose, publishing }: { open: boolean; onClose: () => void; publishing: Publishing }) {
  const composer = useComposer(), { demo } = useSocialStatus(), ownerId = useOwnerId();
  const { publish, busy, stage, failure, clearFailure } = publishing;
  const draft = useCompose((s) => s.draft);
  const space = useSpace(draft.spaceId), channel = useChannel(draft.channelId);
  const problem = useSocialSelector((s) => placeProblem(s, draft));
  const reviewed = useSocialSelector((s) => !!space?.presentation?.requireReview && !managesSpace(s, space));
  const mine = useSocialSelector((s) => !draft.editingEntryId || s.entries.find((entry) => entry.id === draft.editingEntryId)?.authorId === ownerId);
  const reach = reachOf(draft, channel), { minor } = useAge();
  const floor = useRating((s) => (channel ? channelRating(s, channel) : spaceRating(s, draft.spaceId)));
  const change = (values: Partial<EntryDraft>) => {
    clearFailure();
    composer.meta(values);
  };
  return (
    <Sheet
      open={open}
      onClose={() => !busy && onClose()}
      size="tall"
      title={draft.editingEntryId ? "Guardar cambios" : "Publicar"}
      footer={
        <View style={{ gap: 10 }}>
          {!!failure && <Notice tone="danger">{failure}</Notice>}
          <Button full size="lg" icon={draft.editingEntryId ? "check" : "send"} loading={busy} disabled={!!problem && mine} onPress={() => void publish().then((done) => {
            // What is missing is marked on the page, under this sheet.
            if (done || Object.keys(composer.getState().problems).length) onClose();
          })}>
            {draft.editingEntryId ? "Guardar cambios" : "Publicar"}
          </Button>
          {!!stage && <T variant="caption" tone="muted" align="center" accessibilityLiveRegion="polite">{stage}</T>}
        </View>
      }
    >
      {mine && (
        <Group title="Dónde">
          <PlacePicker draft={draft} onChange={change} />
          {problem ? <Notice tone="warning">{problem}</Notice> : (
            <T variant="callout" tone="muted">
              {explain(reach, space, channel)}
              {reviewed ? " Antes la revisará el equipo del Entorno." : ""}
            </T>
          )}
        </Group>
      )}
      {mine && space && <ReachPicker space={space} channel={channel} reach={reach} onChange={(audience) => change({ audience })} />}
      {mine && <RatingField value={draft.rating} floor={floor} onChange={(rating) => change({ rating })} />}
      <CategoryPicker space={space} value={draft.category} onChange={(category) => change({ category })} />
      <TagPicker tags={draft.tags ?? []} onChange={(tags) => change({ tags })} />
      {mine && <PeoplePicker draft={draft} onChange={(collaborators) => change({ collaborators })} />}
      {demo && mine && (
        <>
          {!minor && <Group title="Precio" detail="Quien quiera leerla la desbloqueará con LX.">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {[0, 5, 10, 25, 50, 100].map((price) => <Chip key={price} icon={price ? "coins" : undefined} selected={(draft.unlockPrice ?? 0) === price} onPress={() => change({ unlockPrice: price })}>{price ? `${price} LX` : "Gratis"}</Chip>)}
            </View>
          </Group>}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 48 }}>
            <View style={{ flex: 1, gap: 1 }}>
              <T variant="label">Publicar como plantilla</T>
              <T variant="caption" tone="muted">Quien la lea podrá empezar una Entrada con este diseño.</T>
            </View>
            <Switch label="Publicar como plantilla" value={draft.kind === "template"} onChange={(on) => change({ kind: on ? "template" : "entry" })} />
          </View>
        </>
      )}
    </Sheet>
  );
}
function Group({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10, paddingTop: 4 }}>
      <View style={{ gap: 1 }}>
        <T variant="subheading">{title}</T>
        {!!detail && <T variant="caption" tone="muted">{detail}</T>}
      </View>
      {children}
    </View>
  );
}

function PlacePicker({ draft, onChange }: { draft: EntryDraft; onChange: (values: Partial<EntryDraft>) => void }) {
  const theme = useTheme(), mine = useMySpaces(), current = useSpace(draft.spaceId);
  const channels = useSpaceChannels(draft.spaceId);
  // The place it was opened from stays visible even when the account has not joined it.
  const spaces = current && !mine.some((space) => space.id === current.id) ? [current, ...mine] : mine;
  const go = (spaceId: string | null) => spaceId !== draft.spaceId && onChange({ spaceId, channelId: null, audience: undefined, category: undefined });
  const tile = (selected: boolean) => ({ width: 84, minHeight: 100, alignItems: "center", gap: 7, paddingVertical: 10, paddingHorizontal: 4, borderRadius: theme.radius.md, borderWidth: 1, borderColor: selected ? theme.accent : "transparent", backgroundColor: selected ? theme.wash : "transparent" }) as const;
  return (
    <View style={{ gap: 10 }}>
      <ScrollRow label="Entorno" bleed={20} gap={4}>
        <Press role="radio" label="Global" selected={!draft.spaceId} haptic="select" onPress={() => go(null)} style={tile(!draft.spaceId)}>
          <View style={{ width: 50, height: 50, borderRadius: 17, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: theme.washStrong }}><Icon name="global" size={25} color={theme.accentInk} /></View>
          <T variant="caption" weight="medium" align="center">Global</T>
        </Press>
        {spaces.map((space) => (
          <Press key={space.id} role="radio" label={space.name} selected={draft.spaceId === space.id} haptic="select" onPress={() => go(space.id)} style={tile(draft.spaceId === space.id)}>
            <SpaceIcon space={space} size={50} />
            <T variant="caption" weight="medium" align="center" numberOfLines={2}>{space.name}</T>
          </Press>
        ))}
      </ScrollRow>
      {channels.length > 0 && (
        <ScrollRow label="Canal" bleed={20}>
          <Chip icon="home" selected={!draft.channelId} onPress={() => onChange({ channelId: null, audience: undefined })}>Portada</Chip>
          {channels.map((channel) => <Chip key={channel.id} icon={channel.access === "invite" ? "lock" : "hash"} selected={draft.channelId === channel.id} onPress={() => onChange({ channelId: channel.id, audience: undefined })}>{channel.name}</Chip>)}
        </ScrollRow>
      )}
    </View>
  );
}
function ReachPicker({ space, channel, reach, onChange }: { space: SocialSpace; channel?: SocialChannel; reach: EntryAudience; onChange: (reach: EntryAudience) => void }) {
  const promote = useSocialSelector((s) => canPromoteEntry(s, space));
  const invited = channel?.access === "invite";
  const options = [...(channel ? ["channel" as const] : []), ...(invited ? [] : ["space" as const]), ...(promote && !invited ? ["global" as const] : [])];
  if (options.length < 2) return null;
  return (
    <Group title="Quién la ve">
      <Segmented label="Quién la ve" options={options.map((value) => ({ value, ...reachNames[value] }))} value={reach} onChange={onChange} />
    </Group>
  );
}
function CategoryPicker({ space, value, onChange }: { space?: SocialSpace; value?: string; onChange: (value: string | undefined) => void }) {
  const catalog = space?.presentation?.catalog?.length ? space.presentation.catalog : defaultCatalog;
  const options = value && !catalog.includes(value) ? [value, ...catalog] : catalog;
  return (
    <Group title="Categoría">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((name) => <Chip key={name} selected={value === name} onPress={() => onChange(value === name ? undefined : name)}>{name}</Chip>)}
      </View>
    </Group>
  );
}

const TAG_LIMIT = 12;
const cleanTag = (text: string) => text.replace(/^#+/, "").replace(/[^\p{L}\p{N}_-]/gu, "").slice(0, 40);
function TagPicker({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState("");
  const popular = useSocialSelector((s) => popularTags(s, 40).map((item) => item.tag));
  const same = (a: string, b: string) => a.toLocaleLowerCase("es") === b.toLocaleLowerCase("es");
  const add = (words: string[]) => {
    const next = [...tags];
    for (const word of words.map(cleanTag)) if (word && !next.some((tag) => same(tag, word))) next.push(word);
    onChange(next.slice(0, TAG_LIMIT));
  };
  const wanted = cleanTag(text).toLocaleLowerCase("es");
  const suggested = popular.filter((tag) => !tags.some((item) => same(item, tag)) && tag.toLocaleLowerCase("es").startsWith(wanted)).slice(0, 8);
  const full = tags.length >= TAG_LIMIT;
  return (
    <Group title="Etiquetas" detail="Ayudan a que la encuentre quien busca eso mismo.">
      {tags.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {tags.map((tag) => <Chip key={tag} selected onRemove={() => onChange(tags.filter((item) => item !== tag))}>{`#${tag}`}</Chip>)}
        </View>
      )}
      <Field
        accessibilityLabel="Nueva etiqueta"
        icon="hash"
        placeholder={full ? `Hasta ${TAG_LIMIT} etiquetas` : "Escribe una y pulsa Intro"}
        editable={!full}
        value={text}
        autoCapitalize="none"
        submitBehavior="submit"
        onChangeText={(value) => {
          const parts = value.split(/[\s,]+/);
          if (parts.length > 1) add(parts.slice(0, -1));
          setText(parts[parts.length - 1]);
        }}
        onSubmitEditing={() => {
          add([text]);
          setText("");
        }}
        onBlur={() => {
          if (!text.trim()) return;
          add([text]);
          setText("");
        }}
      />
      {!full && suggested.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {suggested.map((tag) => <Chip key={tag} icon="plus" onPress={() => { add([tag]); setText(""); }}>{tag}</Chip>)}
        </View>
      )}
    </Group>
  );
}

function PeoplePicker({ draft, onChange }: { draft: EntryDraft; onChange: (people: EntryDraft["collaborators"]) => void }) {
  const [all, setAll] = useState(false);
  const chosen = draft.collaborators ?? [];
  const known = useSocialSelector((s) =>
    [...new Set(s.entries.filter((entry) => (!draft.spaceId || entry.spaceId === draft.spaceId) && entry.authorId !== s.ownerId && !s.blocked.includes(entry.authorId)).map((entry) => JSON.stringify([entry.authorId, entry.authorName])))]);
  const people = [...new Map([...chosen.map((person) => [person.userId, person.name] as const), ...known.map((item) => JSON.parse(item) as [string, string])]).entries()];
  if (!people.length) return null;
  const set = (userId: string, name: string, role: "editor" | "reviewer") => {
    const now = chosen.find((person) => person.userId === userId)?.role;
    onChange([...chosen.filter((person) => person.userId !== userId), ...(now === role ? [] : [{ userId, name, role }])].slice(0, 12));
  };
  const shown = all ? people : people.slice(0, Math.max(4, chosen.length));
  return (
    <Group title="Colaboración" detail="Quien edita puede cambiar el contenido. Quien revisa puede consultarlo.">
      {shown.map(([userId, name]) => {
        const role = chosen.find((person) => person.userId === userId)?.role;
        return (
          <View key={userId} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 }}>
            <MemberAvatar userId={userId} name={name} spaceId={draft.spaceId} size={36} />
            <T variant="label" numberOfLines={1} style={{ flex: 1 }}>{name}</T>
            <Chip selected={role === "editor"} onPress={() => set(userId, name, "editor")}>Edita</Chip>
            <Chip selected={role === "reviewer"} onPress={() => set(userId, name, "reviewer")}>Revisa</Chip>
          </View>
        );
      })}
      {people.length > shown.length && <Button size="sm" variant="ghost" onPress={() => setAll(true)}>{`Ver ${people.length - shown.length} más`}</Button>}
    </Group>
  );
}
