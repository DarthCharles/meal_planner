import type { ApplicationError } from "@api/types";

import { AccessTokenError, ApiError, NetworkError } from "./errors";
import {
  accessToken,
  activeSession,
  checkSession,
  getSessionBlock,
  renewAccessToken,
  requireAccount,
  requireSignIn,
  type Session,
  tokenForRequest,
} from "./session";

export const API_URL = (
  import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://127.0.0.1:3000" : "")
).replace(/\/+$/, "");

export type Envelope<T> = { data: T };
export type Saved<T, W> = { data: T; warnings: W[] };

export async function send(path: string, options?: RequestInit) {
  const session = activeSession();
  if (!session) throw new AccessTokenError();
  const signal = options?.signal;
  checkSession(session, signal);

  const sdkToken = await (session.renewal ?? accessToken(session));
  const { token, renewalAtSend } = tokenForRequest(session, sdkToken);

  const response = await sendWithToken(session, path, token, options);
  signal?.throwIfAborted();
  if (response.status !== 401 || getSessionBlock()) return response;

  const isRead = (options?.method ?? "GET").toUpperCase() === "GET";
  if (!isRead) {
    await renewAccessToken(session, token, renewalAtSend).catch(() => undefined);
    return response;
  }

  const renewed = await renewAccessToken(session, token, renewalAtSend);
  const replay = await sendWithToken(session, path, renewed, options);
  if (replay.status === 401 && session === activeSession()) requireSignIn();
  return replay;
}

async function sendWithToken(session: Session, path: string, token: string, options?: RequestInit) {
  checkSession(session, options?.signal);
  const headers = new Headers(options?.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  }).catch((error: unknown) => {
    if (options?.signal?.aborted) throw error;
    throw new NetworkError();
  });
  if (response.status === 403) {
    const body = await response
      .clone()
      .json()
      .catch(() => undefined);
    if (body?.error?.code === "account_required") requireAccount();
  }
  return response;
}

export async function parse<T>(response: Response): Promise<T> {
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
  if (getSessionBlock()) throw new AccessTokenError();
  return body as T;
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const body = await parse<Envelope<T> | undefined>(await send(path, options));
  return body?.data as T;
}

export async function requestWithWarnings<T, W>(path: string, options: RequestInit) {
  const body = await parse<Saved<T, W>>(await send(path, options));
  return { data: body.data, warnings: body.warnings ?? [] };
}

export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});
