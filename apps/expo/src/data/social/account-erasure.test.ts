import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/auth/supabase.client";
import { clearLocalMedia } from "@/data/media/local-media";
import { eraseRemoteMedia } from "@/data/media/remote-media";
import { openSocialStore } from "./local-store";
import { deleteOwnAccount, finishOtherAccountErasures } from "./account-erasure";

jest.mock("expo-crypto", () => ({ randomUUID: () => "generation" }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  getAllKeys: jest.fn(), getItem: jest.fn(), removeItem: jest.fn(), setItem: jest.fn(),
}));
jest.mock("@/auth/supabase.client", () => ({ supabase: { auth: { getSession: jest.fn() }, rpc: jest.fn() } }));
jest.mock("@/data/media/remote-media", () => ({ eraseRemoteMedia: jest.fn() }));
jest.mock("@/data/media/local-media", () => ({ clearLocalMedia: jest.fn() }));
jest.mock("./local-store", () => ({ openSocialStore: jest.fn() }));

const first = "11111111-1111-4111-8111-111111111111";
const second = "22222222-2222-4222-8222-222222222222";
const client = supabase as unknown as { auth: { getSession: jest.Mock }; rpc: jest.Mock };
const erase = jest.fn(), close = jest.fn();
const header = jest.fn();
beforeEach(() => {
  jest.resetAllMocks();
  client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: first }, access_token: "test" } } });
  client.rpc.mockReturnValue({ setHeader: header });
  (openSocialStore as jest.Mock).mockReturnValue({ erase, close });
});

it("preserves local state after stale authorization and skips RPCs when the account switched", async () => {
  header.mockResolvedValue({ error: { code: "NH401" }, status: 400 });
  expect((await deleteOwnAccount(first)).ok).toBe(false);
  expect((await deleteOwnAccount(second)).ok).toBe(false);
  expect(client.rpc).toHaveBeenCalledTimes(1);
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  expect(openSocialStore).not.toHaveBeenCalled();
});
it("binds both requests to the same JWT and clears only the confirmed account", async () => {
  header.mockResolvedValue({ error: null, status: 200 });
  expect((await deleteOwnAccount(first)).ok).toBe(true);
  expect(client.rpc.mock.calls.map(([, args]) => args)).toEqual([
    { expected_account: first, confirmed: false }, { expected_account: first, confirmed: true },
  ]);
  expect(header.mock.calls).toEqual([["Authorization", "Bearer test"], ["Authorization", "Bearer test"]]);
  expect(openSocialStore).toHaveBeenCalledWith(first, expect.objectContaining({ ownerId: first }));
  expect(erase).toHaveBeenCalledTimes(1);
  expect(clearLocalMedia).toHaveBeenCalledWith(first);
  expect(AsyncStorage.removeItem).toHaveBeenCalledWith("nhur.erase-account." + first);
});
it("deletes the remote files after the authorization and stops when they cannot go", async () => {
  const steps: string[] = [];
  client.rpc.mockImplementation((_name, { confirmed }) => {
    steps.push(confirmed ? "delete" : "check");
    return { setHeader: async () => ({ error: null, status: 200 }) };
  });
  jest.mocked(eraseRemoteMedia).mockImplementation(async (owner) => void steps.push("files " + owner));
  expect((await deleteOwnAccount(first)).ok).toBe(true);
  expect(steps).toEqual(["check", "files " + first, "delete"]);
  steps.length = 0;
  jest.mocked(AsyncStorage.setItem).mockClear();
  jest.mocked(eraseRemoteMedia).mockRejectedValue(new Error("offline"));
  expect((await deleteOwnAccount(first)).ok).toBe(false);
  expect(steps).toEqual(["check"]);
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
});
it("keeps a device erasure retry after an uncertain response and never wipes another new session", async () => {
  header.mockResolvedValueOnce({ error: null }).mockRejectedValueOnce(new Error("offline"));
  expect((await deleteOwnAccount(first)).ok).toBe(false);
  expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
  jest.mocked(AsyncStorage.getAllKeys).mockResolvedValue(["nhur.erase-account." + first, "other.key"]);
  jest.mocked(AsyncStorage.getItem).mockResolvedValue("requested");
  await finishOtherAccountErasures(second);
  expect(clearLocalMedia).toHaveBeenCalledWith(first);
  expect(clearLocalMedia).not.toHaveBeenCalledWith(second);
});
