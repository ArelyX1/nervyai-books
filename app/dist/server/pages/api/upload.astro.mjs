import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { g as getUserFromCookie } from '../../chunks/auth_BbvgtnZ-.mjs';
import { e as ensureBooksRoot, s as safeJoin, b as sanitizeName, v as validateUploadedFile, u as uniqueDest } from '../../chunks/books_DZBSS2Vz.mjs';
import { b as broadcast } from '../../chunks/events_DNgYMBkJ.mjs';
export { renderers } from '../../renderers.mjs';

const prerender = false;

const MAX_FILES = 5;
const MAX_FILE_SIZE = Number(process.env.MAX_FILE_SIZE_BYTES || 200 * 1024 * 1024); // 200MB default

async function POST({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);

  const form = await request.formData();
  const relPath = String(form.get('path') || '');
  const files = form.getAll('files').filter((f) => f && typeof f === 'object' && 'arrayBuffer' in f);
  if (!files.length) return json({ ok: false, error: 'no_files' }, 400);
  if (files.length > MAX_FILES) return json({ ok: false, error: 'too_many_files', max: MAX_FILES }, 400);

  ensureBooksRoot();
  let dest;
  try { dest = safeJoin(relPath); } catch { return json({ ok: false, error: 'invalid_path' }, 400); }
  fs.mkdirSync(dest.full, { recursive: true });

  const results = [];
  for (const file of files) {
    const original = sanitizeName(file.name || 'upload');
    const ext = path.extname(original).toLowerCase();
    if (file.size > MAX_FILE_SIZE) {
      results.push({ name: original, ok: false, error: 'file_too_large', max: MAX_FILE_SIZE });
      continue;
    }
    // write to temp without duplicating the Blob in memory
    const tmp = path.join('/tmp', `upload-${Date.now()}-${Math.random().toString(16).slice(2)}${ext || ''}`);
    try {
      await pipeline(Readable.fromWeb(file.stream()), fs.createWriteStream(tmp));
    } catch {
      try { fs.unlinkSync(tmp); } catch {}
      results.push({ name: original, ok: false, error: 'write_failed' });
      continue;
    }

    try {
      const valid = validateUploadedFile(tmp, original, file.type || '');
      if (!valid.ok) {
        results.push({ name: original, ok: false, error: valid.reason, sniff: valid.sniff, risky: valid.risky });
        continue;
      }
      // For zip-family, normalize extension to the detected one when it's safer? keep original ext.
      const finalName = uniqueDest(dest.full, original);
      const target = path.join(dest.full, finalName);
      try {
        fs.renameSync(tmp, target);
      } catch (e) {
        if (e && e.code === 'EXDEV') {
          fs.copyFileSync(tmp, target);
          fs.unlinkSync(tmp);
        } else {
          throw e;
        }
      }
      results.push({ name: finalName, ok: true, size: file.size });
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch {}
      results.push({ name: original, ok: false, error: 'save_failed' });
    }
  }

  const okCount = results.filter((r) => r.ok).length;
  if (okCount > 0) broadcast('refresh', { reason: 'upload', path: relPath, count: okCount });
  return json({ ok: okCount > 0, results, okCount, failCount: results.length - okCount });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
