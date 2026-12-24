import { act, create } from "react-test-renderer";
import { useRouter } from "./use-router";

const mockExpo = { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() };
let mockTop = "(tabs)";
const mockState = { memberships: ["mine"] };
jest.mock("expo-router", () => ({
  useRouter: () => mockExpo,
  useNavigationContainerRef: () => ({ getRootState: () => ({ index: 0, routes: [{ name: "__root", state: { index: 1, routes: [{ name: "(tabs)" }, { name: mockTop }] } }] }) }),
}));
jest.mock("@/features/social/social-context", () => ({ useSocialStore: () => ({ getState: () => mockState }) }));

async function push(href: string) {
  let router!: ReturnType<typeof useRouter>;
  function Reader() {
    router = useRouter();
    return null;
  }
  await act(async () => void create(<Reader />));
  router.push(href as never);
  return Object.entries(mockExpo).flatMap(([name, call]) => call.mock.calls.map(([to]) => `${name} ${to}`));
}
beforeEach(() => jest.clearAllMocks());

it("changes of destination when they are in front", async () => {
  mockTop = "(tabs)";
  expect(await push("/explore")).toEqual(["navigate /explore"]);
  jest.clearAllMocks();
  expect(await push("/space?space=mine")).toEqual(["navigate /global?space=mine"]);
});
it("goes back to a destination from what is open over it", async () => {
  mockTop = "chat";
  expect(await push("/space?space=mine")).toEqual(["dismissTo /global?space=mine"]);
});
it("opens the rest on top", async () => {
  expect(await push("/space?space=other")).toEqual(["push /space?space=other"]);
});
