import type { ApplicationError } from "@api/types";

export type FieldErrors = NonNullable<ApplicationError["fields"]>;
export type FieldError = FieldErrors[string][number];

/** A response with an `error` body, or a status without one (`code` is then `unknown`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields: FieldErrors = {},
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = "ApiError";
  }
}

/** The request never reached the API or its response never arrived. */
export class NetworkError extends Error {
  constructor() {
    super("network_error");
    this.name = "NetworkError";
  }
}

/** The request could not obtain a token for the active session. */
export class AccessTokenError extends Error {
  constructor(readonly cause?: unknown) {
    super("access_token_unavailable");
    this.name = "AccessTokenError";
  }
}

export function isApiError(error: unknown, ...codes: string[]): error is ApiError {
  return error instanceof ApiError && (!codes.length || codes.includes(error.code));
}

/** The meals that made the API refuse a write, such as `ingredient_in_use`. */
export function refusedMealIds(error: unknown): string[] {
  const ids = error instanceof ApiError ? error.details.meal_ids : undefined;
  return Array.isArray(ids) ? ids.map(String) : [];
}

export function isAuthenticationError(error: unknown) {
  return (
    error instanceof AccessTokenError ||
    (error instanceof ApiError &&
      (error.status === 401 || error.code === "authentication_unavailable"))
  );
}
