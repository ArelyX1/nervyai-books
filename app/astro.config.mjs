import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  integrations: [react()],
  adapter: node({ mode: 'standalone' }),
  server: { host: true, port: 4321 },
  // Origin validation is handled in src/middleware.js with the real forwarded
  // host, because Astro's built-in check breaks multipart uploads behind the
  // tunnel/NodePort. Session cookies stay HttpOnly + SameSite=Lax.
  security: { checkOrigin: false },
});
