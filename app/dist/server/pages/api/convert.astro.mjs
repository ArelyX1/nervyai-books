import fs from 'node:fs';
import { g as getUserFromCookie } from '../../chunks/auth_BbvgtnZ-.mjs';
import { c as convertFile, s as safeJoin } from '../../chunks/books_DZBSS2Vz.mjs';
import { b as broadcast } from '../../chunks/events_DNgYMBkJ.mjs';
export { renderers } from '../../renderers.mjs';

async function POST({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad_request' }, 400); }
  const relPath = String(body?.path || '');
  const target = String(body?.target || '').toLowerCase().replace(/^\./, '');
  if (!relPath || !target) return json({ ok: false, error: 'missing_params' }, 400);
  try {
    const res = convertFile(relPath, target);
    // Solo se conserva el archivo convertido.
    try {
      const src = safeJoin(relPath);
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

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
