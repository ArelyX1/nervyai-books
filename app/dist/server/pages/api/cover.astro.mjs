import { s as sessionUser, u as unauthorized, b as backendFetch, p as proxy, a as backendUnavailable } from '../../chunks/backend_Ds_RzooS.mjs';
export { renderers } from '../../renderers.mjs';

async function POST({ request }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    const incoming = await request.formData();
    const form = new FormData();
    for (const [key, value] of incoming.entries()) form.append(key, value);
    const res = await backendFetch(user, '/api/covers', { method: 'POST', body: form });
    return proxy(res);
  } catch (e) {
    return backendUnavailable(e);
  }
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
