import { supabase } from '@/auth/supabase.client';
import { loadReportQueue, reviewEntry, reviewReport } from './moderation';

jest.mock('@/auth/supabase.client', () => ({
  supabase: { auth: { getSession: jest.fn() }, rpc: jest.fn() },
}));

const sdk = supabase as unknown as {
  auth: { getSession: jest.Mock };
  rpc: jest.Mock;
};
const respond = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  sdk.auth.getSession.mockResolvedValue({
    data: { session: { user: { id: 'owner' }, access_token: 'session-token' } }, error: null,
  });
  sdk.rpc.mockReturnValue({ setHeader: respond });
});

it('keeps queues private when the server returns no moderation grant', async () => {
  respond.mockResolvedValue({ data: null, error: null });
  expect(await loadReportQueue('owner', 'space')).toEqual({ ok: true, value: null });
  expect(sdk.rpc).toHaveBeenCalledWith('nhur_report_queue', { space_key: 'space' });
  expect(respond).toHaveBeenCalledWith('Authorization', 'Bearer session-token');
});

it('rejects incomplete queue rows before they reach the review interface', async () => {
  respond.mockResolvedValue({ data: { open: [{ id: 'report' }], history: [] }, error: null });
  expect((await loadReportQueue('owner', 'space')).ok).toBe(false);
});

it('refuses to send a decision after an account switch', async () => {
  expect((await reviewReport('another-account', 'report', 'hide', 'Motivo')).ok).toBe(false);
  expect(sdk.rpc).not.toHaveBeenCalled();
});

it('submits the decision and explains conflicting concurrent reviews', async () => {
  respond.mockResolvedValue({ data: null, error: { code: '55000' } });
  const result = await reviewReport('owner', 'report', 'dismiss', 'Revisado');
  expect(sdk.rpc).toHaveBeenCalledWith('nhur_review_report', {
    report_key: 'report', decision: 'dismiss', review_note: 'Revisado',
  });
  expect(!result.ok && result.error.message).toMatch(/ya revisó/);
});

it('sends the decision about a waiting Entry and explains a refusal', async () => {
  respond.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: null, error: { code: '42501' } });
  expect((await reviewEntry('owner', 'entry', true)).ok).toBe(true);
  expect(sdk.rpc).toHaveBeenCalledWith('nhur_review_entry', { entry_key: 'entry', approve: true });
  const refused = await reviewEntry('owner', 'entry', false);
  expect(!refused.ok && refused.error.message).toMatch(/Entrada/);
});
