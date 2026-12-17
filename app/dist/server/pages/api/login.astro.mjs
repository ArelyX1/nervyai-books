import { a as getClientIp, c as checkLoginLimit, v as verifyBackendUser, b as clearLoginFailures, m as makeSessionCookie, r as recordLoginFailure } from '../../chunks/auth_BbvgtnZ-.mjs';
export { renderers } from '../../renderers.mjs';

async function POST({ request }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  const username = String(body?.username || '').trim();
  const password = String(body?.password || '');
  if (!username || !password) {
    return json({ ok: false, error: 'missing_credentials' }, 400);
  }

  const ip = getClientIp(request);
  const limit = checkLoginLimit(ip, username);
  if (!limit.ok) {
    return json({
      ok: false,
      error: 'cooldown',
      retryAfterMs: limit.retryAfterMs || 0,
      remaining: 0,
    }, 429);
  }

  const result = await verifyBackendUser(username, password);
  if (result?.ok) {
    clearLoginFailures(ip, username);
    return new Response(JSON.stringify({ ok: true, user: { username } }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': makeSessionCookie(username, request, result.backendCookie),
      },
    });
  }

  const fail = recordLoginFailure(ip, username);
  const status = fail.blocked ? 429 : 401;
  return json({
    ok: false,
    error: fail.blocked ? 'cooldown' : 'invalid_credentials',
    remaining: fail.remaining,
    retryAfterMs: fail.retryAfterMs || 0,
    detail: result?.error,
  }, status);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
