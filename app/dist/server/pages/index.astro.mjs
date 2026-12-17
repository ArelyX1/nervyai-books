import { e as createComponent, k as renderComponent, r as renderTemplate, m as maybeRenderHead } from '../chunks/astro/server_Ctvo2tiV.mjs';
import 'piccolore';
import { $ as $$Base } from '../chunks/Base_B_sKgpyO.mjs';
import { jsxs, jsx } from 'react/jsx-runtime';
import { useRef, useState, useEffect } from 'react';
export { renderers } from '../renderers.mjs';

function LoginApp() {
  const formRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState(5);
  const [cooldownMs, setCooldownMs] = useState(0);
  useEffect(() => {
    if (cooldownMs <= 0) return void 0;
    const t = setInterval(() => {
      setCooldownMs((ms) => {
        const next = ms - 1e3;
        return next > 0 ? next : 0;
      });
    }, 1e3);
    return () => clearInterval(t);
  }, [cooldownMs > 0]);
  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (cooldownMs > 0 || loading) return;
    const fd = new FormData(formRef.current);
    const username = String(fd.get("username") || "").trim();
    const password = String(fd.get("password") || "");
    if (!username || !password) {
      setError("Enter your username and password.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        try {
          sessionStorage.setItem("nvmgr:welcome", username);
        } catch {
        }
        window.location.assign("/manager");
        return;
      }
      if (typeof data.remaining === "number") setRemaining(data.remaining);
      if (data.error === "cooldown") {
        setCooldownMs(Number(data.retryAfterMs || 18e4));
        setError("Too many attempts. Wait for the cooldown before trying again.");
      } else if (data.error === "invalid_credentials") {
        setError(`Wrong username or password. Remaining attempts: ${data.remaining ?? "?"}`);
      } else if (data.error === "auth_unavailable") {
        setError("The books backend is not reachable.");
      } else if (data.error === "missing_credentials") {
        setError("Enter your username and password.");
      } else {
        setError("Could not sign in. Check the configuration.");
      }
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }
  const blocked = cooldownMs > 0;
  const mm = Math.floor(cooldownMs / 6e4);
  const ss = String(Math.floor(cooldownMs % 6e4 / 1e3)).padStart(2, "0");
  return /* @__PURE__ */ jsxs("div", { className: "win", children: [
    /* @__PURE__ */ jsxs("div", { className: "titlebar", children: [
      /* @__PURE__ */ jsx("span", { children: "📚 NervyAI Books Manager" }),
      /* @__PURE__ */ jsx("span", { className: "dots titlebar-dots", children: "[ _ ][ □ ][ x ]" })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "login-body", children: [
      /* @__PURE__ */ jsxs("div", { className: "login-head", children: [
        /* @__PURE__ */ jsx("div", { className: "login-icon", children: "🔐" }),
        /* @__PURE__ */ jsxs("div", { className: "login-head-text", children: [
          /* @__PURE__ */ jsx("div", { className: "login-title", children: "Welcome to the book manager" }),
          /* @__PURE__ */ jsx("div", { className: "small", children: "Sign in with your Nervy Books account to manage the library." })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("form", { ref: formRef, onSubmit, noValidate: true, children: [
        /* @__PURE__ */ jsxs("div", { className: "login-field", children: [
          /* @__PURE__ */ jsx("label", { className: "label", htmlFor: "username", children: "Username" }),
          /* @__PURE__ */ jsx(
            "input",
            {
              id: "username",
              name: "username",
              className: "field",
              defaultValue: "",
              autoComplete: "username",
              autoCapitalize: "none",
              autoCorrect: "off",
              spellCheck: false,
              enterKeyHint: "next",
              disabled: loading || blocked
            }
          )
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "login-field", children: [
          /* @__PURE__ */ jsx("label", { className: "label", htmlFor: "password", children: "Password" }),
          /* @__PURE__ */ jsx(
            "input",
            {
              id: "password",
              name: "password",
              type: "password",
              className: "field",
              defaultValue: "",
              autoComplete: "current-password",
              enterKeyHint: "go",
              disabled: loading || blocked
            }
          )
        ] }),
        error ? /* @__PURE__ */ jsx("div", { className: "err", style: { marginBottom: 10 }, children: error }) : null,
        blocked ? /* @__PURE__ */ jsxs("div", { className: "win-inset cooldown-box", children: [
          /* @__PURE__ */ jsx("b", { children: "Cooldown active:" }),
          " ",
          mm,
          ":",
          ss,
          " (limit: 5 attempts)"
        ] }) : /* @__PURE__ */ jsx("div", { className: "small muted", style: { marginBottom: 10 }, children: "Allowed attempts: 5 · Cooldown: 3 min" }),
        /* @__PURE__ */ jsxs("div", { className: "login-actions", children: [
          /* @__PURE__ */ jsxs("span", { className: "small muted", children: [
            "Status: ",
            blocked ? "locked" : `ready (${remaining} remaining)`
          ] }),
          /* @__PURE__ */ jsx("button", { className: "btn primary login-submit", type: "submit", disabled: loading || blocked, children: loading ? "Signing in…" : "Sign in" })
        ] })
      ] }),
      /* @__PURE__ */ jsx("hr", { className: "bevel" }),
      /* @__PURE__ */ jsx("div", { className: "small muted", children: "Note: this manager only handles files. Reading happens in Nervy Books." })
    ] })
  ] });
}

const $$Index = createComponent(($$result, $$props, $$slots) => {
  return renderTemplate`${renderComponent($$result, "Base", $$Base, { "title": "NervyAI Books Manager - Login" }, { "default": ($$result2) => renderTemplate` ${maybeRenderHead()}<main class="page-center"> <div class="login-shell"> ${renderComponent($$result2, "LoginApp", LoginApp, { "client:load": true, "client:component-hydration": "load", "client:component-path": "/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/components/LoginApp.jsx", "client:component-export": "default" })} <p class="small" style="color:#fff; text-align:center; margin-top:10px; text-shadow:1px 1px 0 #000;">
books.nervyai.xyz · a simple manager for Nervy Books
</p> </div> </main> ` })}`;
}, "/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/pages/index.astro", void 0);

const $$file = "/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/pages/index.astro";
const $$url = "";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
