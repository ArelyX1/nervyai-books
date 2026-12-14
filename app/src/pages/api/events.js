import { getUserFromCookie } from '../../lib/auth.js';
import { subscribe } from '../../lib/events.js';

export async function GET({ request }) {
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
