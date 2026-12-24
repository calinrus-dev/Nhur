import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SetStateAction,
} from "react";
import type { SocialState } from "@nhur/domain";
import { useSocialActions, useSocialStatus, useSocialStore } from "@/features/social/social-context";

const withDraft = (id: string, text: string) => (s: SocialState): SocialState => {
  if ((s.messageDrafts?.[id] ?? "") === text) return s;
  const messageDrafts = { ...s.messageDrafts };
  if (text) messageDrafts[id] = text;
  else delete messageDrafts[id];
  return { ...s, messageDrafts };
};
/** Debounce normal typing, but flush on route changes so Back does not discard text. */
export function useMessageDraft(conversationId: string) {
  const store = useSocialStore(),
    { update } = useSocialActions(),
    { ready } = useSocialStatus();
  const stored = () => store.getState().messageDrafts?.[conversationId] ?? "";
  const [draft, setDraft] = useState(() => ({ id: conversationId, ready, text: stored() })),
    [error, setError] = useState("");
  // The same composer can move to another conversation, or appear before the store has loaded.
  if (draft.id !== conversationId || draft.ready !== ready) setDraft({ id: conversationId, ready, text: stored() });
  const value = draft.text;
  const latest = useRef(value),
    mounted = useRef(true);
  const setText = useCallback((next: SetStateAction<string>) => {
    const text = typeof next === "function" ? next(latest.current) : next;
    latest.current = text;
    setDraft((current) => ({ ...current, text }));
  }, []);
  useEffect(() => {
    const stored = () => store.getState().messageDrafts?.[conversationId] ?? "";
    latest.current = stored();
    return () => {
      if (ready && latest.current !== stored()) void update(withDraft(conversationId, latest.current));
    };
  }, [conversationId, ready, store, update]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!ready || (store.getState().messageDrafts?.[conversationId] ?? "") === value) return;
      void update(withDraft(conversationId, value)).then((result) => {
        if (mounted.current)
          setError(result.ok ? "" : "No se ha guardado el texto. " + result.error.message);
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [value, conversationId, ready, store, update]);
  return [value, setText, error] as const;
}
