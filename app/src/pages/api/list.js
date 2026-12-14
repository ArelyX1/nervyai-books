import { getUserFromCookie } from '../../lib/auth.js';
import { listDir } from '../../lib/books.js';

export async function GET({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const rel = url.searchParams.get('path') || '';
  try {
    const data = listDir(rel);
    return json({ ok: true, ...data });
  } catch (e) {
    return json({ ok: false, error: e.message || 'list_failed' }, 400);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
