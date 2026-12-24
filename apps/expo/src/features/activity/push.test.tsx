import { ok } from "@nhur/core";
import { emptySocialState, markConversation, type SocialMessage, type SocialState } from "@nhur/domain";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { createStore } from "zustand/vanilla";
import { startReading } from "@/features/chat/reading";
import { SocialContextProvider, type SocialActions, type SocialStore } from "@/features/social/social-context";
import { PushHost, pushHref } from "./push";

const mockRouter = { push: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn() }, mockPlace: { pathname: string; id?: string } = { pathname: "/global" };
const mockPhone = { touched: undefined as unknown, askPermission: jest.fn(), clearAllNotices: jest.fn(async () => {}), forgetTouched: jest.fn() };
const mockServer = { registerDevice: jest.fn() };
const mockPrefs: { push: boolean | null } = { push: null };
const mockConfirm = jest.fn(), mockOpenMeasure = jest.fn();
jest.mock("expo-router", () => ({ useNavigationContainerRef: () => ({ getRootState: () => ({ routes: [{ name: "chat" }] }) }), useRouter: () => mockRouter, usePathname: () => mockPlace.pathname, useGlobalSearchParams: () => ({ id: mockPlace.id }) }));
jest.mock("@/ui", () => ({ ...jest.requireActual<object>("@/ui/routes"), confirm: (question: object) => mockConfirm(question), toast: { info: jest.fn(), error: jest.fn() } }));
jest.mock("@/features/governance", () => ({ openMeasure: (id: string) => mockOpenMeasure(id) }));
jest.mock("@/features/social/areas", () => ({ useAreaReady: () => true }));
jest.mock("@/data/push/device", () => ({
  canPush: true, readPermission: async () => "granted", useTouched: () => mockPhone.touched,
  askPermission: () => mockPhone.askPermission(), clearAllNotices: () => mockPhone.clearAllNotices(), forgetTouched: () => mockPhone.forgetTouched(),
}));
jest.mock("@/data/push/registration", () => ({ timeZone: () => "Europe/Madrid", registerDevice: (...args: unknown[]) => mockServer.registerDevice(...args) }));
jest.mock("@/hooks/use-device-prefs", () => ({
  useDevicePrefs: (selector: (prefs: object) => unknown) => selector(mockPrefs),
  useDevicePrefsReady: () => true,
  changeDevicePrefs: (change: (prefs: object) => object) => Object.assign(mockPrefs, change(mockPrefs)),
}));

const say = (extra: Partial<SocialMessage> = {}): SocialMessage =>
  ({ id: "m", channelId: "dm:ana", authorId: "ana", authorName: "Ana", body: "Hola", createdAt: "2026-12-24T10:00:00.000Z", ...extra });
const world = (extra: Partial<SocialState> = {}): SocialState => ({
  ...emptySocialState("me"),
  spaces: [{ id: "s", name: "Faro", description: "", category: "", art: "role", accent: "cyan", rules: [], visibility: "public" }],
  channels: [{ id: "c", spaceId: "s", name: "General", description: "" }],
  memberships: ["s"],
  directContacts: [{ userId: "ana", name: "Ana", canSend: true, hasHistory: true }],
  messages: [say(), say({ id: "n", channelId: "c" })],
  ...extra,
});
const sync = jest.fn(async () => {});
let shown: ReactTestRenderer;
async function start(state = world()) {
  const store = createStore(() => state) as unknown as SocialStore;
  await act(async () => {
    shown = create(
      <SocialContextProvider store={store} pages={createStore(() => ({}))} status={{ demo: false, ready: true, online: true, error: null }} actions={{ sync } as unknown as SocialActions}>
        <PushHost />
      </SocialContextProvider>,
    );
  });
}
/** Opens a conversation, reads it and goes back. */
async function visit(id: string) {
  let leave = () => {};
  await act(async () => { leave = startReading(id); });
  expect(mockConfirm).not.toHaveBeenCalled();
  await act(async () => leave());
}
beforeEach(() => {
  jest.clearAllMocks();
  mockPrefs.push = null;
  mockPhone.touched = undefined;
  Object.assign(mockPlace, { pathname: "/global", id: undefined });
  mockPhone.askPermission.mockResolvedValue("granted");
  mockServer.registerDevice.mockResolvedValue(ok(null));
  mockConfirm.mockResolvedValue(true);
});
afterEach(() => act(() => shown.unmount()));

