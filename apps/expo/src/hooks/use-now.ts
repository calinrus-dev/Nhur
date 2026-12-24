import { useEffect, useState } from "react";
export function useNow(active = true, until?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active || (until !== undefined && Date.now() >= until)) return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (until !== undefined && time >= until) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [active, until]);
  return now;
}
export function remainingTime(expiresAt: string | null, now: number) {
  if (!expiresAt) return "Sin caducidad";
  const deadline = Date.parse(expiresAt);
  if (!Number.isFinite(deadline)) return "Fecha no disponible";
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  if (!seconds) return "Finalizada";
  const days = Math.floor(seconds / 86400),
    hours = Math.floor((seconds % 86400) / 3600),
    minutes = Math.floor((seconds % 3600) / 60);
  return days
    ? `${days} d ${hours} h`
    : hours
      ? `${hours} h ${minutes} min`
      : `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
