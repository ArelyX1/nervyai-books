import 'piccolore';
import { o as decodeKey } from './chunks/astro/server_Ctvo2tiV.mjs';
import 'clsx';
import './chunks/astro-designed-error-pages_D84EtBNe.mjs';
import 'es-module-lexer';
import { N as NOOP_MIDDLEWARE_FN } from './chunks/noop-middleware_a_jV1KxG.mjs';

function sanitizeParams(params) {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => {
      if (typeof value === "string") {
        return [key, value.normalize().replace(/#/g, "%23").replace(/\?/g, "%3F")];
      }
      return [key, value];
    })
  );
}
function getParameter(part, params) {
  if (part.spread) {
    return params[part.content.slice(3)] || "";
  }
  if (part.dynamic) {
    if (!params[part.content]) {
      throw new TypeError(`Missing parameter: ${part.content}`);
    }
    return params[part.content];
  }
  return part.content.normalize().replace(/\?/g, "%3F").replace(/#/g, "%23").replace(/%5B/g, "[").replace(/%5D/g, "]");
}
function getSegment(segment, params) {
  const segmentPath = segment.map((part) => getParameter(part, params)).join("");
  return segmentPath ? "/" + segmentPath : "";
}
function getRouteGenerator(segments, addTrailingSlash) {
  return (params) => {
    const sanitizedParams = sanitizeParams(params);
    let trailing = "";
    if (addTrailingSlash === "always" && segments.length) {
      trailing = "/";
    }
    const path = segments.map((segment) => getSegment(segment, sanitizedParams)).join("") + trailing;
    return path || "/";
  };
}

function deserializeRouteData(rawRouteData) {
  return {
    route: rawRouteData.route,
    type: rawRouteData.type,
    pattern: new RegExp(rawRouteData.pattern),
    params: rawRouteData.params,
    component: rawRouteData.component,
    generate: getRouteGenerator(rawRouteData.segments, rawRouteData._meta.trailingSlash),
    pathname: rawRouteData.pathname || void 0,
    segments: rawRouteData.segments,
    prerender: rawRouteData.prerender,
    redirect: rawRouteData.redirect,
    redirectRoute: rawRouteData.redirectRoute ? deserializeRouteData(rawRouteData.redirectRoute) : void 0,
    fallbackRoutes: rawRouteData.fallbackRoutes.map((fallback) => {
      return deserializeRouteData(fallback);
    }),
    isIndex: rawRouteData.isIndex,
    origin: rawRouteData.origin
  };
}

function deserializeManifest(serializedManifest) {
  const routes = [];
  for (const serializedRoute of serializedManifest.routes) {
    routes.push({
      ...serializedRoute,
      routeData: deserializeRouteData(serializedRoute.routeData)
    });
    const route = serializedRoute;
    route.routeData = deserializeRouteData(serializedRoute.routeData);
  }
  const assets = new Set(serializedManifest.assets);
  const componentMetadata = new Map(serializedManifest.componentMetadata);
  const inlinedScripts = new Map(serializedManifest.inlinedScripts);
  const clientDirectives = new Map(serializedManifest.clientDirectives);
  const serverIslandNameMap = new Map(serializedManifest.serverIslandNameMap);
  const key = decodeKey(serializedManifest.key);
  return {
    // in case user middleware exists, this no-op middleware will be reassigned (see plugin-ssr.ts)
    middleware() {
      return { onRequest: NOOP_MIDDLEWARE_FN };
    },
    ...serializedManifest,
    assets,
    componentMetadata,
    inlinedScripts,
    clientDirectives,
    routes,
    serverIslandNameMap,
    key
  };
}

const manifest = deserializeManifest({"hrefRoot":"file:///home/arelyxl/Downloads/Repos/Nervyai-books/app/","cacheDir":"file:///home/arelyxl/Downloads/Repos/Nervyai-books/app/node_modules/.astro/","outDir":"file:///home/arelyxl/Downloads/Repos/Nervyai-books/app/dist/","srcDir":"file:///home/arelyxl/Downloads/Repos/Nervyai-books/app/src/","publicDir":"file:///home/arelyxl/Downloads/Repos/Nervyai-books/app/public/","buildClientDir":"file:///home/arelyxl/Downloads/Repos/Nervyai-books/app/dist/client/","buildServerDir":"file:///home/arelyxl/Downloads/Repos/Nervyai-books/app/dist/server/","adapterName":"@astrojs/node","routes":[{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"type":"page","component":"_server-islands.astro","params":["name"],"segments":[[{"content":"_server-islands","dynamic":false,"spread":false}],[{"content":"name","dynamic":true,"spread":false}]],"pattern":"^\\/_server-islands\\/([^/]+?)\\/?$","prerender":false,"isIndex":false,"fallbackRoutes":[],"route":"/_server-islands/[name]","origin":"internal","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"type":"endpoint","isIndex":false,"route":"/_image","pattern":"^\\/_image\\/?$","segments":[[{"content":"_image","dynamic":false,"spread":false}]],"params":[],"component":"node_modules/astro/dist/assets/endpoint/node.js","pathname":"/_image","prerender":false,"fallbackRoutes":[],"origin":"internal","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/convert","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/convert\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"convert","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/convert.js","pathname":"/api/convert","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/cover","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/cover\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"cover","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/cover.js","pathname":"/api/cover","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/delete","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/delete\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"delete","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/delete.js","pathname":"/api/delete","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/events","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/events\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"events","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/events.js","pathname":"/api/events","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/health","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/health\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"health","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/health.js","pathname":"/api/health","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/item","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/item\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"item","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/item.js","pathname":"/api/item","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/list","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/list\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"list","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/list.js","pathname":"/api/list","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/login","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/login\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"login","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/login.js","pathname":"/api/login","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/logout","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/logout\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"logout","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/logout.js","pathname":"/api/logout","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/me","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/me\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"me","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/me.js","pathname":"/api/me","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/meta-fields","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/meta-fields\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"meta-fields","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/meta-fields.js","pathname":"/api/meta-fields","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/meta-values","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/meta-values\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"meta-values","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/meta-values.js","pathname":"/api/meta-values","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/mkdir","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/mkdir\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"mkdir","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/mkdir.js","pathname":"/api/mkdir","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/move","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/move\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"move","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/move.js","pathname":"/api/move","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/rename","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/rename\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"rename","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/rename.js","pathname":"/api/rename","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/tree","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/tree\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"tree","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/tree.js","pathname":"/api/tree","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/upload","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/upload\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"upload","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/upload.js","pathname":"/api/upload","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/users/[id]","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/users\\/([^/]+?)\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"users","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}]],"params":["id"],"component":"src/pages/api/users/[id].js","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/api/users","isIndex":false,"type":"endpoint","pattern":"^\\/api\\/users\\/?$","segments":[[{"content":"api","dynamic":false,"spread":false}],[{"content":"users","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/api/users.js","pathname":"/api/users","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"/_astro/index.a1sfJeUD.css"}],"routeData":{"route":"/manager","isIndex":false,"type":"page","pattern":"^\\/manager\\/?$","segments":[[{"content":"manager","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/manager.astro","pathname":"/manager","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"/_astro/index.a1sfJeUD.css"}],"routeData":{"route":"/","isIndex":true,"type":"page","pattern":"^\\/$","segments":[],"params":[],"component":"src/pages/index.astro","pathname":"/","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"ignore"}}}],"base":"/","trailingSlash":"ignore","compressHTML":true,"componentMetadata":[["/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/pages/index.astro",{"propagation":"none","containsHead":true}],["/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/pages/manager.astro",{"propagation":"none","containsHead":true}]],"renderers":[],"clientDirectives":[["idle","(()=>{var l=(n,t)=>{let i=async()=>{await(await n())()},e=typeof t.value==\"object\"?t.value:void 0,s={timeout:e==null?void 0:e.timeout};\"requestIdleCallback\"in window?window.requestIdleCallback(i,s):setTimeout(i,s.timeout||200)};(self.Astro||(self.Astro={})).idle=l;window.dispatchEvent(new Event(\"astro:idle\"));})();"],["load","(()=>{var e=async t=>{await(await t())()};(self.Astro||(self.Astro={})).load=e;window.dispatchEvent(new Event(\"astro:load\"));})();"],["media","(()=>{var n=(a,t)=>{let i=async()=>{await(await a())()};if(t.value){let e=matchMedia(t.value);e.matches?i():e.addEventListener(\"change\",i,{once:!0})}};(self.Astro||(self.Astro={})).media=n;window.dispatchEvent(new Event(\"astro:media\"));})();"],["only","(()=>{var e=async t=>{await(await t())()};(self.Astro||(self.Astro={})).only=e;window.dispatchEvent(new Event(\"astro:only\"));})();"],["visible","(()=>{var a=(s,i,o)=>{let r=async()=>{await(await s())()},t=typeof i.value==\"object\"?i.value:void 0,c={rootMargin:t==null?void 0:t.rootMargin},n=new IntersectionObserver(e=>{for(let l of e)if(l.isIntersecting){n.disconnect(),r();break}},c);for(let e of o.children)n.observe(e)};(self.Astro||(self.Astro={})).visible=a;window.dispatchEvent(new Event(\"astro:visible\"));})();"]],"entryModules":{"\u0000@astro-page:src/pages/api/convert@_@js":"pages/api/convert.astro.mjs","\u0000@astro-page:src/pages/api/cover@_@js":"pages/api/cover.astro.mjs","\u0000@astro-page:src/pages/api/delete@_@js":"pages/api/delete.astro.mjs","\u0000@astro-page:src/pages/api/events@_@js":"pages/api/events.astro.mjs","\u0000@astro-page:src/pages/api/health@_@js":"pages/api/health.astro.mjs","\u0000@astro-page:src/pages/api/item@_@js":"pages/api/item.astro.mjs","\u0000@astro-page:src/pages/api/list@_@js":"pages/api/list.astro.mjs","\u0000@astro-page:src/pages/api/login@_@js":"pages/api/login.astro.mjs","\u0000@astro-page:src/pages/api/logout@_@js":"pages/api/logout.astro.mjs","\u0000@astro-page:src/pages/api/me@_@js":"pages/api/me.astro.mjs","\u0000@astro-page:src/pages/api/meta-fields@_@js":"pages/api/meta-fields.astro.mjs","\u0000@astro-page:src/pages/api/meta-values@_@js":"pages/api/meta-values.astro.mjs","\u0000@astro-page:src/pages/api/mkdir@_@js":"pages/api/mkdir.astro.mjs","\u0000@astro-page:src/pages/api/move@_@js":"pages/api/move.astro.mjs","\u0000@astro-page:src/pages/api/rename@_@js":"pages/api/rename.astro.mjs","\u0000@astro-page:src/pages/api/tree@_@js":"pages/api/tree.astro.mjs","\u0000@astro-page:src/pages/api/upload@_@js":"pages/api/upload.astro.mjs","\u0000@astro-page:src/pages/api/users/[id]@_@js":"pages/api/users/_id_.astro.mjs","\u0000@astro-page:src/pages/api/users@_@js":"pages/api/users.astro.mjs","\u0000@astro-page:src/pages/index@_@astro":"pages/index.astro.mjs","\u0000@astro-page:src/pages/manager@_@astro":"pages/manager.astro.mjs","\u0000@astrojs-ssr-virtual-entry":"entry.mjs","\u0000@astro-renderers":"renderers.mjs","\u0000astro-internal:middleware":"_astro-internal_middleware.mjs","\u0000virtual:astro:actions/noop-entrypoint":"noop-entrypoint.mjs","\u0000@astro-page:node_modules/astro/dist/assets/endpoint/node@_@js":"pages/_image.astro.mjs","\u0000@astrojs-ssr-adapter":"_@astrojs-ssr-adapter.mjs","\u0000@astrojs-manifest":"manifest_eBQJYD2h.mjs","/home/arelyxl/Downloads/Repos/Nervyai-books/app/node_modules/astro/dist/assets/services/sharp.js":"chunks/sharp_DzoBGxHN.mjs","/home/arelyxl/Downloads/Repos/Nervyai-books/app/node_modules/unstorage/drivers/fs-lite.mjs":"chunks/fs-lite_tZiMb17R.mjs","/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/components/LoginApp.jsx":"_astro/LoginApp.tXK4RSh_.js","@astrojs/react/client.js":"_astro/client.C5RI7xnT.js","/home/arelyxl/Downloads/Repos/Nervyai-books/app/node_modules/framer-motion/dist/es/motion/features/layout-fetched.mjs":"_astro/layout-fetched.CRZmMZiM.js","/home/arelyxl/Downloads/Repos/Nervyai-books/app/node_modules/framer-motion/dist/es/motion/features/drag-measure.mjs":"_astro/drag-measure.EC8HuFLo.js","/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/components/ManagerApp.jsx":"_astro/ManagerApp.yT83AXbn.js","astro:scripts/before-hydration.js":""},"inlinedScripts":[],"assets":["/_astro/index.a1sfJeUD.css","/_astro/LoginApp.tXK4RSh_.js","/_astro/ManagerApp.CGEyKPtx.js","/_astro/ManagerApp.yT83AXbn.js","/_astro/client.C5RI7xnT.js","/_astro/drag-measure.EC8HuFLo.js","/_astro/index.DLkBFFtG.js","/_astro/jsx-runtime.D_zvdyIk.js","/_astro/layout-fetched.CRZmMZiM.js","/_astro/measure.CcU2_NRG.js"],"buildFormat":"directory","checkOrigin":false,"allowedDomains":[],"actionBodySizeLimit":1048576,"serverIslandNameMap":[],"key":"sIHBoJ5PJtl5BIgRBFbAkh6X4Q0mr6QCII7tUBjPzUE=","sessionConfig":{"driver":"fs-lite","options":{"base":"/home/arelyxl/Downloads/Repos/Nervyai-books/app/node_modules/.astro/sessions"}}});
if (manifest.sessionConfig) manifest.sessionConfig.driverModule = () => import('./chunks/fs-lite_tZiMb17R.mjs');

export { manifest };
