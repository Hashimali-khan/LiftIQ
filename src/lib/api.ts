import { supabase } from './supabase';

const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '');

/** AI routes may retry on the server, so they need longer than normal requests. */
export const AI_TIMEOUT_MS = 100_000;

export class ApiError extends Error {
  readonly status: number; // 0 = no response (offline, timeout)
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
}

async function send(path: string, token: string, options: RequestOptions): Promise<Response> {
  const { method = 'GET', body, timeoutMs = 20_000 } = options;
  try {
    return await fetch(`${API_BASE}/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new ApiError(0, 'timeout', 'The request took too long. Please try again.');
    }
    throw new ApiError(0, 'network_error', 'Could not reach the server. Check your connection.');
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const data = (await response.json().catch(() => null)) as {
    error?: { code?: string; message?: string };
  } | null;
  return new ApiError(
    response.status,
    data?.error?.code ?? 'http_error',
    data?.error?.message ?? 'The service is unavailable. Please try again.'
  );
}

async function request(path: string, options: RequestOptions): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new ApiError(401, 'unauthorized', 'Please sign in again.');

  let response = await send(path, data.session.access_token, options);
  if (response.status === 401) {
    // The token may have just expired: refresh it and retry once.
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.data.session) {
      response = await send(path, refreshed.data.session.access_token, options);
    }
  }
  if (!response.ok) throw await toApiError(response);
  return response;
}

/** Calls FastAPI as the signed-in user, e.g. api('/coach/chat', { method: 'POST', body }). */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await request(path, options);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Downloads a file that needs the user's token, so it cannot be a plain link. */
export async function apiBlob(path: string): Promise<Blob> {
  return (await request(path, { timeoutMs: 60_000 })).blob();
}
