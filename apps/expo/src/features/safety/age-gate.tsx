import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { usePathname } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { create } from "zustand";
import {
  channelRating, entryIsShut, entryRating, maskIsShut, placedRating, reachesAge, spaceRating, veilOf, wikiPageIsShut,
  type ContentRating, type SocialState,
} from "@nhur/domain";
import { useSession } from "@/auth/session-provider";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, Empty, Portal, Sheet, T, toast, useTheme } from "@/ui";
import { BirthDateField } from "./birth-date";
import { ReportHost } from "./report";
import { usePendingBirth } from "./registration";
import { useAge, useRating } from "./use-age";
import { ageVerifiers } from "./verifier";

type Asking = "declare" | "correct" | "verify";
const useAsking = create<{ asking: Asking; open: boolean }>(() => ({ asking: "declare", open: false }));
/** Asks for the birth date, for its correction, or offers the ways of checking the age. Needs `<SafetyHost />`. */
export const openAge = (asking: Asking = "declare") => useAsking.setState({ asking, open: true });
const close = () => useAsking.setState({ open: false });

/** In the place of something that this account cannot open. It only says more to whoever could do something about it. */
export function AgeBarrier({ rating }: { rating: ContentRating }) {
  const { ready, band } = useAge(), { demo } = useSocialStatus();
  const asks = ready && band === "unknown", checks = band === "adult" && rating.age === 18;
  return (
    <Empty
      icon="lock"
      title="No está disponible para tu cuenta"
      body={asks
        ? "Antes de seguir necesitamos saber tu fecha de nacimiento."
        : checks
          ? demo ? "Es para personas adultas, y hace falta comprobar la edad." : "Es para personas adultas, y todavía no tenemos una forma segura de comprobar la edad. Lo abriremos cuando la haya."
          : "Puedes seguir por otro sitio."}
      action={asks ? { children: "Decir mi fecha", onPress: () => openAge("declare") } : checks && demo ? { children: "Comprobar mi edad", onPress: () => openAge("verify") } : undefined}
    />
  );
}
/** Shows what is inside only to whoever reaches its age. */
export function AgeGate({ rating, children }: { rating: ContentRating | null | undefined; children: ReactNode }) {
  const allowed = useSocialSelector((s) => reachesAge(s, rating?.age ?? 0));
  return allowed || !rating ? children : <AgeBarrier rating={rating} />;
}

export interface CareTarget { kind: "space" | "channel" | "entry" | "wiki" | "mask"; id: string }
function shutRating(state: SocialState, { kind, id }: CareTarget): ContentRating | undefined {
  if (kind === "space") return spaceRating(state, id);
  if (kind === "channel") {
    const channel = state.channels.find((item) => item.id === id);
    return channel && channelRating(state, channel);
  }
  if (kind === "entry") {
    const entry = state.entries.find((item) => item.id === id);
    return entry && entryIsShut(state, entry) ? entryRating(state, entry) : undefined;
  }
  const page = kind === "wiki" ? state.wikiPages?.find((item) => item.id === id) : undefined;
  if (page) return wikiPageIsShut(state, page) ? placedRating(state, page) : undefined;
  const mask = kind === "mask" ? state.masks?.find((item) => item.id === id) : undefined;
  return mask && maskIsShut(state, mask) ? placedRating(state, mask) : undefined;
}
/** For the screens that answer to a direct link: says why it does not open, or leaves the usual message. */
export function Unavailable({ target, children }: { target: CareTarget; children: ReactNode }) {
  const rating = useRating((s) => shutRating(s, target));
  const veil = useSocialSelector((s) => veilOf(s, rating));
  if (rating && veil === "closed") return <AgeBarrier rating={rating} />;
  if (veil === "hide")
    return <Empty icon="eyeOff" title="Lo tienes oculto" body="Tiene contenido que has elegido no ver. Puedes cambiarlo en Ajustes, en Cuidado y edad." />;
  return children;
}

