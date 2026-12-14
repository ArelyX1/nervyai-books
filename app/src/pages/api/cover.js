import { backendFetch, backendUnavailable, proxy, sessionUser, unauthorized } from '../../lib/backend.js';

export async function POST({ request }) {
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
