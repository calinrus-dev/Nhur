import { useState } from "react";
import { View } from "react-native";
import { evaluateFilters, filterActions, filterOutcome, filtersOf, wordPacks, type SocialSpace, type SpaceFilter } from "@nhur/domain";
import { useContentQuery } from "@/features/content/derived";
import { Button, Card, Chip, Field, Icon, IconButton, Row, Section, Switch, T, useTheme } from "@/ui";
import { filterActionInfo, filterInfo } from "./labels";
import { useAct, Wrap } from "./parts";

const amounts: Partial<Record<SpaceFilter["kind"], { options: number[]; name: (value: number) => string }>> = {
  mentions: { options: [3, 6, 10, 20], name: (value) => `${value} personas` },
  repetition: { options: [2, 3, 4, 6], name: (value) => `${value} veces` },
  newcomer_images: { options: [1, 24, 72, 168], name: (value) => (value < 24 ? "La primera hora" : value === 24 ? "El primer día" : `Los primeros ${value / 24} días`) },
};
const recommended: SpaceFilter["kind"][] = ["mentions", "repetition", "newcomer_images"];

/** Automatic filters of a Space. Each change is saved at once. */
export function FiltersPanel({ space }: { space: SocialSpace }) {
  const act = useAct(), filters = useContentQuery(`filters:${space.id}`, (s) => [s.spaceFilters], (s) => filtersOf(s, space.id));
  const save = (next: SpaceFilter[]) => void act({ type: "filters_save", spaceId: space.id, filters: next });
  const none = filters.every((filter) => !filter.on);
  return (
    <>
      <T variant="callout" tone="muted">Miran cada mensaje antes de que salga. Retienen o avisan, pero nunca echan a nadie: eso lo decide siempre una persona. Al equipo no le afectan.</T>
      {none && <Button icon="wand" onPress={() => save(filters.map((filter) => (recommended.includes(filter.kind) ? { ...filter, on: true } : filter)))}>Poner los recomendados</Button>}
      {filters.map((filter) => <FilterCard key={filter.kind} filter={filter} onChange={(change) => save(filters.map((item) => (item.kind === filter.kind ? { ...item, ...change } : item)))} />)}
      <Tester filters={filters} />
    </>
  );
}
function FilterCard({ filter, onChange }: { filter: SpaceFilter; onChange: (change: Partial<SpaceFilter>) => void }) {
  const info = filterInfo[filter.kind], amount = amounts[filter.kind];
  return (
    <Card>
      <View style={{ marginHorizontal: -12, marginVertical: -8 }}>
        <Row icon={info.icon} title={info.name} subtitle={info.explanation} right={<Switch label={info.name} value={filter.on} onChange={(on) => onChange({ on })} />} />
      </View>
      {filter.on && (
        <>
          <Wrap>{filterActions.map((action) => <Chip key={action} selected={filter.action === action} onPress={() => onChange({ action })}>{filterActionInfo[action].name}</Chip>)}</Wrap>
          <T variant="caption" tone="muted">{filterActionInfo[filter.action].does}</T>
          {amount && (
            <>
              <T variant="label" tone="muted">{filter.kind === "newcomer_images" ? "Durante" : "A partir de"}</T>
              <Wrap>{amount.options.map((value) => <Chip key={value} selected={filter.limit === value} onPress={() => onChange({ limit: value })}>{amount.name(value)}</Chip>)}</Wrap>
            </>
          )}
          {(filter.kind === "words" || filter.kind === "links") && <TermList filter={filter} onChange={(list) => onChange({ list })} />}
        </>
      )}
    </Card>
  );
}
function TermList({ filter, onChange }: { filter: SpaceFilter; onChange: (list: string[]) => void }) {
  const [text, setText] = useState("");
  const words = filter.kind === "words";
  const add = () => {
    const terms = text.split(",").map((term) => term.trim().toLowerCase()).map((term) => (words ? term : term.replace(/^(?:https?:\/\/)?(?:www\.)?/, "").replace(/\/.*$/, ""))).filter(Boolean);
    if (terms.length) onChange([...new Set([...filter.list, ...terms])]);
    setText("");
  };
  return (
    <View style={{ gap: 10 }}>
      <Field label={words ? "Palabras o frases" : "Páginas que sí pueden pasar"} hint="Separa varias con comas." value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} onSubmitEditing={add} submitBehavior="submit" right={text.trim() ? <IconButton size="sm" icon="plus" label="Añadir" onPress={add} /> : undefined} />
      {filter.list.length > 0 && <Wrap>{filter.list.map((term) => <Chip key={term} onRemove={() => onChange(filter.list.filter((item) => item !== term))}>{term}</Chip>)}</Wrap>}
      {words && <Wrap>{wordPacks.filter((pack) => !pack.words.every((word) => filter.list.includes(word))).map((pack) => <Chip key={pack.name} icon="plus" onPress={() => onChange([...new Set([...filter.list, ...pack.words])])}>{`Lista «${pack.name}»`}</Chip>)}</Wrap>}
    </View>
  );
}
/** Runs the real filters on an invented message. */
function Tester({ filters }: { filters: SpaceFilter[] }) {
  const theme = useTheme();
  const [body, setBody] = useState(""), [times, setTimes] = useState(1), [image, setImage] = useState(false);
  const at = "2026-01-02T00:00:00.000Z";
  const matches = evaluateFilters(filters, {
    body, at, mentions: new Set(body.match(/@[\p{L}\p{N}_]+/gu)).size, images: image ? 1 : 0, joinedAt: at, recent: Array.from({ length: times - 1 }, () => ({ body, at })),
  });
  const outcome = filterOutcome(matches), on = filters.filter((filter) => filter.on);
  return (
    <Section title="Prueba un mensaje" subtitle="No se envía a nadie.">
      <Field accessibilityLabel="Mensaje de prueba" value={body} onChangeText={setBody} multiline placeholder="Escribe lo que pondría alguien, con @menciones o enlaces" />
      <Wrap>
        <Chip icon="copy" selected={times > 1} onPress={() => setTimes(times > 1 ? 1 : 6)}>Enviado 6 veces seguidas</Chip>
        <Chip icon="image" selected={image} onPress={() => setImage(!image)}>Con imagen, recién llegado</Chip>
      </Wrap>
      {(!!body.trim() || image) && (
        <Card>
          <T variant="subheading">{outcome ? filterActionInfo[outcome].name : "Se publicaría sin más"}</T>
          {!!outcome && <T variant="caption" tone="muted">{filterActionInfo[outcome].does}</T>}
          {on.map((filter) => {
            const match = matches.find((item) => item.kind === filter.kind);
            return (
              <View key={filter.kind} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Icon name={match ? "flag" : "check"} size={16} color={match ? theme.warning : theme.success} />
                <T variant="callout" style={{ flex: 1 }}>{match ? `${filterInfo[filter.kind].found(match.found)}: ${filterActionInfo[filter.action].name.toLowerCase()}` : `${filterInfo[filter.kind].name}: lo deja pasar`}</T>
              </View>
            );
          })}
          {!on.length && <T variant="callout" tone="muted">No hay ningún filtro puesto.</T>}
        </Card>
      )}
    </Section>
  );
}
