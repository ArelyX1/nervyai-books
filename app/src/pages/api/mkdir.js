import { getUserFromCookie } from '../../lib/auth.js';
import { makeDir } from '../../lib/books.js';
import { broadcast } from '../../lib/events.js';

export async function POST({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad_request' }, 400); }
  const parent = String(body?.path || '');
  const name = String(body?.name || '').trim();
  if (!name) return json({ ok: false, error: 'missing_name' }, 400);
  try {
    const res = makeDir(parent, name);
    broadcast('refresh', { reason: 'mkdir', path: parent });
    return json({ ok: true, ...res });
  } catch (e) {
    return json({ ok: false, error: e.message || 'mkdir_failed' }, 400);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
