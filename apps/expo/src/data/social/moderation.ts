import { err, ok, NetworkFailure, ServerFailure, type Failure, type Result } from '@nhur/core';
import { supabase } from '@/auth/supabase.client';

export type ReviewOutcome = 'dismiss' | 'hide';

export interface OpenReport {
  id: string;
  reason: string;
  createdAt: string;
  title: string;
  body: string;
  authorName: string;
  spaceName: string | null;
  hidden: boolean;
}

interface ReviewRecord {
  id: string;
  outcome: ReviewOutcome;
  note: string;
  decidedAt: string;
  title: string | null;
}

export interface ReportQueue {
  open: OpenReport[];
  history: ReviewRecord[];
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const textOrNull = (value: unknown) => typeof value === 'string' || value === null;
const isDate = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));

function isOpenReport(value: unknown): value is OpenReport {
  return record(value) && typeof value.id === 'string' && typeof value.reason === 'string'
    && typeof value.title === 'string' && typeof value.body === 'string'
    && typeof value.authorName === 'string' && textOrNull(value.spaceName)
    && typeof value.hidden === 'boolean' && isDate(value.createdAt);
}

function isReview(value: unknown): value is ReviewRecord {
  return record(value) && typeof value.id === 'string' && typeof value.note === 'string'
    && (value.outcome === 'dismiss' || value.outcome === 'hide')
    && textOrNull(value.title) && isDate(value.decidedAt);
}

const reportDenied = 'El reporte ya no está disponible para tu cuenta.';
async function request(
  ownerId: string, name: string, args?: Record<string, string | boolean>, denied = reportDenied,
): Promise<Result<unknown, Failure>> {
  try {
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || session?.user.id !== ownerId)
      return err(new ServerFailure('La sesión ha cambiado. Vuelve a entrar.'));
    const { data, error } = await supabase.rpc(name, args)
      .setHeader('Authorization', 'Bearer ' + session.access_token);
    if (!error) return ok(data);
    if (error.code === '42501') return err(new ServerFailure(denied));
    if (error.code === '55000') return err(new ServerFailure('Alguien ya revisó el reporte. Actualiza la cola.'));
    if (error.code === '22023') return err(new ServerFailure('Escribe un motivo de entre 1 y 500 caracteres.'));
    return err(new ServerFailure('No se pudo confirmar la operación. Revisa la conexión y actualiza la cola.'));
  } catch {
    return err(new NetworkFailure('Sin conexión con la cola de moderación.'));
  }
}

export async function loadReportQueue(ownerId: string, spaceId: string): Promise<Result<ReportQueue | null, Failure>> {
  const result = await request(ownerId, 'nhur_report_queue', { space_key: spaceId });
  if (!result.ok) return result;
  const value = result.value;
  if (value === null) return ok(null);
  if (record(value) && Array.isArray(value.open) && value.open.length <= 20 && value.open.every(isOpenReport)
    && Array.isArray(value.history) && value.history.length <= 10 && value.history.every(isReview))
    return ok({ open: value.open, history: value.history });
  return err(new ServerFailure('El servidor devolvió una cola de moderación incompatible.'));
}

export async function reviewReport(ownerId: string, id: string, outcome: ReviewOutcome, note: string) {
  return request(ownerId, 'nhur_review_report', { report_key: id, decision: outcome, review_note: note });
}

/** Publishes or hides an Entry that waits because its Space reviews before publishing. */
export async function reviewEntry(ownerId: string, id: string, approve: boolean) {
  return request(ownerId, 'nhur_review_entry', { entry_key: id, approve }, 'Esta Entrada ya no está disponible o no puedes revisarla.');
}
