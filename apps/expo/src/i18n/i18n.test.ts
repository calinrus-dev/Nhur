import { catalogs, formatFor, languages, type Language } from ".";

/** Every text with the way to it. Functions are asked with one and with several. */
function texts(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (typeof node === "function") return [1, 2].flatMap((count) => texts((node as (...values: unknown[]) => unknown)(count, count), `${path}(${count})`));
  return Object.entries(node as object).flatMap(([key, value]) => texts(value, path ? `${path}.${key}` : key));
}
const codes = Object.keys(languages) as Language[];

it("leaves no text empty in any language", () => {
  for (const code of codes) expect(texts(catalogs[code]).filter(([, text]) => !text.trim())).toEqual([]);
});
it("has lists of the same length in every language", () => {
  for (const code of codes) {
    expect(catalogs[code].settings.help.answers).toHaveLength(catalogs.es.settings.help.answers.length);
    expect(catalogs[code].shell.status.ideas.map(([symbol]) => symbol)).toEqual(catalogs.es.shell.status.ideas.map(([symbol]) => symbol));
  }
});
it("leaves no Spanish in the English texts", () => {
  // Each language is called by its own name.
  const own = Object.values(languages).map(({ name }) => name as string);
  expect(texts(catalogs.en).filter(([, text]) => /[¿¡áéíóúñ]/i.test(text) && !own.includes(text))).toEqual([]);
});
it("counts one and several", () => {
  expect([1, 2].map(catalogs.es.account.outbox.attempts)).toEqual(["1 intento", "2 intentos"]);
  expect([1, 2].map(catalogs.en.account.outbox.attempts)).toEqual(["1 attempt", "2 attempts"]);
});
it("says how long ago in the language of the person", () => {
  const now = Date.parse("2026-12-24T12:00:00Z"), ago = (code: Language, minutes: number) => formatFor(code).ago(new Date(now - minutes * 60_000).toISOString(), now);
  expect([0, 5, 180, 2880].map((minutes) => ago("es", minutes))).toEqual(["Ahora", "Hace 5 min", "Hace 3 h", "Hace 2 d"]);
  expect([0, 5, 180, 2880].map((minutes) => ago("en", minutes))).toEqual(["Just now", "5 min ago", "3 h ago", "2 d ago"]);
});
