import { useState } from "react";
import { View } from "react-native";
import { spaceCategories, spaceLanguages, spaceLimits, type PictureRef } from "@nhur/domain";
import { useOwnerId } from "@/data/social/selectors";
import { pickPicture, pictureProblem } from "@/data/media/pick-picture";
import { Button, Chip, Field, Icon, IconButton, Picture, Press, ScrollRow, T, toast, useTheme } from "@/ui";

const bundled = [
  ["valley", "Valle"], ["planet", "Planeta"], ["dragon", "Dragón"], ["world", "Observatorio"], ["pixel", "Ciudad de píxeles"], ["role", "Aventura"],
] as const;
/** Own picture, one of the included ones or none. */
export function PictureField({ label, value, onChange, aspect, none, spaceId }: { label: string; value: PictureRef | null; onChange: (picture: PictureRef | null) => void; aspect?: [number, number]; none?: string; spaceId?: string }) {
  const theme = useTheme(), ownerId = useOwnerId();
  const pick = async () => {
    try {
      const picture = await pickPicture(ownerId, aspect, spaceId ? { spaceId } : null);
      if (picture) onChange(picture);
    } catch (reason) {
      toast.error(pictureProblem(reason));
    }
  };
  const width = aspect && aspect[0] === aspect[1] ? 72 : 104;
  const box = (selected: boolean) => ({
    width, height: 72, alignItems: "center", justifyContent: "center", gap: 4, overflow: "hidden", borderRadius: theme.radius.md, borderCurve: "continuous",
    borderWidth: 2, borderColor: selected ? theme.accent : theme.line, backgroundColor: theme.wash,
  }) as const;
  const own = value && !value.startsWith("asset:") ? value : null;
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" tone="muted">{label}</T>
      <ScrollRow label={label} gap={10}>
        <Press label={`${label}: elegir de tu galería`} onPress={() => void pick()} style={box(false)}>
          <Icon name="upload" size={20} color={theme.accentInk} />
          <T variant="micro">Tu imagen</T>
        </Press>
        {own && <View style={box(true)}><Picture source={own} label={`${label} actual`} style={{ position: "absolute", inset: 0 }} /></View>}
        {none && (
          <Press label={`${label}: ${none}`} selected={value === null} haptic="select" onPress={() => onChange(null)} style={box(value === null)}>
            <Icon name="ban" size={20} />
            <T variant="micro" tone="muted">{none}</T>
          </Press>
        )}
        {bundled.map(([name, title]) => (
          <Press key={name} label={`${label}: ${title}`} selected={value === `asset:${name}`} haptic="select" onPress={() => onChange(`asset:${name}`)} style={box(value === `asset:${name}`)}>
            <Picture source={`asset:${name}`} style={{ position: "absolute", inset: 0 }} />
          </Press>
        ))}
      </ScrollRow>
    </View>
  );
}

export function CategoryField({ value, onChange }: { value: string; onChange: (category: string) => void }) {
  const known: string[] = [...spaceCategories];
  const options = !value || known.includes(value) ? known : [value, ...known];
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" tone="muted">Categoría</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((option) => <Chip key={option} selected={option === value} onPress={() => onChange(option)}>{option}</Chip>)}
      </View>
    </View>
  );
}
export function LanguageField({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" tone="muted">Idioma principal</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {spaceLanguages.map(({ code, name }) => <Chip key={code} selected={code === value} onPress={() => onChange(code === value ? "" : code)}>{name}</Chip>)}
      </View>
    </View>
  );
}
export function TagsField({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState("");
  const full = value.length >= spaceLimits.tags;
  const add = () => {
    const tag = text.trim().replace(/^#/, "").toLowerCase();
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setText("");
  };
  return (
    <View style={{ gap: 10 }}>
      <Field
        label="Etiquetas"
        icon="hash"
        value={text}
        editable={!full}
        placeholder={full ? "Ya tienes 12" : "Añade una etiqueta"}
        hint="Ayudan a que te encuentren. Hasta 12."
        maxLength={spaceLimits.tag}
        autoCapitalize="none"
        submitBehavior="submit"
        onChangeText={(next) => (next.endsWith(",") ? add() : setText(next))}
        onSubmitEditing={add}
        onBlur={add}
        right={text.trim() ? <IconButton icon="plus" size="sm" label="Añadir etiqueta" onPress={add} /> : undefined}
      />
      {value.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {value.map((tag) => <Chip key={tag} selected onRemove={() => onChange(value.filter((item) => item !== tag))}>{`#${tag}`}</Chip>)}
        </View>
      )}
    </View>
  );
}
export function RulesField({ value, onChange }: { value: string[]; onChange: (rules: string[]) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <T variant="label" tone="muted">Normas</T>
      {value.map((rule, index) => (
        <Field
          key={index}
          accessibilityLabel={`Norma ${index + 1}`}
          value={rule}
          multiline
          maxLength={spaceLimits.rule}
          placeholder="Qué se espera de quien entra"
          onChangeText={(text) => onChange(value.map((item, at) => (at === index ? text : item)))}
          right={<IconButton icon="trash" size="sm" label={`Quitar la norma ${index + 1}`} style={{ marginTop: 7 }} onPress={() => onChange(value.filter((_, at) => at !== index))} />}
        />
      ))}
      {value.length < spaceLimits.rules && <Button variant="glass" size="sm" icon="plus" onPress={() => onChange([...value, ""])}>Añadir norma</Button>}
    </View>
  );
}
