import { e as createComponent, l as renderHead, n as renderSlot, r as renderTemplate, h as createAstro } from './astro/server_Ctvo2tiV.mjs';
import 'piccolore';
import 'clsx';
/* empty css                         */

const $$Astro = createAstro();
const $$Base = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Base;
  const { title = "NervyAI Books Manager" } = Astro2.props;
  return renderTemplate`<html lang="en"> <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><meta name="color-scheme" content="light">${renderHead()}</head> <body> ${renderSlot($$result, $$slots["default"])} </body></html>`;
}, "/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/layouts/Base.astro", void 0);

export { $$Base as $ };
