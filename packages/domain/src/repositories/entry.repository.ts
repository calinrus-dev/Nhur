import type { Result } from '@nhur/core/result/result';
import type { Failure } from '@nhur/core/errors/failure';
import type { Entry, EntryContext } from '../entities/entry';

/** Contract for Entry persistence. Implementations live in data/. */
export interface EntryRepository {
  getEntries(context: EntryContext, contextId?: string): Promise<Result<Entry[], Failure>>;
  getEntryById(id: string): Promise<Result<Entry, Failure>>;
}
