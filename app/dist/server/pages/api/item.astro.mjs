import { s as sessionUser, u as unauthorized, b as backendFetch, p as proxy, a as backendUnavailable } from '../../chunks/backend_Ds_RzooS.mjs';
export { renderers } from '../../renderers.mjs';

async function GET({ request, url }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    const kind = url.searchParams.get('kind') || 'folder';
    const rel = url.searchParams.get('path') || '';
    const qs = `kind=${encodeURIComponent(kind)}&path=${encodeURIComponent(rel)}`;

    let res = await backendFetch(user, `/api/item?${qs}`);
    if (res.status === 404) {
      // El archivo puede existir en disco pero no estar registrado aún en la DB
      // (p. ej. recién convertido): se escanea su carpeta y se reintenta.
      const parent = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
      await backendFetch(
        user,
        `/api/library?path=${encodeURIComponent(parent)}&include_hidden=true`
      );
      res = await backendFetch(user, `/api/item?${qs}`);
    }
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
