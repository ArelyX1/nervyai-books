import { backendFetch, backendUnavailable, proxy, sessionUser, unauthorized } from '../../lib/backend.js';

export async function GET({ request }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    return proxy(await backendFetch(user, '/api/users'));
  } catch (e) {
    return backendUnavailable(e);
  }
}

export async function POST({ request }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    const body = await request.text();
    const res = await backendFetch(user, '/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    return proxy(res);
  } catch (e) {
    return backendUnavailable(e);
  }
}
