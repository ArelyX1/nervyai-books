import fs from 'node:fs';
import os from 'node:os';
import https from 'node:https';
import path from 'node:path';
import { g as getUserFromCookie } from '../../chunks/auth_B8n8cKjm.mjs';
export { renderers } from '../../renderers.mjs';

const BOOKS_ROOT = process.env.BOOKS_DIR || '/books';
const BACKEND_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');

const SA_DIR = '/var/run/secrets/kubernetes.io/serviceaccount';

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
}

function memoryInfo() {
  try {
    const m = {};
    for (const line of fs.readFileSync('/proc/meminfo', 'utf8').split('\n')) {
      const hit = line.match(/^(\w+):\s+(\d+)/);
      if (hit) m[hit[1]] = Number(hit[2]) * 1024;
    }
    const total = m.MemTotal || os.totalmem();
    const available = m.MemAvailable ?? os.freemem();
    return {
      total,
      available,
      used: total - available,
      swapTotal: m.SwapTotal || 0,
      swapFree: m.SwapFree || 0,
    };
  } catch {
    const total = os.totalmem();
    const available = os.freemem();
    return { total, available, used: total - available, swapTotal: 0, swapFree: 0 };
  }
}

function diskInfo(target) {
  try {
    const s = fs.statfsSync(target);
    const total = s.blocks * s.bsize;
    const free = s.bavail * s.bsize;
    return { path: target, total, free, used: total - free };
  } catch {
    return null;
  }
}


function parseBytes(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const m = String(raw).trim().match(/^([0-9.]+)\s*([a-zA-Z]*)$/);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const mult = {
    '': 1, k: 1e3, ki: 1024, m: 1e6, mi: 1024 ** 2,
    g: 1e9, gi: 1024 ** 3, t: 1e12, ti: 1024 ** 4,
    p: 1e15, pi: 1024 ** 5,
  }[unit];
  return Number.isFinite(mult) ? Math.round(n * mult) : null;
}

function parseCpuMilli(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const v = String(raw).trim();
  if (v.endsWith('n')) return Math.round(Number(v.slice(0, -1)) / 1e6);
  if (v.endsWith('u')) return Math.round(Number(v.slice(0, -1)) / 1e3);
  if (v.endsWith('m')) return Math.round(Number(v.slice(0, -1)));
  const cores = Number(v);
  return Number.isFinite(cores) ? Math.round(cores * 1000) : null;
}

let scanCache = { at: 0, data: null };

function scanBooks() {
  if (scanCache.data && Date.now() - scanCache.at < 15000) return scanCache.data;

  const out = { files: 0, folders: 0, bytes: 0, byExt: {}, newestMs: 0, truncated: false };
  const stack = [BOOKS_ROOT];
  let visited = 0;
  const MAX = 25000;

  while (stack.length && visited < MAX) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const d of entries) {
      visited++;
      if (d.name.startsWith('.')) continue;
      const abs = path.join(dir, d.name);
      if (d.isDirectory()) {
        out.folders++;
        stack.push(abs);
      } else if (d.isFile()) {
        let st;
        try {
          st = fs.statSync(abs);
        } catch {
          continue;
        }
        out.files++;
        out.bytes += st.size;
        if (st.mtimeMs > out.newestMs) out.newestMs = st.mtimeMs;
        const ext = path.extname(d.name).slice(1).toLowerCase() || 'other';
        out.byExt[ext] = (out.byExt[ext] || 0) + 1;
      }
    }
  }

  out.truncated = visited >= MAX;
  out.byExt = Object.entries(out.byExt)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([ext, count]) => ({ ext, count }));
  out.root = BOOKS_ROOT;

  scanCache = { at: Date.now(), data: out };
  return out;
}

function k8sGet(pathname, token, ca, timeout = 2500) {
  return new Promise((resolve) => {
    const req = https.request(
      {
        host: 'kubernetes.default.svc',
        port: 443,
        path: pathname,
        method: 'GET',
        ca: ca || undefined,
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        timeout,
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(body));
            } catch {
              resolve(null);
            }
          } else {
            resolve(null);
          }
        });
      }
    );
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
    req.end();
  });
}

async function backendInfo() {
  const namespace = process.env.POD_NAMESPACE || readText(`${SA_DIR}/namespace`) || 'nervy-books';
  const token = readText(`${SA_DIR}/token`);
  const ca = readText(`${SA_DIR}/ca.crt`);

  let podItem = null;
  let usageItem = null;
  let k8sAvailable = false;

  if (token) {
    const selector = 'labelSelector=app%3Dbooks';
    const [pods, metrics] = await Promise.all([
      k8sGet(`/api/v1/namespaces/${namespace}/pods?${selector}`, token, ca),
      k8sGet(`/apis/metrics.k8s.io/v1beta1/namespaces/${namespace}/pods?${selector}`, token, ca),
    ]);
    podItem = pods?.items?.[0] || null;
    usageItem = metrics?.items?.[0] || null;
    k8sAvailable = Boolean(pods || metrics);
  }

  let reachable = false;
  let httpStatus = null;
  try {
    const res = await fetch(`${BACKEND_URL}/api/health`, { signal: AbortSignal.timeout(2500) });
    reachable = true;
    httpStatus = res.status;
  } catch {
    reachable = false;
  }

  const container = podItem?.spec?.containers?.find((c) => c.name === 'books') || podItem?.spec?.containers?.[0];
  const statuses = podItem?.status?.containerStatuses || [];
  const resource = container?.resources || {};
  const usageContainer =
    usageItem?.containers?.find((c) => c.name === 'books') || usageItem?.containers?.[0];

  return {
    reachable,
    httpStatus,
    k8sAvailable,
    pod: podItem
      ? {
          phase: podItem.status?.phase || 'Unknown',
          ready: statuses.length > 0 && statuses.every((s) => s.ready),
          restarts: statuses.reduce((sum, s) => sum + (s.restartCount || 0), 0),
          startedAt: podItem.status?.startTime || null,
          node: podItem.spec?.nodeName || null,
          cpuLimitMilli: parseCpuMilli(resource.limits?.cpu),
          memLimitBytes: parseBytes(resource.limits?.memory),
          cpuRequestMilli: parseCpuMilli(resource.requests?.cpu),
          memRequestBytes: parseBytes(resource.requests?.memory),
        }
      : null,
    usage: usageContainer
      ? {
          cpuMilli: parseCpuMilli(usageContainer.usage?.cpu),
          memBytes: parseBytes(usageContainer.usage?.memory),
        }
      : null,
  };
}

async function GET({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return json({ ok: false, error: 'unauthorized' }, 401);

  try {
    const [backend] = await Promise.all([backendInfo()]);
    return json({
      ok: true,
      ts: Date.now(),
      host: {
        name: os.hostname(),
        uptime: os.uptime(),
        cpus: os.cpus().length,
        load: os.loadavg(),
        mem: memoryInfo(),
        disk: diskInfo('/'),
      },
      books: scanBooks(),
      booksDisk: diskInfo(BOOKS_ROOT),
      backend,
    });
  } catch (e) {
    return json({ ok: false, error: e.message || 'health_failed' }, 500);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
