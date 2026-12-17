import { backendFetch, backendUnavailable, proxy, sessionUser, unauthorized } from '../../lib/backend.js';

export async function GET({ request, url }) {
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

export async function PATCH({ request }) {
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
