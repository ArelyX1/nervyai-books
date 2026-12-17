import { g as getUserFromCookie } from '../../chunks/auth_BbvgtnZ-.mjs';
import { a as listTree } from '../../chunks/books_Ctz0miU2.mjs';
export { renderers } from '../../renderers.mjs';

async function GET({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
  try {
    return json({ ok: true, ...listTree() });
  } catch (e) {
    return json({ ok: false, error: e.message || 'tree_failed' }, 400);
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
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
