import { getUserFromCookie } from '../../lib/auth.js';
import { listTree } from '../../lib/books.js';

export async function GET({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
  try {
    return json({ ok: true, ...listTree() });
  } catch (e) {
    return json({ ok: false, error: e.message || 'tree_failed' }, 400);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
