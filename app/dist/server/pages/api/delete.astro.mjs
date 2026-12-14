import fs from 'node:fs';
import { s as safeJoin } from '../../chunks/books_DZBSS2Vz.mjs';
import { g as getUserFromCookie } from '../../chunks/auth_B8n8cKjm.mjs';
export { renderers } from '../../renderers.mjs';

async function POST({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  const rel = String(body?.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!rel) return json({ ok: false, error: 'invalid_path' }, 400);

  try {
    const { full } = safeJoin(rel);
    if (!fs.existsSync(full)) return json({ ok: false, error: 'not_found' }, 404);
    fs.rmSync(full, { recursive: true, force: false });
    return json({ ok: true, path: rel });
  } catch (e) {
    return json({ ok: false, error: e.message || 'delete_failed' }, 500);
  }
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
