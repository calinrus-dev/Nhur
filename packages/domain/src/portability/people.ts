import type { SocialState } from "../social/model";
import type { ArchivePerson, ExportOptions } from "./types";

/** `Noa · Cartógrafa` is `N. C.` */
export function initials(name: string) {
  const letters = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 3).map((word) => [...word][0].toLocaleUpperCase("es") + ".");
  return letters.join(" ") || "?";
}
export interface ArchivePeople {
  /** Key and name of an account in this copy. The same one always gives the same pair. */
  of(userId: string, name: string): ArchivePerson;
  /** A name quoted by another person, as it goes in the copy. */
  quoted(name: string): string;
  /** Changes the `@name` of plain text. */
  scrub(text: string): string;
  list(): ArchivePerson[];
}
/** People of one copy. Their account ids stay out, and with `initials` their names too. */
export function archivePeople(state: SocialState, names: ExportOptions["names"]): ArchivePeople {
  const known = new Map<string, ArchivePerson>(), labels = new Map<string, number>(), spoken = new Map<string, string>();
  let mentions: RegExp | null = null, mentioned = 0;
  const of = (userId: string, name: string): ArchivePerson => {
    if (userId === state.ownerId) return { id: "me", name: name || state.profile.name };
    let person = known.get(userId);
    if (!person) {
      let label = name;
      if (names === "initials") {
        const short = initials(name), times = (labels.get(short) ?? 0) + 1;
        labels.set(short, times);
        label = times === 1 ? short : `${short} ${times}`;
      }
      person = { id: `p${known.size + 1}`, name: label };
      known.set(userId, person);
    }
    if (names === "initials" && name) {
      if (!spoken.has(name)) spoken.set(name, person.name);
      return person;
    }
    // Each Space may know the person by another name.
    return name ? { id: person.id, name } : person;
  };
  if (names === "initials") {
    for (const { userId, name } of state.directContacts ?? []) of(userId, name);
    for (const { userId, name } of state.spaceProfiles ?? []) if (name) of(userId, name);
  }
  return {
    of,
    quoted: (name) => spoken.get(name) ?? name,
    scrub: (text) => {
      if (names === "full" || !text.includes("@")) return text;
      if (!mentions || mentioned !== spoken.size) {
        mentioned = spoken.size;
        const all = [...spoken.keys()].sort((a, b) => b.length - a.length).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
        mentions = all.length ? new RegExp(`@(${all.join("|")})(?![\\p{L}\\p{N}_])`, "gu") : null;
      }
      return mentions ? text.replace(mentions, (_, name: string) => "@" + spoken.get(name)) : text;
    },
    list: () => [{ id: "me", name: state.profile.name }, ...known.values()],
  };
}
