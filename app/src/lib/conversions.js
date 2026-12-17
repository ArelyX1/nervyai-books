import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { safeJoin, uniqueDest } from './books.js';
import { BACKEND_URL } from './backend.js';
import { broadcast } from './events.js';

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

export function getJob(id) {
  return jobs.get(id) || null;
}

export function startPdfConversion({ relPath, target, user }) {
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
    if (stderr.length > 6000) stderr = stderr.slice(-6000);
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
