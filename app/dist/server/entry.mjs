import { renderers } from './renderers.mjs';
import { c as createExports, s as serverEntrypointModule } from './chunks/_@astrojs-ssr-adapter_BQ1kaxEr.mjs';
import { manifest } from './manifest_CgcNcsqE.mjs';

const serverIslandMap = new Map();;

const _page0 = () => import('./pages/_image.astro.mjs');
const _page1 = () => import('./pages/api/convert.astro.mjs');
const _page2 = () => import('./pages/api/cover.astro.mjs');
const _page3 = () => import('./pages/api/delete.astro.mjs');
const _page4 = () => import('./pages/api/events.astro.mjs');
const _page5 = () => import('./pages/api/health.astro.mjs');
const _page6 = () => import('./pages/api/item.astro.mjs');
const _page7 = () => import('./pages/api/list.astro.mjs');
const _page8 = () => import('./pages/api/login.astro.mjs');
const _page9 = () => import('./pages/api/logout.astro.mjs');
const _page10 = () => import('./pages/api/me.astro.mjs');
const _page11 = () => import('./pages/api/meta-fields.astro.mjs');
const _page12 = () => import('./pages/api/meta-values.astro.mjs');
const _page13 = () => import('./pages/api/mkdir.astro.mjs');
const _page14 = () => import('./pages/api/move.astro.mjs');
const _page15 = () => import('./pages/api/rename.astro.mjs');
const _page16 = () => import('./pages/api/tree.astro.mjs');
const _page17 = () => import('./pages/api/upload.astro.mjs');
const _page18 = () => import('./pages/api/users/_id_.astro.mjs');
const _page19 = () => import('./pages/api/users.astro.mjs');
const _page20 = () => import('./pages/manager.astro.mjs');
const _page21 = () => import('./pages/index.astro.mjs');
const pageMap = new Map([
    ["node_modules/astro/dist/assets/endpoint/node.js", _page0],
    ["src/pages/api/convert.js", _page1],
    ["src/pages/api/cover.js", _page2],
    ["src/pages/api/delete.js", _page3],
    ["src/pages/api/events.js", _page4],
    ["src/pages/api/health.js", _page5],
    ["src/pages/api/item.js", _page6],
    ["src/pages/api/list.js", _page7],
    ["src/pages/api/login.js", _page8],
    ["src/pages/api/logout.js", _page9],
    ["src/pages/api/me.js", _page10],
    ["src/pages/api/meta-fields.js", _page11],
    ["src/pages/api/meta-values.js", _page12],
    ["src/pages/api/mkdir.js", _page13],
    ["src/pages/api/move.js", _page14],
    ["src/pages/api/rename.js", _page15],
    ["src/pages/api/tree.js", _page16],
    ["src/pages/api/upload.js", _page17],
    ["src/pages/api/users/[id].js", _page18],
    ["src/pages/api/users.js", _page19],
    ["src/pages/manager.astro", _page20],
    ["src/pages/index.astro", _page21]
]);

const _manifest = Object.assign(manifest, {
    pageMap,
    serverIslandMap,
    renderers,
    actions: () => import('./noop-entrypoint.mjs'),
    middleware: () => import('./_astro-internal_middleware.mjs')
});
const _args = {
    "mode": "standalone",
    "client": "file:///home/arelyxl/Downloads/Repos/Nervyai-books/app/dist/client/",
    "server": "file:///home/arelyxl/Downloads/Repos/Nervyai-books/app/dist/server/",
    "host": true,
    "port": 4321,
    "assets": "_astro",
    "experimentalStaticHeaders": false
};
const _exports = createExports(_manifest, _args);
const handler = _exports['handler'];
const startServer = _exports['startServer'];
const options = _exports['options'];
const _start = 'start';
if (Object.prototype.hasOwnProperty.call(serverEntrypointModule, _start)) {
	serverEntrypointModule[_start](_manifest, _args);
}

export { handler, options, pageMap, startServer };