describe("asking", () => {
  test("waits until someone has written and that has been read", async () => {
    await start();
    expect([mockConfirm, mockPhone.askPermission, mockServer.registerDevice].map((call) => call.mock.calls.length)).toEqual([0, 0, 0]);
    // Nobody speaks to this account in that Channel.
    await visit("c");
    expect(mockConfirm).not.toHaveBeenCalled();
    await visit("dm:ana");
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(mockServer.registerDevice).toHaveBeenCalledWith("me", []);
    expect(mockPrefs.push).toBe(true);
  });
  test("happens once, and without a yes the phone does not ask either", async () => {
    mockConfirm.mockResolvedValue(false);
    await start();
    await visit("dm:ana");
    expect([mockPrefs.push, mockPhone.askPermission.mock.calls.length]).toEqual([false, 0]);
    mockConfirm.mockClear();
    act(() => shown.unmount());
    await start();
    await visit("dm:ana");
    expect(mockConfirm).not.toHaveBeenCalled();
  });
  test("a phone that refuses leaves it off", async () => {
    mockPhone.askPermission.mockResolvedValue("denied");
    await start();
    await visit("dm:ana");
    expect([mockPrefs.push, mockServer.registerDevice.mock.calls.length]).toEqual([false, 0]);
  });
});

test("the server learns what is silenced on this device", async () => {
  mockPrefs.push = true;
  const silent = markConversation(world(), "c", "muted", true);
  await start(silent.ok ? silent.value : world());
  expect(mockServer.registerDevice).toHaveBeenCalledWith("me", ["c"]);
});

describe("touching a push", () => {
  test("opens the message once", async () => {
    mockPhone.touched = { to: "chat", id: "dm:ana", message: "m" };
    await start();
    expect(mockRouter.push.mock.calls).toEqual([["/chat?id=dm%3Aana&message=m"]]);
    expect(mockPhone.forgetTouched).toHaveBeenCalledTimes(1);
    expect(sync).not.toHaveBeenCalled();
  });
  test("asks for what is newer than this copy before going", async () => {
    mockPhone.touched = { to: "chat", id: "group" };
    await start();
    expect([sync.mock.calls.length, mockRouter.push.mock.calls]).toEqual([1, [["/chat?id=group"]]]);
  });
  test("does not open again the chat that is in front", async () => {
    Object.assign(mockPlace, { pathname: "/chat", id: "dm:ana" });
    mockPhone.touched = { to: "chat", id: "dm:ana", message: "m" };
    await start();
    expect([mockRouter.push.mock.calls.length, mockRouter.setParams.mock.calls]).toEqual([0, [[{ message: "m" }]]]);
  });
  test("a measure opens with its reason and its appeal", async () => {
    mockPhone.touched = { to: "measure", id: "x" };
    await start();
    // Notices are one of the five destinations: it goes back to them instead of opening a second copy.
    expect([mockRouter.dismissTo.mock.calls, mockRouter.push.mock.calls.length, mockOpenMeasure.mock.calls]).toEqual([[["/notifications"]], 0, [["x"]]]);
  });
  test("what it does not know goes nowhere", async () => {
    mockPhone.touched = { to: "https://a.es", id: "x" };
    await start();
    expect([mockRouter.push.mock.calls.length, mockPhone.forgetTouched.mock.calls.length]).toEqual([0, 1]);
  });
});
test("the phone keeps nothing about an account that has left", async () => {
  await start();
  expect(mockPhone.clearAllNotices).not.toHaveBeenCalled();
  act(() => shown.unmount());
  expect(mockPhone.clearAllNotices).toHaveBeenCalledTimes(1);
});
test("each one leads to its place", () => {
  expect(pushHref({ to: "entry", id: "e", comment: "k" }, "me")).toBe("/entry?id=e&focus=comments&comment=k");
  expect(pushHref({ to: "wiki", id: "p" }, "me")).toBe("/wiki-page?id=p");
  expect(pushHref({ to: "wall", id: "me", space: "s" }, "me")).toBe("/profile?space=s");
  expect(pushHref({ to: "wall", id: "ana" }, "me")).toBe("/member?user=ana");
});
