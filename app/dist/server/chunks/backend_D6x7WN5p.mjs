import { g as getUserFromCookie } from './auth_B8n8cKjm.mjs';

const BACKEND_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');

function sessionUser(request) {
  return getUserFromCookie(request.headers.get('cookie') || '');
}

/** Reenvía una petición al backend Rust usando la sesión guardada del usuario. */
async function backendFetch(user, path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (user?.backendCookie) headers.set('cookie', user.backendCookie);
  return fetch(`${BACKEND_URL}${path}`, { ...options, headers });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function proxy(res) {
  const body = await res.text();
  return new Response(body, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') || 'application/json' },
  });
}

function unauthorized() {
  return json({ ok: false, error: 'unauthorized' }, 401);
}

function backendUnavailable(err) {
  return json({ ok: false, error: 'backend_unavailable', detail: String(err?.message || err) }, 502);
}

export { BACKEND_URL as B, backendUnavailable as a, backendFetch as b, proxy as p, sessionUser as s, unauthorized as u };
