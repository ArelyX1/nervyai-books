import { g as getUserFromCookie } from '../../chunks/auth_B8n8cKjm.mjs';
import { s as subscribe } from '../../chunks/events_DNgYMBkJ.mjs';
export { renderers } from '../../renderers.mjs';

async function GET({ request }) {
  const user = getUserFromCookie(request.headers.get('cookie') || '');
  if (!user) return new Response('unauthorized', { status: 401 });

  let unsubscribe;
  const stream = new ReadableStream({
    start(controller) {
      unsubscribe = subscribe(controller);
      controller.enqueue(`event: hello\ndata: ${JSON.stringify({ ok: true, ts: Date.now() })}\n\n`);
      const iv = setInterval(() => {
        try { controller.enqueue(`: ping ${Date.now()}\n\n`); } catch {}
      }, 25000);
      controller._iv = iv;
    },
    cancel() {
      if (unsubscribe) unsubscribe();
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
    },
  });
}

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
