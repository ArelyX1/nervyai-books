import { g as getUserFromCookie } from '../../chunks/auth_B8n8cKjm.mjs';
import { l as listDir } from '../../chunks/books_DZBSS2Vz.mjs';
export { renderers } from '../../renderers.mjs';

async function GET({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const rel = url.searchParams.get('path') || '';
  try {
    const data = listDir(rel);
    return json({ ok: true, ...data });
  } catch (e) {
    return json({ ok: false, error: e.message || 'list_failed' }, 400);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
