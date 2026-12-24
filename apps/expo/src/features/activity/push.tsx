import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState } from "react-native";
import { useGlobalSearchParams, usePathname, type Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { canReadConversation, mutedConversations, pushFor, pushTarget, type PushTarget, type SocialState } from "@nhur/domain";
import { askPermission, canPush, clearAllNotices, forgetTouched, readPermission, useTouched, type PushPermission } from "@/data/push/device";
import { discardDevice, registerDevice, timeZone } from "@/data/push/registration";
import { useOwnerId } from "@/data/social/selectors";
import { useReading } from "@/features/chat/reading";
import { openMeasure } from "@/features/governance";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { changeDevicePrefs, useDevicePrefs, useDevicePrefsReady } from "@/hooks/use-device-prefs";
import { confirm, routes, toast } from "@/ui";

/** Whether this build, this account and its server can tell anything with the app closed. */
const usePushReady = () => {
  const { demo, ready } = useSocialStatus(), served = useAreaReady("push"), loaded = useDevicePrefsReady();
  return canPush && served && !demo && ready && loaded;
};
/** Grows each time the app comes back to the front. */
function useReturns() {
  const [returns, setReturns] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => state === "active" && setReturns((count) => count + 1));
    return () => subscription.remove();
  }, []);
  return returns;
}
/** Asks the phone and tells the server. Returns what went wrong, or null. */
async function turnOn(ownerId: string, muted: string[]): Promise<string | null> {
  if ((await askPermission()) !== "granted") {
    changeDevicePrefs(() => ({ push: false }));
    return "Tu teléfono no deja que Nhur avise. Se cambia en sus ajustes.";
  }
  const result = await registerDevice(ownerId, muted);
  if (!result.ok) return result.error.message;
  changeDevicePrefs(() => ({ push: true }));
  return null;
}

/** The switch of Settings, or null where there is nothing to switch. */
export function usePushSwitch() {
  const ready = usePushReady(), ownerId = useOwnerId(), returns = useReturns();
  const wanted = useDevicePrefs((prefs) => prefs.push === true), muted = useSocialSelector(mutedConversations);
  const [permission, setPermission] = useState<PushPermission | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (ready) void readPermission().then(setPermission);
  }, [ready, returns, wanted]);
  async function change(on: boolean) {
    if (busy) return;
    setBusy(true);
    let problem: string | null = null;
    if (on) problem = await turnOn(ownerId, muted);
    else {
      const result = await discardDevice(ownerId);
      if (result.ok) changeDevicePrefs(() => ({ push: false }));
      else problem = result.error.message;
    }
    setBusy(false);
    if (problem) toast.error(problem);
  }
  return ready ? { on: wanted && permission !== "denied", denied: permission === "denied", change } : null;
}

/** Where each push leads. A measure opens on top of the notices. */
export function pushHref(target: PushTarget, ownerId: string): Href {
  switch (target.to) {
    case "chat": return target.message ? routes.message(target.id, target.message) : routes.chat(target.id);
    case "entry": return routes.comment(target.id, target.comment);
    case "wiki": return routes.wikiPage(target.id);
    case "wall": return target.id === ownerId ? routes.profile(target.space) : routes.member(target.id, target.space);
    case "measure": return routes.notifications();
  }
}
/** Someone has spoken to this account there: a push would have told it. */
const spokenTo = (state: SocialState, id: string) =>
  state.messages.some((message) => message.channelId === id && !!pushFor(state, { kind: "message", message }, 12));

/** Keeps the server up to date about this device, opens what was touched and asks in its moment. Goes once, inside the app. */
export function PushHost() {
  return usePushReady() ? <Phone /> : null;
}
function Phone() {
  const ownerId = useOwnerId(), store = useSocialStore(), router = useRouter(), returns = useReturns();
  const { online } = useSocialStatus(), { sync } = useSocialActions();
  const wanted = useDevicePrefs((prefs) => prefs.push), muted = useSocialSelector(mutedConversations);

  const told = useRef("");
  useEffect(() => {
    // The zone changes with a trip, and says when it is night.
    const news = JSON.stringify([timeZone(), muted]);
    if (!wanted || !online || told.current === news) return;
    told.current = news;
    void registerDevice(ownerId, muted).then((result) => {
      if (!result.ok) told.current = "";
    });
  }, [wanted, online, muted, ownerId, returns]);

  const touched = useTouched(), pathname = usePathname(), { id: shown } = useGlobalSearchParams<{ id?: string }>();
  const open = useEffectEvent(async (target: PushTarget) => {
    if (target.to === "chat" && pathname === "/chat" && shown === target.id) return router.setParams({ message: target.message });
    // It may talk about something that is newer than this copy.
    if (target.to !== "chat" || !canReadConversation(store.getState(), target.id)) await sync();
    router.push(pushHref(target, ownerId));
    if (target.to === "measure") openMeasure(target.id);
  });
  useEffect(() => {
    if (!touched) return;
    forgetTouched();
    const target = pushTarget(touched);
    if (target) void open(target);
  }, [touched]);

  // What is left of an account must not wait for the next one.
  useEffect(() => () => void clearAllNotices(), []);

  const ask = useEffectEvent(async () => {
    const yes = await confirm({
      title: "¿Te avisamos cuando te hablen?",
      body: "Con Nhur cerrado te llegará un aviso si alguien te escribe, te menciona o te responde. Nada de novedades. Se quita en Ajustes, en «Avisos y sonido».",
      action: "Avísame",
      cancel: "Ahora no",
    });
    if (!yes) return changeDevicePrefs(() => ({ push: false }));
    const problem = await turnOn(ownerId, muted);
    if (problem) toast.info(problem);
  });
  const reading = useReading((now) => now.id), before = useRef(reading);
  useEffect(() => {
    // On the way out of the conversation: asking at the door would come before reading it.
    const left = before.current;
    before.current = reading;
    if (wanted === null && left && left !== reading && spokenTo(store.getState(), left)) void ask();
  }, [reading, wanted, store]);
  return null;
}
