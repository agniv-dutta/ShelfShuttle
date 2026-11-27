import type { ApiError, User } from './types';

const env = import.meta.env as ImportMetaEnv & {
  REACT_APP_API_BASE_URL?: string;
  API_BASE_URL?: string;
};

export const API_BASE_URL = (
  env.VITE_API_BASE_URL ||
  env.REACT_APP_API_BASE_URL ||
  env.API_BASE_URL ||
  'http://127.0.0.1:8000'
).replace(/\/$/, '');

export interface AuthResult {
  access: string;
  refresh: string;
  user: User;
}

let onUnauthorized: (() => void) | undefined;
export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler;
}

export async function loginRequest(username: string, password: string): Promise<AuthResult> {
  const response = await fetch(`${API_BASE_URL}/api/auth/login/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const body: unknown = await response.json().catch(() => ({}));
  if (!response.ok) throw makeApiError(response.status, body);
  return body as AuthResult;
}

function makeApiError(status: number, body: unknown): ApiError {
  const parsed = body as {
    error?: { code?: string; message?: string; fields?: Record<string, string[]> };
    detail?: string;
  };
  const error = new Error(parsed.error?.message || parsed.detail || `Request failed (${status})`) as ApiError;
  error.status = status;
  error.code = parsed.error?.code;
  error.fields = parsed.error?.fields;
  return error;
}

async function refreshAccess(): Promise<string | null> {
  const refresh = sessionStorage.getItem('shelfshuttle.refresh');
  if (!refresh) return null;
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    });
    if (!response.ok) return null;
    const result = (await response.json()) as { access: string };
    sessionStorage.setItem('shelfshuttle.access', result.access);
    return result.access;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const send = async (token: string | null): Promise<Response> => {
    const headers = new Headers(options.headers);
    if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  };
  let token = sessionStorage.getItem('shelfshuttle.access');
  let response = await send(token);
  if (response.status === 401 && sessionStorage.getItem('shelfshuttle.refresh')) {
    token = await refreshAccess();
    response = token ? await send(token) : response;
  }
  if (response.status === 401) onUnauthorized?.();
  const data: unknown = response.status === 204 ? undefined : await response.json().catch(() => ({}));
  if (!response.ok) throw makeApiError(response.status, data);
  return data as T;
}

export function saveAuth(result: AuthResult): void {
  // sessionStorage survives reloads but is scoped to this tab; avoid persistent shared-device sessions.
  sessionStorage.setItem('shelfshuttle.access', result.access);
  sessionStorage.setItem('shelfshuttle.refresh', result.refresh);
  sessionStorage.setItem('shelfshuttle.user', JSON.stringify(result.user));
}

export function clearAuth(): void {
  sessionStorage.removeItem('shelfshuttle.access');
  sessionStorage.removeItem('shelfshuttle.refresh');
  sessionStorage.removeItem('shelfshuttle.user');
}
