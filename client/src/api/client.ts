import type { ApplicationError } from "@api/types";

import { ApiError, NetworkError, SessionClosedError } from "./errors";
import { closeSession, isSessionClosed } from "./session";

/** The API's path on Comal's own origin. */
export const API_PATH = "/api";

export type Envelope<T> = { data: T };
export type Saved<T, W> = { data: T; warnings: W[] };

export async function send(path: string, options?: RequestInit) {
  // Yield first, so a request dropped at once, as React's development double mount
  // does, is never sent.
  await Promise.resolve();
  options?.signal?.throwIfAborted();
  if (isSessionClosed()) throw new SessionClosedError();
  const response = await fetchApi(path, options);
  if (response.status === 401) closeSession();
  return response;
}

export async function parse<T>(response: Response): Promise<T> {
  const body = await readBody<T>(response);
  // The session closed while this response was arriving, so its data is gone too.
  if (isSessionClosed()) throw new SessionClosedError();
  return body;
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const body = await parse<Envelope<T> | undefined>(await send(path, options));
  return body?.data as T;
}

/** Sends a request that also works once the session is closed. */
export async function requestWithoutSession<T>(path: string, options?: RequestInit): Promise<T> {
  const body = await readBody<Envelope<T>>(await fetchApi(path, options));
  return body.data;
}

export async function requestWithWarnings<T, W>(path: string, options: RequestInit) {
  const body = await parse<Saved<T, W>>(await send(path, options));
  return { data: body.data, warnings: body.warnings ?? [] };
}

export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

async function fetchApi(path: string, options?: RequestInit) {
  const headers = new Headers(options?.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${API_PATH}${path}`, { ...options, headers }).catch(
    (error: unknown) => {
      if (options?.signal?.aborted) throw error;
      throw new NetworkError();
    },
  );
  options?.signal?.throwIfAborted();
  return response;
}

async function readBody<T>(response: Response): Promise<T> {
  const body = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) {
    const error: Partial<ApplicationError> | undefined = body?.error;
    throw new ApiError(
      response.status,
      typeof error?.code === "string" ? error.code : "unknown",
      error?.fields ?? {},
      error?.details ?? {},
    );
  }
  return body as T;
}
