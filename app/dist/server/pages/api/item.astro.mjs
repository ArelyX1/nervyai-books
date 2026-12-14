import { s as sessionUser, u as unauthorized, b as backendFetch, p as proxy, a as backendUnavailable } from '../../chunks/backend_D6x7WN5p.mjs';
export { renderers } from '../../renderers.mjs';

async function GET({ request, url }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    const kind = url.searchParams.get('kind') || 'folder';
    const path = url.searchParams.get('path') || '';
    const res = await backendFetch(
      user,
      `/api/item?kind=${encodeURIComponent(kind)}&path=${encodeURIComponent(path)}`
    );
    return proxy(res);
  } catch (e) {
    return backendUnavailable(e);
  }
}

async function PATCH({ request }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    const body = await request.text();
    const res = await backendFetch(user, '/api/metadata', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    return proxy(res);
  } catch (e) {
    return backendUnavailable(e);
  }
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET,
  PATCH
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
