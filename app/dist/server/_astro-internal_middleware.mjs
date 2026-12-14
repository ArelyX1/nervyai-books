import 'es-module-lexer';
import './chunks/astro-designed-error-pages_D84EtBNe.mjs';
import 'piccolore';
import './chunks/astro/server_Ctvo2tiV.mjs';
import 'clsx';
import { s as sequence } from './chunks/render-context_Bi_y3XIK.mjs';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const FORM_CONTENT_TYPES = [
  'application/x-www-form-urlencoded',
  'multipart/form-data',
  'text/plain',
];

function firstHeader(value) {
  return value ? value.split(',')[0].trim() : '';
}

// Astro's built-in origin check compares against a URL host that falls back to
// "localhost" when security.allowedDomains is empty, so same-origin multipart
// uploads (behind a tunnel, a NodePort or a LAN IP) were always rejected.
// We disable it and validate against the real forwarded host instead.
function onRequest$1(context, next) {
  const { request } = context;
  if (SAFE_METHODS.has(request.method)) return next();

  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  const formLike = FORM_CONTENT_TYPES.some((type) => contentType.includes(type));
  const origin = request.headers.get('origin');
  const host =
    firstHeader(request.headers.get('x-forwarded-host')) ||
    request.headers.get('host') ||
    '';
  const protocol =
    firstHeader(request.headers.get('x-forwarded-proto')) ||
    (context.url.protocol === 'https:' ? 'https' : 'http');
  const expected = host ? `${protocol}://${host}` : null;

  if ((formLike || !contentType) && (!origin || !expected || origin !== expected)) {
    return new Response(`Cross-site ${request.method} form submissions are forbidden`, {
      status: 403,
    });
  }

  return next();
}

const onRequest = sequence(
	
	onRequest$1
	
);

export { onRequest };
