import { backendFetch, backendUnavailable, proxy, sessionUser, unauthorized } from '../../../lib/backend.js';

export async function PATCH({ request, params }) {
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

export async function DELETE({ request, params }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    return proxy(await backendFetch(user, `/api/users/${params.id}`, { method: 'DELETE' }));
  } catch (e) {
    return backendUnavailable(e);
  }
}
