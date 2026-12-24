import { useState } from "react";
import { View } from "react-native";
import { canReadEntry, identityLimits as max, isWebAddress, pinKey, profilePins, type PictureRef, type ProfilePin, type SocialState } from "@nhur/domain";
import { pickPicture, pictureProblem } from "@/data/media/pick-picture";
import { useOwnerId } from "@/data/social/selectors";
import { useContentQuery } from "@/features/content/derived";
import { entryCover } from "@/features/content/entry-card";
import { useSocialSelector } from "@/features/social/social-context";
import { moved, SortableList } from "@/features/spaces/sortable";
import { plain } from "@/features/spaces/space-bits";
import { Button, Field, Icon, IconButton, Picture, Row, SearchField, Sheet, spaceCover, T, toast, useTheme, type IconName } from "@/ui";
import { canSeePin, pinKinds } from "./pins";
import { visibleMask } from "./mask-parts";
import { useIdentity } from "./use-identity";

interface Described { title: string; detail?: string; picture?: PictureRef | null }
/** Words and picture of a pin for a list. Undefined when what it points to is gone. */
function describe(state: SocialState, pin: ProfilePin): Described | undefined {
  switch (pin.kind) {
    case "entry": {
      const entry = state.entries.find((item) => item.id === pin.id);
      return entry && { title: entry.title, detail: entry.authorId === state.ownerId ? "Tuya" : entry.authorName, picture: entryCover(entry) };
    }
    case "mask": {
      const mask = state.masks?.find((item) => item.id === pin.id);
      return mask && { title: mask.name, detail: mask.tagline, picture: mask.avatar ?? mask.cover };
    }
    case "wiki": {
      const page = state.wikiPages?.find((item) => item.id === pin.id);
      return page && { title: page.title, detail: page.summary, picture: page.cover };
    }
    case "space": {
      const space = state.spaces.find((item) => item.id === pin.id);
      return space && { title: space.name, detail: space.presentation?.tagline, picture: spaceCover(space) };
    }
    case "image": return { title: pin.caption || "Imagen", picture: pin.picture };
    case "quote": return { title: pin.text, detail: pin.author };
    case "link": return { title: pin.label, detail: pin.url };
  }
}
type Listed = "entry" | "mask" | "wiki" | "space";
/** Everything of one kind that can be pinned, own things first. */
function candidates(state: SocialState, kind: Listed): ProfilePin[] {
  const own = (author: string) => Number(author === state.ownerId);
  switch (kind) {
    case "entry":
      return state.entries.filter((entry) => canReadEntry(state, entry) && (entry.authorId === state.ownerId || state.bookmarks.includes(entry.id)))
        .sort((a, b) => own(b.authorId) - own(a.authorId) || b.createdAt.localeCompare(a.createdAt)).map(({ id }) => ({ kind, id }));
    case "mask": return (state.masks ?? []).filter((mask) => mask.ownerId === state.ownerId && visibleMask(state, mask)).map(({ id }) => ({ kind, id }));
    case "wiki":
      return (state.wikiPages ?? []).filter((page) => page.status === "approved" && canSeePin(state, { kind, id: page.id }))
        .sort((a, b) => own(b.authorId) - own(a.authorId) || a.title.localeCompare(b.title, "es")).map(({ id }) => ({ kind, id }));
    case "space": return state.spaces.filter((space) => state.memberships.includes(space.id)).map(({ id }) => ({ kind, id }));
  }
}
const inputs = (s: SocialState) => [s.profile, s.spaceProfiles, s.entries, s.masks, s.wikiPages, s.spaces, s.memberships, s.channels, s.blocked, s.bookmarks];

