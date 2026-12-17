import fs from 'node:fs';
import path from 'node:path';
import { g as getUserFromCookie } from '../../chunks/auth_BbvgtnZ-.mjs';
import { s as safeJoin, u as uniqueDest, c as convertFile } from '../../chunks/books_Ctz0miU2.mjs';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { B as BACKEND_URL } from '../../chunks/backend_Ds_RzooS.mjs';
import { b as broadcast } from '../../chunks/events_DNgYMBkJ.mjs';
export { renderers } from '../../renderers.mjs';

// Long conversions must not block the HTTP request: Cloudflare cuts requests
// at ~100s. The route returns a job id and SSE refreshes the file list later.
const jobs = new Map();
const JOB_TTL_MS = 60 * 60 * 1000;

function pruneJobs() {
  const cutoff = Date.now() - JOB_TTL_MS;
  for (const [id, job] of jobs) {
    const finished = job.finishedAt ? Date.parse(job.finishedAt) : 0;
    if (finished && finished < cutoff) jobs.delete(id);
  }
}

function scriptsDir() {
  return process.env.SCRIPTS_DIR || '/app/scripts';
}

function getJob(id) {
  return jobs.get(id) || null;
}

function startPdfConversion({ relPath, target, user }) {
  pruneJobs();

  const src = safeJoin(relPath);
  if (!fs.existsSync(src.full)) throw new Error('not_found');
  const stat = fs.statSync(src.full);
  if (!stat.isFile()) throw new Error('not_a_file');

  const srcExt = path.extname(src.full).toLowerCase();
  const dstExt = '.' + String(target).replace(/^\./, '').toLowerCase();
  if (srcExt !== '.pdf' || !['.cbz', '.epub'].includes(dstExt)) {
    throw new Error('unsupported_conversion');
  }

  const dir = path.dirname(src.full);
  const outName = uniqueDest(dir, path.basename(src.full, srcExt) + dstExt);
  const outFull = path.join(dir, outName);
  const outRel = path.posix
    .join(path.posix.dirname(relPath), outName)
    .replace(/^\.\/?/, '');
  const tmpFull = `${outFull}.part`;

  const script = dstExt === '.cbz' ? 'pdf2cbz.py' : 'pdfToEpub.py';
  const args =
    dstExt === '.cbz'
      ? [src.full, tmpFull, '--quality', '82', '--max-width', '1800']
      : [src.full, tmpFull];

  const id = crypto.randomUUID();
  const job = {
    id,
    status: 'running',
    source: relPath,
    output: outRel,
    error: null,
    startedAt: new Date().toISOString(),
    finishedAt: null,
  };
  jobs.set(id, job);

  const child = spawn('python3', [path.join(scriptsDir(), script), ...args], {
    stdio: ['ignore', 'ignore', 'pipe'],
    env: process.env,
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
    if (stderr.length > 6000) stderr = stderr.slice(-6e3);
  });
  child.on('error', (error) => {
    job.status = 'failed';
    job.error = error.message;
    job.finishedAt = new Date().toISOString();
    try { fs.rmSync(tmpFull, { force: true }); } catch {}
  });
  child.on('close', async (code) => {
    if (code !== 0) {
      job.status = 'failed';
      job.error = stderr.slice(-1200) || `converter exited with ${code}`;
      job.finishedAt = new Date().toISOString();
      try { fs.rmSync(tmpFull, { force: true }); } catch {}
      return;
    }

    try {
      fs.renameSync(tmpFull, outFull);
      const response = await fetch(`${BACKEND_URL}/api/books/replace`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(user?.backendCookie ? { cookie: user.backendCookie } : {}),
        },
        body: JSON.stringify({ old_path: relPath, new_path: outRel }),
      });
      if (!response.ok) {
        throw new Error(`replace_failed:${response.status}`);
      }
      fs.rmSync(src.full, { force: true });
      job.status = 'done';
      job.finishedAt = new Date().toISOString();
      broadcast('refresh', { reason: 'convert', path: relPath, output: outRel });
    } catch (error) {
      job.status = 'failed';
      job.error = String(error?.message || error);
      job.finishedAt = new Date().toISOString();
    }
  });

  return job;
}

async function POST({ request }) {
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

async function GET({ request }) {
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

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
