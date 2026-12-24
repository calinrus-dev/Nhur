import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

/** Date given while creating an account, until the account exists. It is never written to the device. */
export const usePendingBirth = create<{ birthDate: string | null }>(() => ({ birthDate: null }));

const KEY = "nhur.registration.closed";
const CLOSED_MS = 24 * 3_600_000;
/** After a date that does not reach, trying another one right away does not work. Only the moment is kept, not the date. */
export function useRegistrationGate() {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    void AsyncStorage.getItem(KEY).then((at) => setClosed(!!at && Date.now() - Number(at) < CLOSED_MS), () => {});
  }, []);
  const close = () => {
    setClosed(true);
    void AsyncStorage.setItem(KEY, String(Date.now())).catch(() => {});
  };
  return { closed, close };
}
