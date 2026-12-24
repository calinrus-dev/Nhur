import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { charterError, charterLimits, sameValue, type CharterRule, type SocialSpace } from "@nhur/domain";
import { Button, Card, Field, IconButton, Notice, T } from "@/ui";
import { stamp, useAct } from "./parts";
import { useCharter } from "./queries";

const ideas = [
  { title: "Se discute la idea, no a la persona", detail: "Sin insultos ni burlas, tampoco en broma.", example: "«Eso no me convence porque…», y no «qué tontería has dicho»." },
  { title: "Acredita lo que no es tuyo", detail: "Di de quién es y enlaza el original si puedes." },
  { title: "Pacta antes las escenas fuertes", detail: "En rol, lo que pueda incomodar se habla antes y fuera de personaje." },
  { title: "Sin publicidad", detail: "Pregunta al equipo antes de anunciar algo tuyo." },
];
/** Rules of a Space, with their own save button. Saving makes a new version that members see. */
export function CharterEditor({ space }: { space: SocialSpace }) {
  const act = useAct(), charter = useCharter(space.id)!;
  const [base, setBase] = useState(charter), [rules, setRules] = useState<CharterRule[]>(charter.rules);
  const [open, setOpen] = useState<string | null>(null), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  const changed = !sameValue(rules, base.rules), problem = changed ? charterError(rules, note) : null;
  // Someone else saved. Without own changes there is nothing to lose, so theirs come in.
  if (base !== charter && !changed) {
    setBase(charter);
    setRules(charter.rules);
  }
  const outdated = changed && charter.version !== base.version;
  const edit = (id: string, change: Partial<CharterRule>) => setRules(rules.map((rule) => (rule.id === id ? { ...rule, ...change } : rule)));
  const add = (rule: Omit<CharterRule, "id"> = { title: "", detail: "" }) => {
    const id = randomUUID();
    setRules([...rules, { ...rule, id }]);
    if (!rule.title) setOpen(id);
  };
  const move = (index: number, by: 1 | -1) => {
    const next = [...rules];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setRules(next);
  };
  async function save() {
    setBusy(true);
    const done = await act({ type: "charter_save", spaceId: space.id, version: base.version, rules, note: note.trim(), at: stamp() }, "Normas guardadas. Los miembros verán qué cambia.");
    setBusy(false);
    if (!done) return;
    // The saved version arrives trimmed; showing it again keeps both equal.
    setRules(base.rules);
    setNote("");
    setOpen(null);
  }
  const used = new Set(rules.map((rule) => rule.title));
  return (
    <View style={{ gap: 12 }}>
      {rules.map((rule, index) => (
        <Card key={rule.id} style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <T variant="subheading" tone="accent">{index + 1}</T>
            {open === rule.id ? <View style={{ flex: 1 }} /> : <T variant="label" style={{ flex: 1 }} numberOfLines={2} onPress={() => setOpen(rule.id)}>{rule.title || "Sin título"}</T>}
            {index > 0 && <IconButton size="sm" icon="up" label={`Subir la norma ${index + 1}`} onPress={() => move(index, -1)} />}
            {index < rules.length - 1 && <IconButton size="sm" icon="down" label={`Bajar la norma ${index + 1}`} onPress={() => move(index, 1)} />}
            <IconButton size="sm" icon={open === rule.id ? "check" : "edit"} label={open === rule.id ? "Listo" : `Editar la norma ${index + 1}`} onPress={() => setOpen(open === rule.id ? null : rule.id)} />
          </View>
          {open === rule.id && (
            <>
              <Field label="Norma" value={rule.title} maxLength={charterLimits.title} placeholder="En una frase" onChangeText={(title) => edit(rule.id, { title })} />
              <Field label="Explicación" value={rule.detail} maxLength={charterLimits.detail} multiline placeholder="Qué se espera y por qué" onChangeText={(detail) => edit(rule.id, { detail })} />
              <Field label="Ejemplo (opcional)" value={rule.example ?? ""} maxLength={charterLimits.example} multiline placeholder="Algo que se vea claro" onChangeText={(example) => edit(rule.id, { example })} />
              <Button size="sm" variant="danger" icon="trash" onPress={() => setRules(rules.filter((item) => item.id !== rule.id))}>Quitar norma</Button>
            </>
          )}
        </Card>
      ))}
      {rules.length < charterLimits.rules && <Button variant="glass" icon="plus" onPress={() => add()}>Añadir norma</Button>}
      {rules.length < 3 && (
        <View style={{ gap: 6 }}>
          <T variant="caption" tone="muted">Para empezar</T>
          {ideas.filter((idea) => !used.has(idea.title)).map((idea) => <Button key={idea.title} size="sm" variant="ghost" icon="plus" onPress={() => add(idea)}>{idea.title}</Button>)}
        </View>
      )}
      {changed && (
        <>
          <Field label="Por qué cambian (opcional)" value={note} maxLength={charterLimits.note} onChangeText={setNote} placeholder="Lo leerán los miembros junto a los cambios" />
          {outdated ? <Notice tone="warning">Alguien ha guardado otras normas mientras escribías. Descarta lo tuyo para verlas.</Notice> : !!problem && <Notice tone="warning">{problem}</Notice>}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button variant="glass" onPress={() => { setBase(charter); setRules(charter.rules); setOpen(null); }}>Descartar</Button>
            <Button style={{ flex: 1 }} loading={busy} disabled={!!problem || outdated} onPress={() => void save()}>Guardar normas</Button>
          </View>
        </>
      )}
    </View>
  );
}
