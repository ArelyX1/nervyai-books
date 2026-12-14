import { getUserFromCookie } from './auth.js';

export const BACKEND_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');

export function sessionUser(request) {
  return getUserFromCookie(request.headers.get('cookie') || '');
}

/** Reenvía una petición al backend Rust usando la sesión guardada del usuario. */
export async function backendFetch(user, path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (user?.backendCookie) headers.set('cookie', user.backendCookie);
  return fetch(`${BACKEND_URL}${path}`, { ...options, headers });
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function proxy(res) {
  const body = await res.text();
  return new Response(body, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') || 'application/json' },
  });
}

export function unauthorized() {
  return json({ ok: false, error: 'unauthorized' }, 401);
}

export function backendUnavailable(err) {
  return json({ ok: false, error: 'backend_unavailable', detail: String(err?.message || err) }, 502);
}
