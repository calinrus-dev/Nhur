import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { create } from "zustand";
import { memberView, type ReportCategory, type SocialMutation, type SocialState } from "@nhur/domain";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, Field, Icon, Row, Sheet, Switch, T, toast, useTheme, type IconName } from "@/ui";
import { HelpLines, urgentLines } from "./help-lines";

export type ReportTarget =
  | { kind: "person"; id: string; spaceId?: string | null; name?: string }
  | { kind: "message" | "entry" | "wiki" | "space"; id: string };

const categories: { value: ReportCategory; label: string; detail: string; icon: IconName }[] = [
  { value: "minor_risk", label: "Un menor corre peligro", detail: "Acoso, engaños o contenido sexual con menores", icon: "alert" },
  { value: "self_harm", label: "Alguien puede hacerse daño", detail: "Habla de suicidio, de autolesiones o anima a ello", icon: "heart" },
  { value: "threat", label: "Amenazas", detail: "Violencia o peligro para una persona", icon: "alert" },
  { value: "harassment", label: "Acoso o insultos", detail: "Va contra alguien, una vez o muchas", icon: "quoteBubble" },
  { value: "hate", label: "Odio", detail: "Ataca a alguien por lo que es", icon: "ban" },
  { value: "sexual", label: "Contenido sexual", detail: "En Nhur no se permite el explícito, ni con aviso", icon: "eyeOff" },
  { value: "illegal", label: "Algo ilegal", detail: "Venta de drogas o armas, datos robados…", icon: "gavel" },
  { value: "impersonation", label: "Se hace pasar por alguien", detail: "Usa el nombre o las fotos de otra persona", icon: "mask" },
  { value: "spam", label: "Spam o engaño", detail: "Publicidad repetida, enlaces falsos o estafas", icon: "megaphone" },
  { value: "rules", label: "Incumple las normas", detail: "Las del Entorno, o le falta un aviso", icon: "scrollText" },
  { value: "other", label: "Otra cosa", detail: "Cuéntalo con tus palabras", icon: "more" },
];
const nouns = { person: "", message: "mensaje", entry: "Entrada", wiki: "página", space: "Entorno" };

/** Who is behind and where it is. A report can be about something that has just disappeared. */
function aboutTarget(state: SocialState, target: ReportTarget): { userId: string; name: string; spaceId: string | null; title: string } {
  const person = (userId: string, name: string | undefined, spaceId: string | null, title: string) => ({ userId, name: name ?? memberView(state, userId, spaceId).name, spaceId, title });
  switch (target.kind) {
    case "person": return person(target.id, target.name, target.spaceId ?? null, "");
    case "message": {
      const message = state.messages.find((item) => item.id === target.id);
      const place = state.channels.find((item) => item.id === message?.channelId) ?? state.conversations?.find((item) => item.id === message?.channelId);
      return person(message?.authorId ?? "", message?.authorName, place?.spaceId ?? null, "");
    }
    case "entry": {
      const entry = state.entries.find((item) => item.id === target.id);
      return person(entry?.authorId ?? "", entry?.authorName, entry?.spaceId ?? null, entry?.title ?? "");
    }
    case "wiki": {
      const page = state.wikiPages?.find((item) => item.id === target.id);
      return person(page?.authorId ?? "", page?.authorName, page?.spaceId ?? null, page?.title ?? "");
    }
    case "space": {
      const space = state.spaces.find((item) => item.id === target.id);
      return person(space?.ownerId ?? "", undefined, target.id, space?.name ?? "");
    }
  }
}

function reportOf(target: ReportTarget, about: ReturnType<typeof aboutTarget>, category: ReportCategory, detail: string, ready: boolean): SocialMutation {
  const { label } = categories.find((item) => item.value === category)!;
  const id = randomUUID(), at = new Date().toISOString();
  // A server that does not keep the category yet reads it in the text.
  const reason = (ready ? detail || label : [label, detail].filter(Boolean).join(": ")).slice(0, 500), marked = ready ? { category } : {};
  switch (target.kind) {
    case "person": return { type: "member_report", id, userId: target.id, spaceId: about.spaceId, reason, ...marked, at };
    case "message": return { type: "message_report", id, messageId: target.id, reason, ...marked, at };
    case "entry": return { type: "report", report: { id, entryId: target.id, reason, ...marked, createdAt: at } };
    case "wiki":
    case "space":
      return ready
        ? { type: "care_report", report: { id, target: { kind: target.kind, id: target.id }, category, reason, createdAt: at } }
        : { type: "member_report", id, userId: about.userId, spaceId: about.spaceId, reason: `${target.kind === "wiki" ? "Página de la wiki" : "Entorno"} «${about.title}». ${reason}`.slice(0, 500), at };
  }
}

