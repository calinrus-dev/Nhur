import { supabase } from "@/auth/supabase.client";
import { issueInvitation, listInvitations, redeemSpaceCode } from "./invitations";

jest.mock("@/auth/supabase.client", () => ({ supabase: { auth: { getSession: jest.fn() }, rpc: jest.fn() } }));
const client = supabase as unknown as { auth: { getSession: jest.Mock }; rpc: jest.Mock };
const send = jest.fn();
const id = "12345678-1234-4123-8123-123456789012";
const code = "a".repeat(64);
beforeEach(() => {
  jest.resetAllMocks();
  client.rpc.mockReturnValue({ setHeader: send });
  client.auth.getSession.mockResolvedValue({ data: { session: { user: { id }, access_token: "test-session" } } });
});

it("redeems a normalized code under the initiating account and refuses an account switch", async () => {
  send.mockResolvedValue({ data: "space-id", error: null });
  expect(await redeemSpaceCode(id, " " + code.toUpperCase() + " ")).toEqual({ ok: true, value: "space-id" });
  expect(client.rpc).toHaveBeenCalledWith("nhur_redeem_invitation", { invite_code: code });
  expect(send).toHaveBeenCalledWith("Authorization", "Bearer test-session");
  expect((await redeemSpaceCode("other", code)).ok).toBe(false);
  expect((await redeemSpaceCode(id, "short")).ok).toBe(false);
  expect(client.rpc).toHaveBeenCalledTimes(1);
});

it("rejects malformed server responses before presenting the issued code or owner list", async () => {
  send.mockResolvedValueOnce({ data: { id, code: "partial" }, error: null });
  expect((await issueInvitation(id, "space", 1, 1)).ok).toBe(false);
  send.mockResolvedValueOnce({ data: [{ id, uses: 3, maxUses: 1 }], error: null });
  expect((await listInvitations(id, "space")).ok).toBe(false);
});