function Question({ correcting }: { correcting: boolean }) {
  const { mutate } = useSocialActions();
  const [birthDate, setBirthDate] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function save() {
    if (!birthDate) return;
    setBusy(true);
    const at = new Date().toISOString();
    const result = await mutate(correcting ? { type: "age_correct", birthDate, at } : { type: "age_declare", birthDate, at });
    setBusy(false);
    if (!result.ok) return setError(result.error.message);
    close();
    if (correcting) toast.info("Petición guardada. Hasta que la revisemos, todo sigue como está.");
    else if (!result.value.age?.refused) toast.success("Fecha guardada.");
  }
  return (
    <>
      <T variant="callout" tone="muted">
        {correcting ? "Una persona revisará el cambio. Mientras tanto, todo sigue como está." : "Nos ayuda a enseñarte lo adecuado y a protegerte mejor. Escríbela bien: después, cambiarla necesita revisión."}
      </T>
      <BirthDateField label={correcting ? "Fecha correcta" : undefined} onChange={(next) => { setBirthDate(next); setError(""); }} />
      {!!error && <T variant="caption" tone="danger" accessibilityLiveRegion="polite">{error}</T>}
      <Button full loading={busy} disabled={!birthDate} onPress={() => void save()}>{correcting ? "Pedir el cambio" : "Guardar"}</Button>
    </>
  );
}
function Verification() {
  const { mutate } = useSocialActions(), { demo } = useSocialStatus(), verifiers = ageVerifiers(demo);
  return (
    <>
      <T variant="callout" tone="muted">Guardamos tres cosas: a qué edad llegas, cómo se comprobó y cuándo. Ni el documento ni sus datos.</T>
      {verifiers.map((verifier) => (
        <View key={verifier.method} style={{ gap: 8 }}>
          <Button
            full
            icon="shieldCheck"
            onPress={() => {
              close();
              void verifier.verify(18).then(async (proof) => {
                if (!proof) return;
                const result = await mutate({ type: "age_prove", proof });
                if (result.ok) toast.success("Listo. Ya puedes abrir lo que es +18.");
                else toast.error(result.error.message);
              });
            }}
          >
            {verifier.title}
          </Button>
          <T variant="caption" tone="faint" align="center">{verifier.detail}</T>
        </View>
      ))}
      {!verifiers.length && <T variant="callout">Todavía no hay ninguna forma de comprobarla que nos parezca segura. Lo que es +18 seguirá cerrado hasta entonces.</T>}
    </>
  );
}

/** The account does not reach the minimum age. It covers everything except the page of care. */
function Paused() {
  const theme = useTheme(), router = useRouter(), session = useSession(), { demo } = useSocialStatus(), { update } = useSocialActions();
  const correcting = useSocialSelector((s) => !!s.age?.correction);
  return (
    <Portal>
      <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", gap: 12, padding: 24, backgroundColor: theme.canvas }]}>
        <Empty icon="moon" title="Todavía no puedes usar Nhur" body="Nada de lo que hagas se publicará con esta cuenta. Si te has equivocado al escribir la fecha, puedes pedir que la revisemos." />
        {correcting ? <T variant="callout" tone="muted" align="center">Ya hemos guardado tu petición.</T> : <Button style={{ alignSelf: "center" }} onPress={() => openAge("correct")}>Me he equivocado de fecha</Button>}
        <Button style={{ alignSelf: "center" }} variant="ghost" onPress={() => router.push("/safety")}>Normas y ayuda</Button>
        {demo
          ? <Button style={{ alignSelf: "center" }} variant="ghost" onPress={() => void update((s) => ({ ...s, age: undefined }))}>Volver a empezar la demostración</Button>
          : <Button style={{ alignSelf: "center" }} variant="ghost" icon="logout" onPress={() => void session.logOut()}>Cerrar sesión</Button>}
      </View>
    </Portal>
  );
}

const titles: Record<Asking, string> = { declare: "Tu fecha de nacimiento", correct: "Corregir la fecha", verify: "Comprobar tu edad" };
/** Report, birth date and pause of the account. Goes once, in the root layout. */
export function SafetyHost() {
  const { asking, open } = useAsking(), { mutate } = useSocialActions(), { demo, ready } = useSocialStatus();
  const { refused, declared } = useAge(), kept = useAreaReady("age"), pathname = usePathname();
  const pending = usePendingBirth((state) => state.birthDate);
  // The date was given before the account existed.
  const due = !demo && ready && kept && !declared && !refused ? pending : null;
  useEffect(() => {
    if (!due) return;
    // Effects of a child run first: at this moment the store above still refuses to write, and the date would be lost.
    const timer = setTimeout(() => void mutate({ type: "age_declare", birthDate: due, at: new Date().toISOString() }).then((sent) => sent.ok && usePendingBirth.setState({ birthDate: null })));
    return () => clearTimeout(timer);
  }, [due, mutate]);
  return (
    <>
      {refused && pathname !== "/safety" && <Paused />}
      <Sheet open={open} onClose={close} title={titles[asking]}>
        {asking === "verify" ? <Verification /> : <Question key={asking} correcting={asking === "correct"} />}
      </Sheet>
      <ReportHost />
    </>
  );
}
