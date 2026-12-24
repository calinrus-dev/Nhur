/**
 * Result<T, E> — discriminated union for explicit error handling.
 * Mirrors the Result pattern used across the Glow Flutter monorepo (glow_core).
 * Never throw for expected failures; return a Result instead.
 */

export type Result<T, E = Error> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

/** Wrap a success value. */
export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

/** Wrap a failure. */
export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

/** Type guard: narrows to the success branch. */
export function isOk<T, E>(result: Result<T, E>): result is { ok: true; value: T } {
  return result.ok;
}

/** Type guard: narrows to the failure branch. */
export function isErr<T, E>(result: Result<T, E>): result is { ok: false; error: E } {
  return !result.ok;
}
