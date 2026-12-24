import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { create } from "zustand";
import { canLift, canReadFile, FILTERS_ACTOR, NOTE_LIMIT, relativeTime, type MeasureCase } from "@nhur/domain";
import { useMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { ReasonSheet } from "@/features/content/reason-sheet";
import { useSocialSelector } from "@/features/social/social-context";
import { useNow } from "@/hooks/use-now";
import { Badge, Button, Card, confirm, Field, IconButton, Notice, Section, Sheet, T } from "@/ui";
import { endText, measureInfo, outcomeInfo } from "./labels";
import { openModeration } from "./measure-sheet";
import { PersonLine, Quote, stamp, useAct } from "./parts";
import { useMeasures } from "./queries";

const useFile = create<{ spaceId: string; userId: string; open: boolean }>(() => ({ spaceId: "", userId: "", open: false }));
/** History and notes about a person. Only for the team, and never about someone above. */
export const openPersonFile = (spaceId: string, userId: string) => useFile.setState({ spaceId, userId, open: true });
export function PersonFileHost() {
  const { spaceId, userId, open } = useFile();
  const allowed = useSocialSelector((s) => {
    const space = s.spaces.find((item) => item.id === spaceId);
    return !!space && canReadFile(s, space, userId);
  });
  const close = () => useFile.setState({ open: false });
  return (
    <Sheet open={open} onClose={close} size="tall" title="Ficha para el equipo" subtitle="Esta persona no la ve." footer={allowed ? <Button full icon="gavel" onPress={() => { close(); openModeration({ spaceId, userId }); }}>Tomar una medida</Button> : undefined}>
      {allowed ? <PersonFile key={`${spaceId}:${userId}`} spaceId={spaceId} userId={userId} /> : <Notice tone="warning">Tiene tu mismo rango o uno superior.</Notice>}
    </Sheet>
  );
}
function PersonFile({ spaceId, userId }: { spaceId: string; userId: string }) {
  const act = useAct(), me = useOwnerId(), space = useSpace(spaceId);
  const measures = useMeasures(spaceId).filter((item) => item.targetId === userId);
  const notes = useSocialSelector((s) => (s.memberNotes ?? []).filter((note) => note.spaceId === spaceId && note.userId === userId));
  const [text, setText] = useState("");
  const boss = space?.ownerId === me;
  const save = () => void act({ type: "note_save", note: { id: randomUUID(), spaceId, userId, body: text.trim() }, at: stamp() }, "Nota guardada").then((done) => done && setText(""));
  const remove = async (noteId: string) => {
    if (await confirm({ title: "¿Borrar esta nota?", body: "Desaparece para todo el equipo.", action: "Borrar", danger: true })) await act({ type: "note_remove", noteId });
  };
  return (
    <>
      <PersonLine userId={userId} spaceId={spaceId} subtitle={measures.length ? `${measures.length} ${measures.length === 1 ? "medida" : "medidas"} en total` : "Nunca ha tenido una medida"} />
      <Section title="Notas">
        {notes.map((note) => <NoteLine key={note.id} spaceId={spaceId} authorId={note.authorId} at={note.at} body={note.body} onRemove={note.authorId === me || boss ? () => void remove(note.id) : undefined} />)}
        <Field accessibilityLabel="Nueva nota" placeholder="Algo que el equipo deba recordar" value={text} onChangeText={setText} maxLength={NOTE_LIMIT} multiline />
        {!!text.trim() && <Button size="sm" onPress={save}>Guardar nota</Button>}
      </Section>
      {measures.length > 0 && <Section title="Historial">{measures.map((item) => <MeasureCard key={item.id} measure={item} />)}</Section>}
    </>
  );
}
function NoteLine({ spaceId, authorId, at, body, onRemove }: { spaceId: string; authorId: string; at: string; body: string; onRemove?: () => void }) {
  const author = useMember(authorId, spaceId);
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="callout">{body}</T>
        <T variant="caption" tone="faint">{`${author.name} · ${relativeTime(at)}`}</T>
      </View>
      {onRemove && <IconButton size="sm" icon="trash" label="Borrar nota" onPress={onRemove} />}
    </View>
  );
}

/** A measure as the team reads it, with who took it. */
export function MeasureCard({ measure, person = false }: { measure: MeasureCase; person?: boolean }) {
  const act = useAct(), now = useNow(false), info = measureInfo[measure.kind];
  const actor = useMember(measure.actorId ?? "", measure.spaceId), decider = useMember(measure.appeal?.decision?.deciderId ?? "", measure.spaceId);
  const liftable = useSocialSelector((s) => canLift(s, measure));
  const [lifting, setLifting] = useState(false);
  const by = measure.actorId === FILTERS_ACTOR ? "Filtro automático" : `Por ${actor.name}`;
  const { appeal } = measure;
  return (
    <Card>
      {person && <PersonLine userId={measure.targetId} spaceId={measure.spaceId} name={measure.targetName} right={<IconButton icon="scrollText" label="Abrir su ficha" onPress={() => openPersonFile(measure.spaceId, measure.targetId)} />} />}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 }}>
        <Badge icon={info.icon}>{info.name}</Badge>
        {!!measure.original && <Badge>{`Antes, ${measureInfo[measure.original.kind].name.toLowerCase()}`}</Badge>}
        <T variant="caption" tone="muted">{`${by} · ${relativeTime(measure.at)}`}</T>
      </View>
      {!!measure.ruleTitle && <T variant="label">{measure.ruleTitle}</T>}
      <T variant="callout">{measure.reason}</T>
      {!!measure.content?.excerpt && <Quote lines={3}>{measure.content.excerpt}</Quote>}
      <T variant="caption" tone="muted">{endText(measure, now)}</T>
      {appeal && (
        <Notice icon="reply" tone={appeal.decision ? "info" : "warning"}>
          {appeal.decision ? `${outcomeInfo[appeal.decision.outcome].told}. ${decider.name}: ${appeal.decision.reply}` : `Pide una revisión: ${appeal.text}`}
        </Notice>
      )}
      {liftable && <Button size="sm" variant="glass" icon="undo" onPress={() => setLifting(true)}>Retirar la medida</Button>}
      <ReasonSheet
        open={lifting}
        onClose={() => setLifting(false)}
        title="Retirar la medida"
        body="Recupera lo que perdió: lo que publicó, el acceso y sus roles. Leerá este motivo."
        reasons={["Fue un error.", "Ya lo hemos hablado."]}
        action="Retirar la medida"
        onSend={async (reason) => ((await act({ type: "measure_lift", caseId: measure.id, reason, at: stamp() }, "Medida retirada")) ? null : "No se ha podido retirar.")}
      />
    </Card>
  );
}
