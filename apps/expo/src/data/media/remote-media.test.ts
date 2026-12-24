import { supabase } from "@/auth/supabase.client";
import { eraseRemoteMedia, readyRemoteMedia, resolveRemoteMedia } from "./remote-media";

jest.mock("expo-crypto", () => ({ randomUUID: () => "id" }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));
const mockFiles = { list: jest.fn(), remove: jest.fn(), createSignedUrls: jest.fn() };
jest.mock("@/auth/supabase.client", () => ({
  supabase: { rpc: jest.fn(), auth: { onAuthStateChange: jest.fn() }, storage: { from: () => mockFiles } },
}));
const rpc = supabase.rpc as unknown as jest.Mock;
const id = "11111111-1111-4111-8111-111111111111";
beforeEach(() => jest.resetAllMocks());
afterEach(() => jest.useRealTimers());

it("signs a file once and renews its link before it ends", async () => {
  jest.useFakeTimers();
  rpc.mockResolvedValue({ data: { [id]: `ana/${id}` } });
  let turn = 0;
  mockFiles.createSignedUrls.mockImplementation(async () => ({ data: [{ path: `ana/${id}`, signedUrl: `https://files/${++turn}` }] }));
  const resolve = async () => {
    const link = resolveRemoteMedia(`media:${id}`);
    await jest.advanceTimersByTimeAsync(1);
    return link;
  };
  expect(await resolve()).toBe("https://files/1");
  expect(await resolve()).toBe("https://files/1");
  await jest.advanceTimersByTimeAsync(51 * 60_000);
  expect(readyRemoteMedia(`media:${id}`)).toBe("https://files/1");
  expect(await resolve()).toBe("https://files/2");
  await jest.advanceTimersByTimeAsync(3 * 3_600_000);
  expect(readyRemoteMedia(`media:${id}`)).toBeNull();
});
it("empties the folder of the account page by page and never insists when nothing goes", async () => {
  mockFiles.list
    .mockResolvedValueOnce({ data: [{ name: "a" }, { name: "b" }] })
    .mockResolvedValueOnce({ data: [{ name: "c" }] })
    .mockResolvedValueOnce({ data: [] });
  mockFiles.remove.mockResolvedValue({ data: [{}] });
  await eraseRemoteMedia("ana");
  expect(mockFiles.remove.mock.calls).toEqual([[["ana/a", "ana/b"]], [["ana/c"]]]);
  mockFiles.list.mockResolvedValue({ data: [{ name: "a" }] });
  mockFiles.remove.mockResolvedValue({ data: [] });
  await expect(eraseRemoteMedia("ana")).rejects.toThrow();
});
