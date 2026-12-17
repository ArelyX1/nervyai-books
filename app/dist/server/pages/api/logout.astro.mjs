import { g as getUserFromCookie, d as clearSessionCookie } from '../../chunks/auth_BbvgtnZ-.mjs';
import { B as BACKEND_URL } from '../../chunks/backend_Ds_RzooS.mjs';
export { renderers } from '../../renderers.mjs';

async function POST({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (user?.backendCookie) {
    try {
      await fetch(`${BACKEND_URL}/api/logout`, {
        method: 'POST',
        headers: { cookie: user.backendCookie },
      });
    } catch {
      /* best effort */
    }
  }
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': clearSessionCookie(),
    },
  });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
