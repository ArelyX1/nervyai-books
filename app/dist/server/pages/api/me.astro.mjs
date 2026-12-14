import { g as getUserFromCookie } from '../../chunks/auth_B8n8cKjm.mjs';
export { renderers } from '../../renderers.mjs';

async function GET({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return new Response(JSON.stringify({ ok: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  return new Response(JSON.stringify({ ok: true, user }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
