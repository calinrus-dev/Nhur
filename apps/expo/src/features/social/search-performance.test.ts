import { blocksToText } from "@nhur/blocks";
import { defaultEconomy, emptySocialState, type SocialEntry } from "@nhur/domain";
import { entrySearchFor } from "./search-content";

it("finds visible Smart Block text in a 200-Entry catalogue", () => {
  const state = { ...emptySocialState("viewer"), economy: defaultEconomy() };
  state.blocked = ["blocked"];
  state.entries = Array.from({ length: 200 }, (_, i): SocialEntry => ({
    id: String(i), authorId: i % 10 === 0 ? "blocked" : "artist", authorName: "Artista",
    title: "Cuaderno " + i, art: null, category: "Ilustración", tags: ["arte"],
    spaceId: null, channelId: null, createdAt: "2026-10-21T12:00:00Z",
    unlockPrice: i % 5 === 0 ? 10 : undefined,
    body: blocksToText([
      { id: "text", type: "text", props: { content: i % 2 === 0 ? "Nebulosa violeta" : "Estudio lunar", bold: true }, children: [] },
      { id: "grid", type: "table", props: { rows: [["Capas", "Color"], ["Óleo", "Acrílico"]] }, children: [] },
      { id: "lock", type: "locked", props: { title: "Extras", price: 5 }, children: [
        { id: "hidden", type: "text", props: { content: "Nebulosa secreta" }, children: [] },
      ] },
    ]),
  }));
  const query = "#arte @artista nebulosa";
  const expected = state.entries.filter((_, i) => i % 2 === 0 && i % 5 !== 0).map(e => e.id);
  const makeSearch = () => {
    const prepare = entrySearchFor(state);
    return (term: string) => state.entries.filter(prepare(term)).map(e => e.id);
  };
  const search = makeSearch();
  expect(search(query)).toEqual(expected);
  if (process.env.NHUR_BENCHMARK_SEARCH === "1") {
    const { performance } = jest.requireActual<{ performance: { now(): number } }>("node:perf_hooks");
    for (let i = 0; i < 10; i++) search(query);
    for (const cold of [true, false]) {
      const times = Array.from({ length: 51 }, (_, i) => {
        const term = query.slice(0, query.length - i % 3);
        const start = performance.now();
        (cold ? makeSearch() : search)(term);
        return performance.now() - start;
      }).sort((a, b) => a - b);
      console.info((cold ? "Fresh state" : "Repeated search") + ", 200 Entries / 80 results, p50 " +
        times[25].toFixed(2) + " ms, p95 " + times[48].toFixed(2) + " ms");
    }
  }
});
