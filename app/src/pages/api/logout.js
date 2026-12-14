import { clearSessionCookie } from '../../lib/auth.js';
import { BACKEND_URL } from '../../lib/backend.js';
import { getUserFromCookie } from '../../lib/auth.js';

export async function POST({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (user?.backendCookie) {
    try {
      await fetch(`${BACKEND_URL}/api/logout`, {
        method: 'POST',
        headers: { cookie: user.backendCookie },
      });
    } catch {
      /* best effort */
    }
  }
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': clearSessionCookie(),
    },
  });
}
