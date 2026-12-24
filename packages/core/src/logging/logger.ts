/**
 * Logger abstraction — swap implementations (console, Sentry, remote)
 * without touching call sites.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}

/** Default logger writing to the Metro/console output. */
export class ConsoleLogger implements Logger {
  private write(level: LogLevel, message: string, context?: Record<string, unknown>): void {
    const line = `[Nhur:${level}] ${message}`;

    const fn = console[level === 'debug' ? 'log' : level].bind(console);
    if (context) fn(line, context);
    else fn(line);
  }

  debug(message: string, context?: Record<string, unknown>): void {
    this.write('debug', message, context);
  }
  info(message: string, context?: Record<string, unknown>): void {
    this.write('info', message, context);
  }
  warn(message: string, context?: Record<string, unknown>): void {
    this.write('warn', message, context);
  }
  error(message: string, context?: Record<string, unknown>): void {
    this.write('error', message, context);
  }
}

/** Shared default instance; replace at app bootstrap if needed. */
export const logger: Logger = new ConsoleLogger();
