import { g as getUserFromCookie } from '../../chunks/auth_B8n8cKjm.mjs';
import { m as makeDir } from '../../chunks/books_DZBSS2Vz.mjs';
import { b as broadcast } from '../../chunks/events_DNgYMBkJ.mjs';
export { renderers } from '../../renderers.mjs';

async function POST({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad_request' }, 400); }
  const parent = String(body?.path || '');
  const name = String(body?.name || '').trim();
  if (!name) return json({ ok: false, error: 'missing_name' }, 400);
  try {
    const res = makeDir(parent, name);
    broadcast('refresh', { reason: 'mkdir', path: parent });
    return json({ ok: true, ...res });
  } catch (e) {
    return json({ ok: false, error: e.message || 'mkdir_failed' }, 400);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
