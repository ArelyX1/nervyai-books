import { s as sessionUser, u as unauthorized, p as proxy, b as backendFetch, a as backendUnavailable } from '../../../chunks/backend_Ds_RzooS.mjs';
export { renderers } from '../../../renderers.mjs';

async function PATCH({ request, params }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    const body = await request.text();
    const res = await backendFetch(user, `/api/users/${params.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    return proxy(res);
  } catch (e) {
    return backendUnavailable(e);
  }
}

async function DELETE({ request, params }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    return proxy(await backendFetch(user, `/api/users/${params.id}`, { method: 'DELETE' }));
  } catch (e) {
    return backendUnavailable(e);
  }
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  DELETE,
  PATCH
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
