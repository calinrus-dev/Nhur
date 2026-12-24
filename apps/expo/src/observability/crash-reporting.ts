/**
 * Crash reporting — placeholder for Sentry integration.
 * Disabled by default; set EXPO_PUBLIC_SENTRY_DSN and
 * EXPO_PUBLIC_ENABLE_CRASH_REPORTING=true to activate.
 */
import { logger } from '@nhur/core/logging/logger';

const CRASH_REPORTING_ENABLED =
  process.env.EXPO_PUBLIC_ENABLE_CRASH_REPORTING === 'true' &&
  Boolean(process.env.EXPO_PUBLIC_SENTRY_DSN);

/** Initialize the crash reporting SDK. Call once at app bootstrap. */
export function initCrashReporting(): void {
  if (!CRASH_REPORTING_ENABLED) {
    logger.info('Crash reporting disabled (no DSN or flag off)');
    return;
  }
  // TODO: integrate sentry-expo here when a DSN is configured.
  logger.info('Crash reporting enabled');
}

/** Capture an unexpected error. Safe to call even when disabled. */
export function captureException(error: unknown, context?: Record<string, unknown>): void {
  if (!CRASH_REPORTING_ENABLED) {
    logger.error('Uncaught error', { error: String(error), ...context });
    return;
  }
  // TODO: forward to Sentry.
}
