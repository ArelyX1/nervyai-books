// Simple in-memory SSE broker (single instance).
const clients = new Set();

function subscribe(controller) {
  clients.add(controller);
  return () => clients.delete(controller);
}

function broadcast(event, data = {}) {
  const payload = `event: ${event}\ndata: ${JSON.stringify({ ...data, ts: Date.now() })}\n\n`;
  for (const c of clients) {
    try { c.enqueue(payload); } catch { clients.delete(c); }
  }
}

export { broadcast as b, subscribe as s };
