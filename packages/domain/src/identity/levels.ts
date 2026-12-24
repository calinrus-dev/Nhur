import type { SocialSpace } from "../social/model";

const defaultLevelNames = [
  "Recién llegado", "Visitante", "Vecino", "Habitual", "Cómplice", "Artífice", "Referente", "Guardián", "Sabio", "Leyenda",
];
/** Name of a level as the Space calls it; null when the Space turned levels off. */
export function levelName(space: SocialSpace | undefined, level: number) {
  const levels = space?.presentation?.levels;
  if (levels && !levels.enabled) return null;
  const names = levels?.names.length ? levels.names : null;
  // Twenty levels share the ten default names; a Space list is read one to one.
  return names
    ? names[Math.min(level, names.length) - 1]
    : defaultLevelNames[Math.min(defaultLevelNames.length, Math.ceil(level / 2)) - 1];
}
