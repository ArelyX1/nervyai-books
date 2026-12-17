import fs from 'node:fs';
import path from 'node:path';
import { s as safeJoin } from '../../chunks/books_DZBSS2Vz.mjs';
import { g as getUserFromCookie } from '../../chunks/auth_BbvgtnZ-.mjs';
export { renderers } from '../../renderers.mjs';

async function POST({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  const rel = String(body?.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const to = String(body?.to || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!rel) return json({ ok: false, error: 'invalid_path' }, 400);

  try {
    const src = safeJoin(rel);
    const dest = safeJoin(to);
    if (!fs.existsSync(src.full)) return json({ ok: false, error: 'not_found' }, 404);
    if (!fs.existsSync(dest.full) || !fs.statSync(dest.full).isDirectory()) {
      return json({ ok: false, error: 'invalid_destination' }, 400);
    }
    const stat = fs.statSync(src.full);
    const base = path.basename(src.full);
    const finalFull = path.join(dest.full, base);
    const finalRel = dest.rel ? `${dest.rel}/${base}` : base;

    if (finalRel === src.rel) return json({ ok: false, error: 'same_location' }, 400);
    if (stat.isDirectory() && (finalFull === src.full || finalFull.startsWith(src.full + path.sep))) {
      return json({ ok: false, error: 'cannot_move_into_itself' }, 400);
    }
    if (fs.existsSync(finalFull)) return json({ ok: false, error: 'destination_exists' }, 409);

    fs.renameSync(src.full, finalFull);
    return json({ ok: true, path: finalRel });
  } catch (e) {
    return json({ ok: false, error: e.message || 'move_failed' }, 500);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
