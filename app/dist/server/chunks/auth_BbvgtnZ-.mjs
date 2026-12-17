import crypto from 'node:crypto';

const COOKIE_NAME = 'nvmgr';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12h
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_COOLDOWN_MS = 1000 * 60 * 3; // 3 min

// in-memory rate limit store: key -> { count, firstAt, blockedUntil }
const attempts = new Map();

function secret() {
  return process.env.APP_SECRET || 'dev-insecure-change-me';
}

function sign(value) {
  return crypto.createHmac('sha256', secret()).update(value).digest('base64url');
}

// Whether the incoming request reached us over HTTPS (Cloudflare/Traefik set this).
function isSecureRequest(request) {
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim().toLowerCase() === 'https';
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

// COOKIE_SECURE=true forces Secure, =false never sets it, anything else (auto/unset)
// follows the actual request protocol. This keeps login working on HTTP (e.g. mobile
// opening the NodePort by IP) and still marks the cookie Secure on HTTPS.
function shouldUseSecure(request) {
  const mode = (process.env.COOKIE_SECURE || 'auto').toLowerCase();
  if (mode === 'true' || mode === '1') return true;
  if (mode === 'false' || mode === '0') return false;
  return request ? isSecureRequest(request) : false;
}

function makeSessionCookie(username, request, backendCookie = null) {
  const payload = JSON.stringify({ u: username, exp: Date.now() + SESSION_TTL_MS, bk: backendCookie });
  const b64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = sign(b64);
  const value = `${b64}.${sig}`;
  const attrs = [
    `${COOKIE_NAME}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (shouldUseSecure(request)) attrs.push('Secure');
  return attrs.join('; ');
}

function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function getUserFromCookie(cookieHeader = '') {
  const cookies = Object.fromEntries(
    cookieHeader.split(';').map((p) => {
      const i = p.indexOf('=');
      if (i === -1) return [p.trim(), ''];
      return [p.slice(0, i).trim(), decodeURIComponent(p.slice(i + 1).trim())];
    }).filter(([k]) => k)
  );
  const raw = cookies[COOKIE_NAME];
  if (!raw) return null;
  const [b64, sig] = raw.split('.');
  if (!b64 || !sig) return null;
  if (sign(b64) !== sig) return null;
  try {
    const payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (!payload?.u || !payload?.exp || Date.now() > payload.exp) return null;
    return { username: payload.u, backendCookie: payload.bk || null };
  } catch {
    return null;
  }
}

function attemptKey(ip, username) {
  return `${ip || 'unknown'}::${(username || '').toLowerCase()}`;
}

function checkLoginLimit(ip, username) {
  const key = attemptKey(ip, username);
  const now = Date.now();
  const rec = attempts.get(key);
  if (!rec) return { ok: true, remaining: LOGIN_MAX_ATTEMPTS };
  if (rec.blockedUntil && now < rec.blockedUntil) {
    return { ok: false, retryAfterMs: rec.blockedUntil - now, remaining: 0 };
  }
  if (rec.blockedUntil && now >= rec.blockedUntil) {
    attempts.delete(key);
    return { ok: true, remaining: LOGIN_MAX_ATTEMPTS };
  }
  const remaining = Math.max(0, LOGIN_MAX_ATTEMPTS - rec.count);
  return { ok: remaining > 0, remaining };
}

function recordLoginFailure(ip, username) {
  const key = attemptKey(ip, username);
  const now = Date.now();
  const rec = attempts.get(key) || { count: 0, firstAt: now, blockedUntil: 0 };
  // reset window if old
  if (now - rec.firstAt > LOGIN_COOLDOWN_MS && !rec.blockedUntil) {
    rec.count = 0;
    rec.firstAt = now;
  }
  rec.count += 1;
  if (rec.count >= LOGIN_MAX_ATTEMPTS) {
    rec.blockedUntil = now + LOGIN_COOLDOWN_MS;
  }
  attempts.set(key, rec);
  const remaining = Math.max(0, LOGIN_MAX_ATTEMPTS - rec.count);
  return {
    ok: false,
    remaining,
    blocked: rec.count >= LOGIN_MAX_ATTEMPTS,
    retryAfterMs: rec.blockedUntil ? Math.max(0, rec.blockedUntil - now) : 0,
  };
}

function clearLoginFailures(ip, username) {
  attempts.delete(attemptKey(ip, username));
}

// Autenticación contra el backend Rust de Nervy Books (nuestra DB de usuarios).
async function verifyBackendUser(username, password) {
  const base = (process.env.BACKEND_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, app: 'mbooks' }),
      signal: AbortSignal.timeout(8000),
    });
    const setCookie = res.headers.get('set-cookie') || '';
    const backendCookie = setCookie.split(';')[0] || null;
    if (res.ok) return { ok: true, user: { username }, backendCookie };
    const data = await res.json().catch(() => ({}));
    if (data.error === 'cooldown') {
      return { ok: false, error: 'cooldown', retryAfterMs: data.retryAfterMs || 0 };
    }
    if (res.status === 401) return { ok: false, error: 'invalid_credentials' };
    return { ok: false, error: data.error || 'auth_unavailable' };
  } catch {
    return { ok: false, error: 'auth_unavailable' };
  }
}

function getClientIp(request) {
  const h = request.headers;
  return (
    h.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    h.get('x-real-ip') ||
    'unknown'
  );
}

export { getClientIp as a, clearLoginFailures as b, checkLoginLimit as c, clearSessionCookie as d, getUserFromCookie as g, makeSessionCookie as m, recordLoginFailure as r, verifyBackendUser as v };
