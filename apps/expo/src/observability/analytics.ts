/**
 * Analytics — thin, privacy-first event tracking facade.
 * Disabled unless EXPO_PUBLIC_ENABLE_ANALYTICS=true. Skeleton: events are
 * logged in development; wire a real provider (e.g. PostHog, Amplitude) here.
 */
import { logger } from '@nhur/core/logging/logger';

const ANALYTICS_ENABLED = process.env.EXPO_PUBLIC_ENABLE_ANALYTICS === 'true';

export interface AnalyticsEvent {
  name: string;
  properties?: Record<string, unknown>;
}

/** Track a product event. No-op when analytics are disabled. */
export function trackEvent(event: AnalyticsEvent): void {
  if (!ANALYTICS_ENABLED) return;
  logger.info('analytics event', { name: event.name, ...event.properties });
}

/** Identify the current user for analytics. No-op when disabled. */
export function identifyUser(userId: string): void {
  if (!ANALYTICS_ENABLED) return;
  logger.info('analytics identify', { userId });
}
