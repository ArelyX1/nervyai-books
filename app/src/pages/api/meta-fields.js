import { backendFetch, backendUnavailable, proxy, sessionUser, unauthorized } from '../../lib/backend.js';

export async function GET({ request }) {
  const user = sessionUser(request);
  if (!user) return unauthorized();
  try {
    return proxy(await backendFetch(user, '/api/metadata-fields'));
  } catch (e) {
    return backendUnavailable(e);
  }
}
