import { s as sessionUser, u as unauthorized, p as proxy, b as backendFetch, a as backendUnavailable } from '../../chunks/backend_D6x7WN5p.mjs';
export { renderers } from '../../renderers.mjs';

async function GET({ request }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    return proxy(await backendFetch(user, '/api/metadata-fields'));
  } catch (e) {
    return backendUnavailable(e);
  }
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
