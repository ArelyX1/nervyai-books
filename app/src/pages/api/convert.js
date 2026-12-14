import { getUserFromCookie } from '../../lib/auth.js';
import { convertFile } from '../../lib/books.js';
import { broadcast } from '../../lib/events.js';

export async function POST({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad_request' }, 400); }
  const relPath = String(body?.path || '');
  const target = String(body?.target || '').toLowerCase().replace(/^\./, '');
  if (!relPath || !target) return json({ ok: false, error: 'missing_params' }, 400);
  try {
    const res = convertFile(relPath, target);
    broadcast('refresh', { reason: 'convert', path: relPath, output: res.output });
    return json(res);
  } catch (e) {
    return json({ ok: false, error: e.message || 'convert_failed', detail: e.detail || undefined }, 400);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