type Step = "what" | "detail" | "sent";
/** One sheet for everything that can be reported. */
export function ReportSheet({ target, open, onClose }: { target: ReportTarget; open: boolean; onClose: () => void }) {
  const about = useSocialSelector((s) => aboutTarget(s, target));
  const [step, setStep] = useState<Step>("what"), [category, setCategory] = useState<ReportCategory>("other"), [blocked, setBlocked] = useState(false);
  const close = () => {
    onClose();
    // The sheet keeps what it showed until it has gone down.
    setTimeout(() => setStep("what"), 400);
  };
  const title = step === "sent" ? "Gracias por avisar" : target.kind === "person" ? `Denunciar a ${about.name}` : `Denunciar ${nouns[target.kind]}`;
  return (
    <Sheet open={open} onClose={close} title={title} subtitle={step === "what" ? "Quien lo hizo no sabrá quién ha avisado" : undefined} size="tall">
      {step === "what" ? (
        <View style={{ marginHorizontal: -8 }}>
          {categories.map(({ value, label, detail, icon }) => (
            <Row key={value} icon={icon} title={label} subtitle={detail} onPress={() => { setCategory(value); setStep("detail"); }} />
          ))}
        </View>
      ) : step === "detail" ? (
        <Detail key={category} target={target} about={about} category={category} onBack={() => setStep("what")} onSent={(block) => { setBlocked(block); setStep("sent"); }} />
      ) : (
        <Sent about={about} category={category} blocked={blocked} onClose={close} />
      )}
    </Sheet>
  );
}

function Detail({ target, about, category, onBack, onSent }: { target: ReportTarget; about: ReturnType<typeof aboutTarget>; category: ReportCategory; onBack: () => void; onSent: (blocked: boolean) => void }) {
  const theme = useTheme(), { mutate } = useSocialActions(), ready = useAreaReady("age");
  const [detail, setDetail] = useState(""), [block, setBlock] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const canBlock = useSocialSelector((s) => !!about.userId && about.userId !== s.ownerId && !s.blocked.includes(about.userId)) && target.kind !== "space";
  const { label, detail: hint } = categories.find((item) => item.value === category)!, lines = urgentLines(category);
  async function send() {
    setBusy(true);
    const sent = await mutate(reportOf(target, about, category, detail.trim(), ready));
    if (!sent.ok) {
      setBusy(false);
      return setError(sent.error.message);
    }
    const done = block && canBlock ? await mutate({ type: "block", userId: about.userId, name: about.name.trim().slice(0, 40) || undefined }) : null;
    setBusy(false);
    // In a direct, blocking closes the conversation together with this sheet.
    if (done?.ok) toast.success(`Denuncia enviada. Has bloqueado a ${about.name}.`);
    else if (done) toast.error(done.error.message);
    onSent(!!done?.ok);
  }
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="subheading">{label}</T>
          <T variant="caption" tone="muted">{hint}</T>
        </View>
        <Button size="sm" variant="ghost" onPress={onBack}>Cambiar</Button>
      </View>
      {lines && (
        <View style={{ gap: 4, padding: 14, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.wash }}>
          <T variant="label" weight="semibold">Si está pasando ahora, llama primero</T>
          <T variant="caption" tone="muted">Una denuncia aquí no llega a emergencias.</T>
          <HelpLines only={lines} />
        </View>
      )}
      <Field label="Qué ha pasado (opcional)" value={detail} onChangeText={(text) => { setDetail(text); setError(""); }} maxLength={400} multiline counter placeholder="Lo que ayude a entenderlo" error={error} />
      {canBlock && (
        <Row icon="ban" title={`Bloquear también a ${about.name}`} subtitle="Dejas de ver lo que publica y no puede escribirte" right={<Switch label={`Bloquear también a ${about.name}`} value={block} onChange={setBlock} />} />
      )}
      <Button full variant="danger" icon="flag" loading={busy} onPress={() => void send()}>Enviar denuncia</Button>
    </>
  );
}

function Sent({ about, category, blocked, onClose }: { about: ReturnType<typeof aboutTarget>; category: ReportCategory; blocked: boolean; onClose: () => void }) {
  const theme = useTheme(), { demo } = useSocialStatus(), lines = urgentLines(category);
  const next = [
    demo
      ? "Estás en la demostración: la denuncia se queda en este dispositivo y no la lee nadie."
      : about.spaceId
        ? "La leerá alguien del equipo del Entorno. Si va sobre ese equipo, la leerá quien lleva Nhur."
        : "La leerá quien lleva Nhur.",
    "Quien la recibe decide qué hacer. La otra persona no sabrá que has sido tú.",
    blocked ? `Has bloqueado a ${about.name}. Puedes deshacerlo en Ajustes.` : "Si vuelve a pasar, avisa otra vez o bloquea la cuenta.",
  ];
  return (
    <>
      {next.map((text) => (
        <View key={text} style={{ flexDirection: "row", gap: 11 }}>
          <Icon name="circleCheck" size={19} color={theme.success} />
          <T variant="callout" style={{ flex: 1 }}>{text}</T>
        </View>
      ))}
      {lines && (
        <View style={{ gap: 4 }}>
          <T variant="label" weight="semibold">Si hay peligro, no esperes a la respuesta</T>
          <HelpLines only={lines} />
        </View>
      )}
      <Button full onPress={onClose}>Listo</Button>
    </>
  );
}

const useReport = create<{ target: ReportTarget | null; open: boolean }>(() => ({ target: null, open: false }));
/** Opens the report sheet over any screen. Needs `<SafetyHost />` in the root layout. */
export const openReport = (target: ReportTarget) => useReport.setState({ target, open: true });
export function ReportHost() {
  const { target, open } = useReport();
  return target && <ReportSheet key={`${target.kind}:${target.id}`} target={target} open={open} onClose={() => useReport.setState({ open: false })} />;
}
