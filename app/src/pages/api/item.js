import { backendFetch, backendUnavailable, proxy, sessionUser, unauthorized } from '../../lib/backend.js';

export async function GET({ request, url }) {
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
