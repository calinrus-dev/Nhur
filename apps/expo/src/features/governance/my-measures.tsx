import { useState } from "react";
import { create } from "zustand";
import { appealError, isStanding, type MeasureCase } from "@nhur/domain";
import { useOwnerId, useSpace } from "@/data/social/selectors";
import { useNow } from "@/hooks/use-now";
import { Badge, Button, Field, Row, Section, Sheet, T } from "@/ui";
import { endText, measureInfo } from "./labels";
import { MeasureNotice } from "./measure-notice";
import { stamp, useAct } from "./parts";
import { useMeasure, useMyMeasures } from "./queries";

const useOpenMeasure = create<{ id: string | null; open: boolean }>(() => ({ id: null, open: false }));
/** Opens a measure about this account: the reason, the end and how to ask for a review. */
export const openMeasure = (id: string) => useOpenMeasure.setState({ id, open: true });
export function MyMeasureHost() {
  const { id, open } = useOpenMeasure();
  const measure = useMeasure(id), me = useOwnerId();
  const close = () => useOpenMeasure.setState({ open: false });
  if (!measure || measure.targetId !== me) return null;
  return <MeasureDetail key={measure.id} measure={measure} open={open} onClose={close} />;
}
function MeasureDetail({ measure, open, onClose }: { measure: MeasureCase; open: boolean; onClose: () => void }) {
  const act = useAct(), now = useNow(false), me = useOwnerId();
  const [asking, setAsking] = useState(false), [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const can = !appealError(measure, me, now), writing = asking && can;
  async function send() {
    setBusy(true);
    const done = await act({ type: "appeal_send", caseId: measure.id, text: text.trim(), at: stamp() }, "Enviado. Te avisaremos con la respuesta.");
    setBusy(false);
    if (done) setAsking(false);
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={writing ? "Pedir una revisión" : "Lo que ha pasado"}
      footer={writing ? <Button full loading={busy} disabled={!text.trim()} onPress={() => void send()}>Enviar</Button>
        : can ? <Button full icon="reply" onPress={() => setAsking(true)}>Pedir una revisión</Button> : undefined}
    >
      <MeasureNotice measure={measure} />
      {writing && (
        <>
          <Field label="Tu versión" autoFocus value={text} onChangeText={setText} maxLength={1000} multiline counter placeholder="Qué pasó, qué falta por saber o qué te parece injusto" />
          <T variant="caption" tone="muted">Se puede pedir una vez, así que cuéntalo todo aquí. Quien tomó la medida no decide la respuesta.</T>
        </>
      )}
    </Sheet>
  );
}

function MyMeasureRow({ measure, now }: { measure: MeasureCase; now: number }) {
  const space = useSpace(measure.spaceId), info = measureInfo[measure.kind];
  const waiting = measure.appeal && !measure.appeal.decision;
  return <Row icon={info.icon} title={`${info.name} en ${space?.name ?? "un Entorno"}`} subtitle={`${measure.reason} · ${endText(measure, now)}`} right={waiting ? <Badge icon="timer">En revisión</Badge> : undefined} onPress={() => openMeasure(measure.id)} />;
}
/** Measures about this account that still matter. Draws nothing when there are none. */
export function MyMeasures({ spaceId }: { spaceId?: string }) {
  const now = useNow(false), me = useOwnerId(), measures = useMyMeasures(spaceId);
  const [all, setAll] = useState(false);
  const current = measures.filter((item) => isStanding(item, now) || (!!item.appeal && !item.lifted && !item.appeal.decision) || !appealError(item, me, now));
  const shown = all ? measures : current;
  if (!measures.length || (!current.length && !spaceId)) return null;
  return (
    <Section title="Medidas sobre ti" subtitle="Solo las ves tú y el equipo." action={measures.length > current.length ? <Button size="sm" variant="ghost" onPress={() => setAll(!all)}>{all ? "Solo las de ahora" : "Ver todas"}</Button> : undefined}>
      {shown.map((measure) => <MyMeasureRow key={measure.id} measure={measure} now={now} />)}
      {!shown.length && <T variant="callout" tone="muted">Ahora mismo no tienes ninguna.</T>}
    </Section>
  );
}
/** Under something of this account that the team withdrew: opens the reason. Draws nothing for anyone else. */
export function WithdrawnReason({ contentId }: { contentId: string }) {
  const measure = useMyMeasures().find((item) => item.content?.id === contentId && !item.lifted);
  return measure ? <Button size="sm" variant="ghost" onPress={() => openMeasure(measure.id)}>Ver el motivo</Button> : null;
}