function Thumb({ picture, icon }: { picture?: PictureRef | null; icon: IconName }) {
  const theme = useTheme();
  return picture
    ? <Picture source={picture} style={{ width: 42, height: 42, borderRadius: theme.radius.sm }} />
    : <View style={{ width: 42, height: 42, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}><Icon name={icon} size={19} color={theme.accentInk} /></View>;
}

/** Adds, removes and arranges what is kept at the top of the own profile. Every change is saved at once. */
export function PinEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useTheme(), ownerId = useOwnerId(), { savePins } = useIdentity();
  const [adding, setAdding] = useState<ProfilePin["kind"] | null>(null);
  const items = useContentQuery("pin-editor", inputs, (s) => profilePins(s, s.ownerId).map((pin) => ({ id: pinKey(pin), pin, info: describe(s, pin) })));
  const pins = items.map((item) => item.pin), full = pins.length >= max.pins;
  const close = () => {
    onClose();
    setAdding(null);
  };
  const add = async (pin: ProfilePin) => {
    if (await savePins([...pins, pin])) setAdding(null);
  };
  const pickImage = async () => {
    try {
      const picture = await pickPicture(ownerId);
      if (picture) await add({ kind: "image", picture });
    } catch (reason) {
      toast.error(pictureProblem(reason));
    }
  };
  if (adding)
    return (
      <Sheet open={open} onClose={close} title={`Fijar: ${pinKinds[adding].label.toLowerCase()}`} size={adding === "quote" || adding === "link" ? "auto" : "tall"}>
        <Button size="sm" variant="ghost" icon="back" onPress={() => setAdding(null)}>Volver</Button>
        {adding === "quote" || adding === "link"
          ? <WrittenPin key={adding} kind={adding} onAdd={add} />
          : adding !== "image" && <Candidates key={adding} kind={adding} pinned={items.map((item) => item.id)} onAdd={add} />}
      </Sheet>
    );
  return (
    <Sheet open={open} onClose={close} title="Tu mosaico" subtitle={`${pins.length} de ${max.pins}. Arrastra para ordenar.`}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(Object.keys(pinKinds) as ProfilePin["kind"][]).map((kind) => (
          <Button key={kind} size="sm" variant="glass" icon={pinKinds[kind].icon} disabled={full} onPress={() => (kind === "image" ? void pickImage() : setAdding(kind))}>{pinKinds[kind].label}</Button>
        ))}
      </View>
      {items.length > 0 ? (
        <SortableList items={items} rowHeight={60} onMove={(from, to) => void savePins(moved(pins, from, to))} nameOf={(item) => item.info?.title ?? "algo que ya no está"}>
          {(item, handle) => (
            <View style={{ height: 60, flexDirection: "row", alignItems: "center", gap: 11 }}>
              {handle}
              <Thumb picture={item.info?.picture} icon={pinKinds[item.pin.kind].icon} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T variant="label" numberOfLines={1} tone={item.info ? "ink" : "faint"}>{item.info?.title ?? "Ya no está disponible"}</T>
                <T variant="caption" tone="muted" numberOfLines={1}>{pinKinds[item.pin.kind].label}</T>
              </View>
              <IconButton size="sm" icon="close" color={theme.inkMuted} label={`Quitar ${item.info?.title ?? "esto"}`} onPress={() => void savePins(pins.filter((pin) => pin !== item.pin))} />
            </View>
          )}
        </SortableList>
      ) : (
        <T variant="callout" tone="muted">Empieza por lo que mejor te presente: un personaje, tu mejor Entrada o una frase.</T>
      )}
    </Sheet>
  );
}

function Candidates({ kind, pinned, onAdd }: { kind: Listed; pinned: string[]; onAdd: (pin: ProfilePin) => Promise<void> }) {
  const theme = useTheme();
  const [query, setQuery] = useState("");
  const all = useContentQuery(`pin-candidates:${kind}`, inputs, (s) => candidates(s, kind).map((pin) => ({ id: pinKey(pin), pin, info: describe(s, pin)! })));
  const saved = useSocialSelector((s) => s.bookmarks.length > 0);
  const wanted = plain(query), shown = all.filter((item) => plain(item.info.title).includes(wanted)).slice(0, 40);
  return (
    <>
      {all.length > 6 && <SearchField value={query} onChangeText={setQuery} placeholder="Buscar" />}
      <View style={{ marginHorizontal: -8 }}>
        {shown.map((item) => {
          const on = pinned.includes(item.id);
          return <Row key={item.id} title={item.info.title} subtitle={item.info.detail} disabled={on} left={<Thumb picture={item.info.picture} icon={pinKinds[kind].icon} />} right={<Icon name={on ? "check" : "plus"} size={19} color={theme.accentInk} />} onPress={() => void onAdd(item.pin)} />;
        })}
      </View>
      {!shown.length && (
        <T variant="callout" tone="muted">
          {query ? "Nada con ese nombre." : kind === "entry" ? "Publica una Entrada o guarda alguna que te guste." : kind === "mask" ? "Crea una Máscara en la pestaña Máscaras y vuelve." : kind === "wiki" ? "Tus Entornos aún no tienen páginas publicadas." : "Únete a un Entorno para enseñarlo aquí."}
        </T>
      )}
      {kind === "entry" && !query && shown.length > 0 && !saved && <T variant="caption" tone="faint">También puedes fijar las Entradas de otras personas que guardes.</T>}
    </>
  );
}

function WrittenPin({ kind, onAdd }: { kind: "quote" | "link"; onAdd: (pin: ProfilePin) => Promise<void> }) {
  const [main, setMain] = useState(""), [extra, setExtra] = useState("");
  const quote = kind === "quote";
  const url = /^https?:\/\//i.test(main.trim()) ? main.trim() : `https://${main.trim()}`;
  const ready = quote ? !!main.trim() : isWebAddress(url);
  const submit = () =>
    onAdd(quote
      ? { kind: "quote", text: main.trim(), ...(extra.trim() && { author: extra.trim() }) }
      : { kind: "link", url, label: extra.trim() || url.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0].slice(0, max.linkLabel) });
  return (
    <>
      <Field autoFocus label={quote ? "Texto" : "Dirección"} value={main} onChangeText={setMain} multiline={quote} counter={quote} maxLength={quote ? max.pinQuote : max.url} autoCapitalize={quote ? "sentences" : "none"} keyboardType={quote ? "default" : "url"} placeholder={quote ? "Una frase tuya o de alguien a quien admiras" : "https://"} />
      <Field label={quote ? "De quién es (opcional)" : "Nombre (opcional)"} value={extra} onChangeText={setExtra} maxLength={max.linkLabel} />
      <Button full icon="pin" disabled={!ready} onPress={() => void submit()}>Fijar</Button>
    </>
  );
}
