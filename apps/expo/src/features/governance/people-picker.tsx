import { useState } from "react";
import { View } from "react-native";
import { useSpacePeople } from "@/features/channels/use-people";
import { MemberAvatar, Row, SearchField, T } from "@/ui";

const SHOWN = 8;
/** Members of a Space to choose from. `order` puts the likeliest first and leaves out who cannot be chosen. */
export function PeoplePicker({ spaceId, value, onPick, order }: { spaceId: string; value: readonly string[]; onPick: (userId: string, name: string) => void; order: (ids: string[]) => string[] }) {
  const [query, setQuery] = useState("");
  const people = useSpacePeople(spaceId), byId = new Map(people.map((person) => [person.userId, person]));
  const needle = query.trim().toLowerCase();
  const found = order(people.map((person) => person.userId)).map((id) => byId.get(id)!).filter((person) => person.name.toLowerCase().includes(needle));
  return (
    <View style={{ gap: 6 }}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Buscar personas" />
      <View style={{ marginHorizontal: -8 }}>
        {found.slice(0, SHOWN).map((person) => (
          <Row key={person.userId} title={person.name} subtitle={person.staff === "admin" ? "Administración" : person.staff === "moderator" ? "Moderación" : person.role?.name} left={<MemberAvatar userId={person.userId} spaceId={spaceId} name={person.name} size={36} />} selected={value.includes(person.userId)} onPress={() => onPick(person.userId, person.name)} />
        ))}
      </View>
      {found.length > SHOWN && <T variant="caption" tone="muted">Escribe un nombre para ver a más personas.</T>}
      {!found.length && <T variant="callout" tone="muted">Nadie coincide.</T>}
    </View>
  );
}
