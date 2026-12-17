import fs from 'node:fs';
import path from 'node:path';
import { getUserFromCookie } from '../../lib/auth.js';
import { convertFile, safeJoin } from '../../lib/books.js';
import { getJob, startPdfConversion } from '../../lib/conversions.js';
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
    const src = safeJoin(relPath);
    const srcExt = path.extname(src.full).toLowerCase();
    if (srcExt === '.pdf' && (target === 'cbz' || target === 'epub')) {
      const job = startPdfConversion({ relPath: src.rel, target, user });
      return json({ ok: true, pending: true, jobId: job.id, output: job.output });
    }

    const res = convertFile(relPath, target);
    // Solo se conserva el archivo convertido.
    try {
      const out = safeJoin(res.output);
      if (src.rel !== out.rel && fs.existsSync(src.full)) fs.rmSync(src.full, { force: true });
    } catch {
      /* la conversión ya se completó */
    }
    broadcast('refresh', { reason: 'convert', path: relPath, output: res.output });
    return json(res);
  } catch (e) {
    return json({ ok: false, error: e.message || 'convert_failed', detail: e.detail || undefined }, 400);
  }
}

export async function GET({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
  const id = new URL(request.url).searchParams.get('id') || '';
  const job = getJob(id);
  if (!job) return json({ ok: false, error: 'not_found' }, 404);
  return json({ ok: true, job });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
