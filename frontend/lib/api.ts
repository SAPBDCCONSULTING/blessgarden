'use client';

/**
 * Thin fetch client for the BlockCircle API. All requests are authenticated
 * via the httpOnly session cookie (credentials: include). Server responses
 * use a consistent { data, error } envelope.
 */

const BASE = process.env.NEXT_PUBLIC_API_URL ?? '';

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function parseJson(text: string): unknown {
  if (!text) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const isForm = init?.body instanceof FormData;
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
    credentials: 'include',
  });

  const text = await res.text();
  const contentType = res.headers.get('content-type') ?? '';
  const body = parseJson(text);

  // HTML (or other non-JSON) 200s happen when /api is swallowed by the Next
  // catch-all instead of Nest — treat as failure so auth never gets `{}`.
  if (body === null || (res.ok && text && !contentType.includes('application/json') && !contentType.includes('+json'))) {
    throw new ApiError(
      'INVALID_RESPONSE',
      'API returned a non-JSON response. The backend route is misconfigured.',
      res.status || 502,
    );
  }

  if (!res.ok) {
    const err = (body as { error?: { code?: string; message?: string; details?: unknown } })?.error;
    throw new ApiError(err?.code ?? 'HTTP_' + res.status, err?.message ?? 'Something went wrong.', res.status, err?.details);
  }

  return ((body as { data?: T })?.data ?? body) as T;
}

export function post<T = unknown>(path: string, data?: unknown): Promise<T> {
  return api<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) });
}

export function put<T = unknown>(path: string, data?: unknown): Promise<T> {
  return api<T>(path, { method: 'PUT', body: data === undefined ? undefined : JSON.stringify(data) });
}

export function patch<T = unknown>(path: string, data?: unknown): Promise<T> {
  return api<T>(path, { method: 'PATCH', body: data === undefined ? undefined : JSON.stringify(data) });
}

export function del<T = unknown>(path: string): Promise<T> {
  return api<T>(path, { method: 'DELETE' });
}

export async function upload<T = unknown>(path: string, file: File, field = 'file'): Promise<T> {
  const form = new FormData();
  form.append(field, file);
  return api<T>(path, { method: 'POST', body: form });
}

export function fileUrl(id: string): string {
  return `${BASE}/api/v1/files/${id}`;
}

export function thumbUrl(id: string): string {
  return `${BASE}/api/v1/files/${id}/thumb`;
}
