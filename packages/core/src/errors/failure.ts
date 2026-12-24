/**
 * Failure hierarchy — typed, expected errors for the Result pattern.
 * Mirrors glow_core's failure taxonomy in the Flutter monorepo.
 */

export abstract class Failure extends Error {
  /** Stable machine-readable code for telemetry and UI mapping. */
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Input failed validation before reaching any business logic. */
export class ValidationFailure extends Failure {
  readonly code = 'VALIDATION_FAILURE';
}

/** A domain business rule was violated. */
export class BusinessRuleFailure extends Failure {
  readonly code = 'BUSINESS_RULE_FAILURE';
}

/** The remote server returned an error. */
export class ServerFailure extends Failure {
  readonly code = 'SERVER_FAILURE';
}

/** Network unreachable or request timed out. */
export class NetworkFailure extends Failure {
  readonly code = 'NETWORK_FAILURE';
}

/** Local cache / database operation failed. */
export class CacheFailure extends Failure {
  readonly code = 'CACHE_FAILURE';
}

/** Authentication or authorization failed. */
export class AuthFailure extends Failure {
  readonly code = 'AUTH_FAILURE';
}
