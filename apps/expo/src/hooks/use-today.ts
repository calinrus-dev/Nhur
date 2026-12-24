import { useEffect, useState } from "react";
import { localDay } from "@nhur/domain";

/** Something plain that depends on the time, checked every half minute. `read` must be a stable function. */
export function useFromClock<T extends string | number | boolean>(read: (now: Date) => T): T {
  const [value, setValue] = useState(() => read(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setValue(read(new Date())), 30_000);
    return () => clearInterval(timer);
  }, [read]);
  return value;
}
/** Local calendar day, also when midnight passes with the app open. */
export const useToday = () => useFromClock(localDay);
