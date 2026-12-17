import { e as createComponent, k as renderComponent, r as renderTemplate, h as createAstro, m as maybeRenderHead } from '../chunks/astro/server_Ctvo2tiV.mjs';
import 'piccolore';
import { $ as $$Base } from '../chunks/Base_B_sKgpyO.mjs';
import { jsxs, jsx, Fragment } from 'react/jsx-runtime';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useDragControls, motion, animate, AnimatePresence } from 'motion/react';
import { g as getUserFromCookie } from '../chunks/auth_BbvgtnZ-.mjs';
export { renderers } from '../renderers.mjs';

function Window({
  id,
  title,
  icon,
  rect,
  minimized,
  maximized,
  z,
  desktopRef,
  onFocus,
  onMinimize,
  onMaximize,
  bodyClass = "",
  children
}) {
  const controls = useDragControls();
  if (minimized) return null;
  const titlebar = /* @__PURE__ */ jsxs(
    "div",
    {
      className: "window-titlebar",
      onPointerDown: (e) => {
        if (e.target.closest(".window-controls")) return;
        if (!maximized) controls.start(e);
      },
      onDoubleClick: (e) => {
        if (e.target.closest(".window-controls")) return;
        onMaximize();
      },
      title: maximized ? "Double-click to restore" : "Drag this blue bar to move the window",
      children: [
        /* @__PURE__ */ jsxs("span", { className: "window-title", children: [
          /* @__PURE__ */ jsx("span", { className: "window-icon", "aria-hidden": "true", children: icon }),
          /* @__PURE__ */ jsx("span", { className: "window-title-text", children: title })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "window-controls", children: [
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "win-btn",
              title: "Minimize",
              "aria-label": "Minimize",
              onClick: (e) => {
                e.stopPropagation();
                onMinimize();
              },
              children: "_"
            }
          ),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "win-btn",
              title: maximized ? "Restore" : "Maximize",
              "aria-label": maximized ? "Restore" : "Maximize",
              onClick: (e) => {
                e.stopPropagation();
                onMaximize();
              },
              children: maximized ? "❐" : "□"
            }
          )
        ] })
      ]
    }
  );
  const body = /* @__PURE__ */ jsx("div", { className: `window-body${bodyClass ? ` ${bodyClass}` : ""}`, children });
  if (maximized) {
    return /* @__PURE__ */ jsxs(
      "div",
      {
        className: "window is-maximized",
        style: { zIndex: z },
        onPointerDownCapture: () => onFocus(),
        children: [
          titlebar,
          body
        ]
      }
    );
  }
  return /* @__PURE__ */ jsxs(
    motion.div,
    {
      className: "window is-floating",
      style: {
        zIndex: z,
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h
      },
      drag: true,
      dragListener: false,
      dragControls: controls,
      dragMomentum: false,
      dragElastic: 0.02,
      dragConstraints: desktopRef,
      onPointerDownCapture: () => onFocus(),
      children: [
        titlebar,
        body
      ]
    }
  );
}

function fmtBytes$1(n) {
  if (n === null || n === void 0) return "n/a";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = Number(n);
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
function pct(value, total) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, value / total * 100));
}
function Gauge({ label, value, total, color, caption }) {
  const p = pct(value, total);
  const r = 42;
  const c = 2 * Math.PI * r;
  return /* @__PURE__ */ jsxs("div", { className: "gauge", children: [
    /* @__PURE__ */ jsxs("svg", { viewBox: "0 0 110 110", className: "gauge-svg", role: "img", "aria-label": `${label}: ${Math.round(p)}%`, children: [
      /* @__PURE__ */ jsx("circle", { cx: "55", cy: "55", r, fill: "none", stroke: "#b8b8b8", strokeWidth: "12" }),
      /* @__PURE__ */ jsx(
        motion.circle,
        {
          cx: "55",
          cy: "55",
          r,
          fill: "none",
          stroke: color,
          strokeWidth: "12",
          strokeLinecap: "round",
          strokeDasharray: c,
          initial: { strokeDashoffset: c },
          animate: { strokeDashoffset: c * (1 - p / 100) },
          transition: { duration: 0.7, ease: "easeOut" },
          transform: "rotate(-90 55 55)"
        }
      ),
      /* @__PURE__ */ jsxs("text", { x: "55", y: "52", textAnchor: "middle", className: "gauge-value", children: [
        Math.round(p),
        "%"
      ] }),
      /* @__PURE__ */ jsx("text", { x: "55", y: "68", textAnchor: "middle", className: "gauge-caption", children: caption })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "gauge-label", children: label })
  ] });
}
function Stat({ label, value, hint }) {
  return /* @__PURE__ */ jsxs("div", { className: "stat", children: [
    /* @__PURE__ */ jsx("div", { className: "stat-label", children: label }),
    /* @__PURE__ */ jsx("div", { className: "stat-value", children: value }),
    hint ? /* @__PURE__ */ jsx("div", { className: "stat-hint", children: hint }) : null
  ] });
}
function HealthPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const d = await res.json().catch(() => ({}));
        if (!alive) return;
        if (res.ok && d.ok) {
          setData(d);
          setError("");
        } else {
          setError(d.error || "Health check failed");
        }
      } catch {
        if (alive) setError("Network error while loading health data");
      }
    }
    load();
    const t = setInterval(load, 1e4);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  if (!data) {
    return /* @__PURE__ */ jsx("div", { className: "health", children: /* @__PURE__ */ jsx("div", { className: "health-loading", children: error || "Loading system health…" }) });
  }
  const backend = data.backend || {};
  const pod = backend.pod;
  const usage = backend.usage;
  const hostMem = data.host?.mem;
  const disk = data.booksDisk;
  const books = data.books || {};
  const online = pod?.ready || backend.reachable;
  const maxExt = books.byExt?.[0]?.count || 1;
  const memLimit = pod?.memLimitBytes || (usage?.memBytes ? hostMem?.total : null);
  const uptimeH = Math.floor((data.host?.uptime || 0) / 3600);
  return /* @__PURE__ */ jsxs("div", { className: "health", children: [
    /* @__PURE__ */ jsxs("div", { className: `health-pill ${online ? "is-ok" : "is-bad"}`, children: [
      /* @__PURE__ */ jsx("span", { className: "dot" }),
      "Books backend ",
      online ? "online" : "offline",
      pod ? ` · ${pod.ready ? "ready" : pod.phase} · ${pod.restarts} restart${pod.restarts === 1 ? "" : "s"}` : ""
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "gauges", children: [
      /* @__PURE__ */ jsx(
        Gauge,
        {
          label: "Backend RAM",
          value: usage?.memBytes || 0,
          total: memLimit || 0,
          color: "#000080",
          caption: usage?.memBytes ? fmtBytes$1(usage.memBytes) : "no metrics"
        }
      ),
      /* @__PURE__ */ jsx(
        Gauge,
        {
          label: "System RAM",
          value: hostMem?.used || 0,
          total: hostMem?.total || 0,
          color: "#008080",
          caption: `${fmtBytes$1(hostMem?.used)} / ${fmtBytes$1(hostMem?.total)}`
        }
      ),
      /* @__PURE__ */ jsx(
        Gauge,
        {
          label: "Books disk",
          value: disk?.used || 0,
          total: disk?.total || 0,
          color: "#800000",
          caption: `${fmtBytes$1(disk?.used)} / ${fmtBytes$1(disk?.total)}`
        }
      )
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "stat-grid", children: [
      /* @__PURE__ */ jsx(Stat, { label: "Backend CPU", value: usage?.cpuMilli != null ? `${usage.cpuMilli} m` : "n/a", hint: pod?.cpuLimitMilli ? `limit ${pod.cpuLimitMilli} m` : "" }),
      /* @__PURE__ */ jsx(Stat, { label: "Books files", value: books.files ?? 0, hint: books.truncated ? "scan capped" : "" }),
      /* @__PURE__ */ jsx(Stat, { label: "Folders", value: books.folders ?? 0 }),
      /* @__PURE__ */ jsx(Stat, { label: "Library size", value: fmtBytes$1(books.bytes) }),
      /* @__PURE__ */ jsx(Stat, { label: "Free disk", value: fmtBytes$1(disk?.free) }),
      /* @__PURE__ */ jsx(Stat, { label: "Host RAM free", value: fmtBytes$1(hostMem?.available) }),
      /* @__PURE__ */ jsx(Stat, { label: "Uptime", value: `${uptimeH}h` })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "bars-block", children: [
      /* @__PURE__ */ jsx("div", { className: "bars-title", children: "Files by format" }),
      (books.byExt || []).length === 0 ? /* @__PURE__ */ jsx("div", { className: "bars-empty", children: "No files yet." }) : /* @__PURE__ */ jsx("div", { className: "bars", children: books.byExt.map(({ ext, count }) => /* @__PURE__ */ jsxs("div", { className: "bar-row", children: [
        /* @__PURE__ */ jsx("span", { className: "bar-label", children: ext.toUpperCase() }),
        /* @__PURE__ */ jsx("div", { className: "bar-track", children: /* @__PURE__ */ jsx(
          motion.div,
          {
            className: "bar-fill",
            initial: { width: 0 },
            animate: { width: `${count / maxExt * 100}%` },
            transition: { duration: 0.5, ease: "easeOut" }
          }
        ) }),
        /* @__PURE__ */ jsx("span", { className: "bar-count", children: count })
      ] }, ext)) })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "health-foot", children: [
      pod ? `Node: ${pod.node || "n/a"} · ` : "",
      backend.k8sAvailable ? "live cluster metrics" : "cluster metrics unavailable",
      " · updates every 10s"
    ] })
  ] });
}

const GLYPHS = "!<>-_\\/[]{}—=+*^?#________";
function scrambled(target, progress) {
  const revealed = Math.floor(target.length * progress);
  return target.split("").map((ch, i) => {
    if (i < revealed || ch === " ") return ch;
    return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
  }).join("");
}
function useScramble(target, { duration = 1.5, delay = 0.2 } = {}) {
  const [text, setText] = useState(target);
  useEffect(() => {
    setText(scrambled(target, 0));
    const controls = animate(0, 1, {
      duration,
      delay,
      ease: "linear",
      onUpdate: (v) => setText(scrambled(target, v)),
      onComplete: () => setText(target)
    });
    return () => controls.stop();
  }, [target, duration, delay]);
  return text;
}
function WelcomeSplash({ username, onDone }) {
  const full = `Welcome ${username || "user"}`;
  const text = useScramble(full);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      document.documentElement.classList.remove("boot-welcome");
    }, 120);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setClosing(true), 2600);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!closing) return void 0;
    const t = setTimeout(onDone, 320);
    return () => clearTimeout(t);
  }, [closing, onDone]);
  return /* @__PURE__ */ jsxs(
    motion.div,
    {
      className: "welcome-screen",
      role: "status",
      "aria-live": "polite",
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0.25 },
      onClick: () => setClosing(true),
      children: [
        /* @__PURE__ */ jsxs(
          motion.div,
          {
            className: "welcome-window",
            initial: { opacity: 0, y: 10, scale: 0.97 },
            animate: { opacity: 1, y: 0, scale: 1 },
            transition: { duration: 0.28, ease: "easeOut" },
            children: [
              /* @__PURE__ */ jsxs("div", { className: "welcome-titlebar", children: [
                /* @__PURE__ */ jsx("span", { className: "welcome-title-label", children: "Welcome" }),
                /* @__PURE__ */ jsxs("span", { className: "welcome-title-buttons", "aria-hidden": "true", children: [
                  /* @__PURE__ */ jsx("span", { children: "_" }),
                  /* @__PURE__ */ jsx("span", { children: "□" }),
                  /* @__PURE__ */ jsx("span", { children: "✕" })
                ] })
              ] }),
              /* @__PURE__ */ jsxs("div", { className: "welcome-body", children: [
                /* @__PURE__ */ jsx("div", { className: "welcome-text", children: text }),
                /* @__PURE__ */ jsx("div", { className: "welcome-sub", children: "NervyAI Books Manager" }),
                /* @__PURE__ */ jsx("div", { className: "welcome-progress", "aria-hidden": "true", children: /* @__PURE__ */ jsx(
                  motion.div,
                  {
                    className: "welcome-progress-fill",
                    initial: { width: "8%" },
                    animate: { width: "100%" },
                    transition: { duration: 2.4, ease: "linear" }
                  }
                ) }),
                /* @__PURE__ */ jsx("div", { className: "welcome-actions", children: /* @__PURE__ */ jsx(
                  "button",
                  {
                    type: "button",
                    className: "welcome-btn",
                    onClick: (e) => {
                      e.stopPropagation();
                      setClosing(true);
                    },
                    children: "Continue"
                  }
                ) })
              ] })
            ]
          }
        ),
        /* @__PURE__ */ jsx("div", { className: "welcome-hint", children: "Old-school desktop · click anywhere to continue" })
      ]
    }
  );
}

function fmtBytes(n) {
  if (!n && n !== 0) return "";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}
function extOf(name) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}
const ICONS = {
  pdf: "📕",
  epub: "📗",
  cbz: "📚",
  cbr: "📚",
  zip: "🗜️",
  rar: "🗜️",
  "7z": "🗜️",
  mobi: "📘",
  azw3: "📘"
};
function iconFor(entry) {
  if (entry.type === "dir") return "📁";
  return ICONS[extOf(entry.name)] || "📄";
}
function buildTree(dirs) {
  const root = { name: "books", path: "", depth: 0, children: [] };
  const map = /* @__PURE__ */ new Map([["", root]]);
  for (const d of dirs) {
    const node = { ...d, children: [] };
    map.set(d.path, node);
    const idx = d.path.lastIndexOf("/");
    const parentPath = idx === -1 ? "" : d.path.slice(0, idx);
    const parent = map.get(parentPath) || root;
    parent.children.push(node);
  }
  return root;
}
function ancestorsOf(relPath) {
  const parts = (relPath || "").split("/").filter(Boolean);
  const out = [""];
  let acc = "";
  for (const p of parts) {
    acc = acc ? `${acc}/${p}` : p;
    out.push(acc);
  }
  return out;
}
function TreeNode({ node, level, currentPath, expanded, onToggle, onOpen }) {
  const hasChildren = node.children.length > 0;
  const isOpen = expanded.has(node.path);
  const active = currentPath === node.path;
  return /* @__PURE__ */ jsxs("div", { children: [
    /* @__PURE__ */ jsxs("div", { className: `tree-row${active ? " active" : ""}`, style: { paddingLeft: level * 12 }, children: [
      /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          className: "tree-caret",
          "aria-label": isOpen ? "Collapse" : "Expand",
          onClick: () => hasChildren && onToggle(node.path),
          disabled: !hasChildren,
          children: hasChildren ? isOpen ? "▾" : "▸" : "•"
        }
      ),
      /* @__PURE__ */ jsxs("button", { type: "button", className: "tree-label", onClick: () => onOpen(node.path), title: `/books/${node.path}`, children: [
        node.path === "" ? "🏠" : "📁",
        " ",
        node.name
      ] })
    ] }),
    /* @__PURE__ */ jsx(AnimatePresence, { initial: false, children: hasChildren && isOpen && /* @__PURE__ */ jsx(
      motion.div,
      {
        initial: { height: 0, opacity: 0 },
        animate: { height: "auto", opacity: 1 },
        exit: { height: 0, opacity: 0 },
        transition: { duration: 0.16 },
        style: { overflow: "hidden" },
        children: node.children.map((child) => /* @__PURE__ */ jsx(
          TreeNode,
          {
            node: child,
            level: level + 1,
            currentPath,
            expanded,
            onToggle,
            onOpen
          },
          child.path
        ))
      }
    ) })
  ] });
}
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[n];
}
function fuzzyScore(option, query) {
  const o = String(option).toLowerCase();
  const q = String(query).toLowerCase().trim();
  if (!q) return 1;
  if (o === q) return 100;
  if (o.startsWith(q)) return 90 - Math.min(10, o.length - q.length);
  const idx = o.indexOf(q);
  if (idx >= 0) return 80 - Math.min(10, idx);
  let best = 0;
  for (const token of o.split(/[^a-z0-9]+/).filter(Boolean)) {
    best = Math.max(best, 60 - levenshtein(token, q) * 8);
  }
  return Math.max(0, best);
}
function useClickOutside(ref, open, onClose) {
  useEffect(() => {
    if (!open) return void 0;
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) onClose();
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open, onClose, ref]);
}
function ValueInput({ value, onChange, options, placeholder, disabled }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  useClickOutside(wrapRef, open, () => setOpen(false));
  const matches = useMemo(() => {
    const scored = (options || []).map((option) => [option, fuzzyScore(option, value)]).filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
    return scored.map(([option]) => option);
  }, [options, value]);
  const exact = (options || []).some((o) => o.toLowerCase() === String(value).toLowerCase().trim());
  return /* @__PURE__ */ jsxs("div", { className: "meta-value", ref: wrapRef, children: [
    /* @__PURE__ */ jsx(
      "input",
      {
        className: "field",
        value,
        placeholder,
        disabled,
        onChange: (e) => onChange(e.target.value),
        onFocus: () => setOpen(true),
        onKeyDown: (e) => {
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter" && open) {
            e.preventDefault();
            setOpen(false);
          }
        }
      }
    ),
    open && (matches.length > 0 || String(value).trim()) ? /* @__PURE__ */ jsxs("ul", { className: "meta-value-list", children: [
      String(value).trim() && !exact ? /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsxs("button", { type: "button", className: "is-new", onClick: () => setOpen(false), children: [
        "+ Use “",
        value,
        "” (new)"
      ] }) }) : null,
      matches.map((option, i) => /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          className: i === 0 && !exact ? "is-nearest" : "",
          onClick: () => {
            onChange(option);
            setOpen(false);
          },
          children: option
        }
      ) }, option))
    ] }) : null
  ] });
}
function parseItems(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v));
    } catch {
    }
  }
  return raw.split(",").map((v) => v.trim()).filter(Boolean);
}
function ListInput({ value, onChange, options, placeholder, disabled }) {
  const items = parseItems(value);
  const commit = (next) => onChange(JSON.stringify(next));
  return /* @__PURE__ */ jsxs("div", { className: "meta-multi", children: [
    items.map((item, i) => /* @__PURE__ */ jsxs("div", { className: "meta-multi-row", children: [
      /* @__PURE__ */ jsx(
        ValueInput,
        {
          value: item,
          options,
          placeholder,
          disabled,
          onChange: (v) => {
            const next = [...items];
            next[i] = v;
            commit(next);
          }
        }
      ),
      /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          className: "btn danger",
          onClick: () => commit(items.filter((_, j) => j !== i)),
          disabled,
          "aria-label": "Remove value",
          children: "✕"
        }
      )
    ] }, i)),
    /* @__PURE__ */ jsx(
      "button",
      {
        type: "button",
        className: "btn meta-multi-add",
        onClick: () => commit([...items, ""]),
        disabled,
        children: "+ Add value"
      }
    )
  ] });
}
function MetaAdd({ catalog, rows, onAdd }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  useClickOutside(wrapRef, open, () => setOpen(false));
  const available = catalog.filter(
    (f) => f.key !== "orcid" && !rows.some((r) => r.key === f.key)
  );
  const list = available.map((f) => [f, fuzzyScore(`${f.label} ${f.key}`, query)]).filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]).map(([f]) => f);
  return /* @__PURE__ */ jsxs("div", { className: "meta-add", ref: wrapRef, children: [
    /* @__PURE__ */ jsx(
      "input",
      {
        className: "field",
        placeholder: "+ Add catalog field…",
        value: query,
        disabled: false,
        onChange: (e) => {
          setQuery(e.target.value);
          setOpen(true);
        },
        onFocus: () => setOpen(true)
      }
    ),
    open ? /* @__PURE__ */ jsxs("ul", { className: "meta-add-list", children: [
      list.map((f) => /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          onClick: () => {
            onAdd(f.key);
            setQuery("");
            setOpen(false);
          },
          children: [
            f.label,
            " ",
            /* @__PURE__ */ jsx("span", { children: f.key })
          ]
        }
      ) }, f.key)),
      list.length === 0 ? /* @__PURE__ */ jsx("li", { className: "meta-add-empty", children: "No matches" }) : null
    ] }) : null
  ] });
}
const WINDOW_DEFS = [
  { id: "files", title: "File Explorer", icon: "🗂️" },
  { id: "health", title: "System Health", icon: "📊" },
  { id: "folder", title: "New Folder", icon: "📁" },
  { id: "upload", title: "Upload Books", icon: "⬆️" },
  { id: "users", title: "Users", icon: "👥" },
  { id: "item", title: "Cover & Metadata", icon: "🏷️" }
];
const INITIAL_WINDOWS = {
  files: { min: false, max: false },
  health: { min: false, max: false },
  folder: { min: false, max: false },
  upload: { min: false, max: false },
  users: { min: false, max: false },
  item: { min: false, max: false }
};
function parseListValue(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return [];
  if (value.startsWith("[")) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {
    }
  }
  return value.split(",").map((v) => v.trim()).filter(Boolean);
}
function parseMetaValue(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return "";
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (value === "true" || value === "false") return value === "true";
  if (value.startsWith("[") && value.endsWith("]") || value.startsWith("{") && value.endsWith("}")) {
    try {
      return JSON.parse(value);
    } catch {
    }
  }
  return value;
}
function ManagerApp({ user }) {
  const [path, setPath] = useState("");
  const [entries, setEntries] = useState([]);
  const [parent, setParent] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [dirs, setDirs] = useState([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [expanded, setExpanded] = useState(() => /* @__PURE__ */ new Set([""]));
  const [destPath, setDestPath] = useState(null);
  const [subName, setSubName] = useState("");
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [moveDest, setMoveDest] = useState("");
  const [moving, setMoving] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState({});
  const [busyConvert, setBusyConvert] = useState({});
  const [uploading, setUploading] = useState(false);
  const [uploadResults, setUploadResults] = useState([]);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [users, setUsers] = useState([]);
  const [itemTarget, setItemTarget] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemInfo, setItemInfo] = useState(null);
  const [itemDesc, setItemDesc] = useState("");
  const [metaRows, setMetaRows] = useState([]);
  const [metaCatalog, setMetaCatalog] = useState([]);
  const [metaValues, setMetaValues] = useState({});
  const [metaModes, setMetaModes] = useState({});
  const [orcids, setOrcids] = useState({});
  const [coverFile, setCoverFile] = useState(null);
  const [itemBusy, setItemBusy] = useState(false);
  const coverInputRef = useRef(null);
  async function loadUsers() {
    try {
      const res = await fetch("/api/users");
      const data = await res.json();
      if (res.ok) setUsers(data.users || []);
    } catch {
    }
  }
  useEffect(() => {
    loadUsers();
  }, []);
  useEffect(() => {
    fetch("/api/meta-fields").then((r) => r.json()).then((d) => setMetaCatalog(d.fields || [])).catch(() => {
    });
    fetch("/api/meta-values").then((r) => r.json()).then((d) => {
      const values = {};
      const modes = {};
      for (const field of d.fields || []) {
        values[field.key] = (field.values || []).map((v) => v.value);
        modes[field.key] = field.filterMode || "facet";
      }
      setMetaValues(values);
      setMetaModes(modes);
      setMetaCatalog((prev) => {
        const known = new Set(prev.map((f) => f.key));
        const extra = (d.fields || []).filter((f) => !known.has(f.key)).map((f) => ({ key: f.key, label: f.label, valueType: f.valueType }));
        return [...prev, ...extra];
      });
    }).catch(() => {
    });
  }, []);
  const fileInputRef = useRef(null);
  useEffect(() => {
    try {
      const pending = sessionStorage.getItem("nvmgr:welcome");
      if (pending) {
        sessionStorage.removeItem("nvmgr:welcome");
        setShowWelcome(true);
      }
    } catch {
    }
  }, []);
  const areaRef = useRef(null);
  const [desk, setDesk] = useState({ w: 1280, h: 720 });
  const [wins, setWins] = useState(INITIAL_WINDOWS);
  const [stack, setStack] = useState(["upload", "folder", "health", "files", "users", "item"]);
  const compact = desk.w < 860;
  const pathRef = useRef(path);
  useEffect(() => {
    pathRef.current = path;
  }, [path]);
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return void 0;
    const measure = () => {
      setDesk({ w: el.clientWidth, h: el.clientHeight });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const layout = useMemo(() => {
    const pad = 12;
    const gap = 10;
    const w = Math.max(320, desk.w);
    const h = Math.max(320, desk.h);
    const leftW = Math.round((w - pad * 2 - gap) * (w < 1180 ? 0.56 : 0.6));
    const rx = pad + leftW + gap;
    const rw = Math.max(260, w - rx - pad);
    const full = h - pad * 2;
    const h1 = Math.round(full * 0.2);
    const h2 = Math.round(full * 0.12);
    const h3 = Math.round(full * 0.12);
    const h4 = Math.round(full * 0.24);
    const h5 = Math.max(150, full - h1 - h2 - h3 - h4 - gap * 4);
    return {
      files: { x: pad, y: pad, w: leftW, h: full },
      health: { x: rx, y: pad, w: rw, h: h1 },
      folder: { x: rx, y: pad + h1 + gap, w: rw, h: h2 },
      upload: { x: rx, y: pad + h1 + h2 + gap * 2, w: rw, h: h3 },
      users: { x: rx, y: pad + h1 + h2 + h3 + gap * 3, w: rw, h: h4 },
      item: { x: rx, y: pad + h1 + h2 + h3 + h4 + gap * 4, w: rw, h: h5 }
    };
  }, [desk]);
  useEffect(() => {
    if (compact) {
      setWins({
        files: { min: false, max: true },
        health: { min: true, max: false },
        folder: { min: true, max: false },
        upload: { min: true, max: false },
        users: { min: true, max: false },
        item: { min: true, max: false }
      });
      setStack(["folder", "upload", "health", "files", "users", "item"]);
    } else {
      setWins(INITIAL_WINDOWS);
      setStack(["upload", "folder", "health", "files", "users", "item"]);
    }
  }, [compact]);
  function focusWindow(id) {
    setStack((s) => [...s.filter((x) => x !== id), id]);
    setWins((w) => {
      const next = { ...w };
      if (next[id]?.min) next[id] = { ...next[id], min: false };
      if (compact) {
        for (const def of WINDOW_DEFS) {
          if (def.id === id) next[def.id] = { min: false, max: true };
          else next[def.id] = { ...next[def.id], min: true };
        }
      }
      return next;
    });
  }
  function minimizeWindow(id) {
    setWins((w) => ({ ...w, [id]: { ...w[id], min: true } }));
  }
  function maximizeWindow(id) {
    setWins((w) => ({ ...w, [id]: { ...w[id], max: !w[id].max } }));
    if (!compact) focusWindow(id);
  }
  async function load(p = path) {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch(`/api/list?path=${encodeURIComponent(p)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "list_failed");
      setEntries(data.entries || []);
      setParent(data.parent);
      setPath(data.path || "");
      setSelected(null);
      return true;
    } catch (e) {
      setErr("Could not list this folder. " + (e.message || ""));
      return false;
    } finally {
      setLoading(false);
    }
  }
  async function loadTree() {
    setTreeLoading(true);
    try {
      const res = await fetch("/api/tree");
      const data = await res.json();
      if (res.ok && data.ok) setDirs(data.dirs || []);
    } catch {
    } finally {
      setTreeLoading(false);
    }
  }
  function expandAncestors(relPath) {
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const a of ancestorsOf(relPath)) next.add(a);
      return next;
    });
  }
  useEffect(() => {
    load("");
    loadTree();
  }, []);
  useEffect(() => {
    let es;
    try {
      es = new EventSource("/api/events");
      const onRefresh = () => {
        load(pathRef.current);
        loadTree();
      };
      es.addEventListener("refresh", onRefresh);
      es.onerror = () => {
      };
      return () => {
        es.removeEventListener("refresh", onRefresh);
        es.close();
      };
    } catch {
      return () => {
      };
    }
  }, []);
  useEffect(() => {
    expandAncestors(path);
  }, [path]);
  const breadcrumbs = useMemo(() => {
    const out = [{ label: "books", path: "" }];
    let acc = "";
    for (const p of path ? path.split("/").filter(Boolean) : []) {
      acc = acc ? `${acc}/${p}` : p;
      out.push({ label: p, path: acc });
    }
    return out;
  }, [path]);
  const tree = useMemo(() => buildTree(dirs), [dirs]);
  async function openPath(p) {
    if (p === path) return;
    const from = path;
    const ok = await load(p);
    if (ok && from !== p) setHistory((h) => [...h, from]);
  }
  function goBack() {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    load(prev);
  }
  function toggleNode(p) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  }
  function onPickFiles(fileList) {
    const arr = Array.from(fileList || []).map((file) => ({ file, target: "" }));
    if (!arr.length) return;
    const merged = [...pendingFiles, ...arr].slice(0, 5);
    setPendingFiles(merged);
    if (arr.length + pendingFiles.length > 5) {
      setErr("Maximum 5 files per upload. Only the first 5 were kept.");
    } else {
      setErr("");
    }
  }
  function removePending(idx) {
    setPendingFiles((f) => f.filter((_, i) => i !== idx));
  }
  function setPendingTarget(idx, value) {
    setPendingFiles((files) => files.map((f, i) => i === idx ? { ...f, target: value } : f));
  }
  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    onPickFiles(e.dataTransfer.files);
  }
  async function upload() {
    if (!pendingFiles.length) return;
    setUploading(true);
    setErr("");
    setMsg("");
    setUploadResults([]);
    try {
      const fd = new FormData();
      fd.set("path", path);
      for (const item of pendingFiles) fd.append("files", item.file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      const results = data.results || [];
      setUploadResults(results);
      if (data.ok) {
        let converted = 0;
        for (let i = 0; i < results.length; i++) {
          const r = results[i];
          const target = pendingFiles[i]?.target;
          if (!r.ok || !target) continue;
          const rel = path ? `${path}/${r.name}` : r.name;
          try {
            const cres = await fetch("/api/convert", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ path: rel, target })
            });
            const cdata = await cres.json();
            if (cres.ok && cdata.ok) converted += 1;
          } catch {
          }
        }
        setMsg(
          `Upload finished: ${data.okCount} ok, ${data.failCount} failed${converted ? `, ${converted} converted` : ""}.`
        );
        setPendingFiles([]);
        if (fileInputRef.current) fileInputRef.current.value = "";
        await load(path);
      } else {
        setErr(`Upload failed or partial. ${data.failCount || 0} file(s) rejected.`);
      }
      await loadTree();
    } catch {
      setErr("Upload error.");
    } finally {
      setUploading(false);
    }
  }
  async function deleteSelected() {
    if (!selected) return;
    const what = selected.type === "dir" ? "folder" : "file";
    if (!window.confirm(`Delete ${what} "${selected.name}"? This cannot be undone.`)) return;
    setErr("");
    setMsg("");
    setDeleting(true);
    try {
      const res = await fetch("/api/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: selected.relPath })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "delete_failed");
      setMsg(`Deleted: ${selected.relPath}`);
      setSelected(null);
      await load(path);
      await loadTree();
    } catch (e) {
      setErr("Could not delete. " + (e.message || ""));
    } finally {
      setDeleting(false);
    }
  }
  async function moveSelected() {
    if (!selected || !moveDest) return;
    setErr("");
    setMsg("");
    setMoving(true);
    try {
      const res = await fetch("/api/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: selected.relPath, to: moveDest === "." ? "" : moveDest })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "move_failed");
      setMsg(`Moved: ${selected.relPath} → ${data.path}`);
      setSelected(null);
      setMoveDest("");
      await load(path);
      await loadTree();
    } catch (e) {
      setErr("Could not move. " + (e.message || ""));
    } finally {
      setMoving(false);
    }
  }
  async function createSubfolder() {
    if (destPath === null) {
      setErr("Select a destination folder first.");
      return;
    }
    const name = subName.trim();
    if (!name) {
      setErr("Type a name for the folder.");
      return;
    }
    setCreating(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/mkdir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: destPath, name })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "mkdir_failed");
      const childPath = destPath ? `${destPath}/${data.name}` : data.name;
      setMsg(`Folder created: /books/${childPath}`);
      setSubName("");
      setDestPath(childPath);
      expandAncestors(childPath);
      await loadTree();
      if (path === destPath) await load(path);
    } catch (e) {
      setErr("Could not create the folder. " + (e.message || ""));
    } finally {
      setCreating(false);
    }
  }
  async function convert(relPath, name) {
    const target = selectedTargets[relPath];
    if (!target) {
      setErr("Choose a target format.");
      return;
    }
    setBusyConvert((m) => ({ ...m, [relPath]: true }));
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: relPath, target })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "convert_failed");
      setMsg(
        data.pending ? `Conversion started: ${name} -> ${data.output}` : `Converted: ${name} -> ${data.output} (original removed)`
      );
      await load(path);
    } catch (e) {
      setErr(`Could not convert ${name}. (${e.message || "error"})`);
    } finally {
      setBusyConvert((m) => ({ ...m, [relPath]: false }));
    }
  }
  async function loadItem(target) {
    setItemTarget(target);
    setErr("");
    setMsg("");
    if (!target) return;
    const [kind, ...rest] = target.split(":");
    const rel = rest.join(":");
    setItemBusy(true);
    try {
      const res = await fetch(`/api/item?kind=${encodeURIComponent(kind)}&path=${encodeURIComponent(rel)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "load_failed");
      setItemInfo({ kind, ...data });
      setItemName(
        kind === "folder" ? data.name || data.path.split("/").pop() : (data.path.split("/").pop() || "").replace(/\.[^.]+$/, "")
      );
      setItemDesc(data.description || "");
      const raw = data.metadata || {};
      setMetaRows(
        Object.entries(raw).filter(([key]) => key !== "orcid").map(([key, value]) => ({
          key,
          value: Array.isArray(value) || value && typeof value === "object" ? JSON.stringify(value) : String(value ?? "")
        }))
      );
      const authorName = String(raw.author || "").split(",")[0].trim();
      if (raw.orcid && typeof raw.orcid === "object" && !Array.isArray(raw.orcid)) {
        setOrcids(raw.orcid);
      } else if (typeof raw.orcid === "string" && authorName) {
        setOrcids({ [authorName]: raw.orcid });
      } else {
        setOrcids({});
      }
      setCoverFile(null);
      if (coverInputRef.current) coverInputRef.current.value = "";
    } catch (e2) {
      setItemInfo(null);
      setErr(String(e2.message || e2));
    } finally {
      setItemBusy(false);
    }
  }
  async function refreshMetaValues() {
    try {
      const res = await fetch("/api/meta-values");
      const d = await res.json();
      const values = {};
      const modes = {};
      for (const f of d.fields || []) {
        values[f.key] = (f.values || []).map((v) => v.value);
        modes[f.key] = f.filterMode || "facet";
      }
      setMetaValues(values);
      setMetaModes(modes);
    } catch {
    }
  }
  async function saveItemMeta(e) {
    e.preventDefault();
    if (!itemInfo) return;
    setErr("");
    setMsg("");
    setItemBusy(true);
    try {
      const metadata = {};
      for (const row of metaRows) {
        const key = row.key.trim();
        if (!key) continue;
        const field = metaCatalog.find((f) => f.key === key);
        metadata[key] = field?.valueType === "list" ? parseListValue(row.value) : parseMetaValue(row.value);
      }
      const authorNames = [
        ...metaRows.filter((r) => r.key === "author").flatMap((r) => String(r.value).split(",")),
        ...metaRows.filter((r) => r.key === "coauthors").flatMap((r) => String(r.value).split(","))
      ].map((n) => n.trim()).filter(Boolean);
      const orcidMap = Object.fromEntries(
        Object.entries(orcids).map(([name, value]) => [name, String(value || "").trim()]).filter(([name, value]) => value && authorNames.includes(name))
      );
      if (Object.keys(orcidMap).length) metadata.orcid = orcidMap;
      const remove = Object.keys(itemInfo.metadata || {}).filter((k) => !(k in metadata));
      const payload = { kind: itemInfo.kind, path: itemInfo.path, description: itemDesc };
      if (itemInfo.kind !== "folder") {
        payload.metadata = metadata;
        payload.remove = remove;
      }
      const res = await fetch("/api/item", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "save_failed");
      setItemInfo({ ...itemInfo, metadata: data.metadata, description: itemDesc });
      await refreshMetaValues();
      setMsg("Metadata saved");
    } catch (e2) {
      setErr(String(e2.message || e2));
    } finally {
      setItemBusy(false);
    }
  }
  async function renameItem() {
    if (!itemInfo || !itemName.trim()) return;
    setErr("");
    setMsg("");
    setItemBusy(true);
    try {
      const res = await fetch("/api/rename", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: itemInfo.kind,
          path: itemInfo.path,
          name: itemName.trim(),
          description: itemDesc
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "rename_failed");
      const oldPath = itemInfo.path;
      const newPath = data.path;
      const rebased = path === oldPath ? newPath : path.startsWith(oldPath + "/") ? newPath + path.slice(oldPath.length) : path;
      await loadItem(`${itemInfo.kind}:${newPath}`);
      if (rebased !== path) await openPath(rebased);
      else {
        await load(path);
        await loadTree();
      }
      setMsg(`Renamed to ${newPath}`);
    } catch (e) {
      setErr("Could not rename. " + (e.message || ""));
    } finally {
      setItemBusy(false);
    }
  }
  async function uploadItemCover() {
    if (!itemInfo || !coverFile) return;
    setErr("");
    setMsg("");
    setItemBusy(true);
    try {
      const fd = new FormData();
      fd.append("kind", itemInfo.kind);
      fd.append("path", itemInfo.path);
      fd.append("file", coverFile);
      const res = await fetch("/api/cover", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "cover_failed");
      setMsg("Cover updated");
      await loadItem(`${itemInfo.kind}:${itemInfo.path}`);
    } catch (e2) {
      setErr(String(e2.message || e2));
    } finally {
      setItemBusy(false);
    }
  }
  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/";
  }
  const allowedFor = (name) => {
    const map = {
      pdf: ["epub", "cbz"],
      epub: ["pdf"],
      cbz: ["pdf", "epub"],
      cbr: ["pdf", "epub"],
      zip: ["pdf", "epub"],
      rar: ["pdf", "epub"],
      mobi: ["epub", "pdf"],
      azw3: ["epub", "pdf"]
    };
    return map[extOf(name)] || [];
  };
  const destSelectValue = destPath === null ? "" : destPath === "" ? "." : destPath;
  const destLabel = destPath === null ? "none" : `/books${destPath ? "/" + destPath : ""}`;
  const activeId = stack[stack.length - 1];
  const filesWindow = /* @__PURE__ */ jsxs("div", { className: "explorer", children: [
    /* @__PURE__ */ jsxs("div", { className: "explorer-toolbar", children: [
      /* @__PURE__ */ jsx("button", { className: "btn", onClick: goBack, disabled: history.length === 0, title: "Back", children: "← Back" }),
      /* @__PURE__ */ jsx("button", { className: "btn", onClick: () => load(parent ?? ""), disabled: parent === null, title: "Up one level", children: "⬆ Up" }),
      /* @__PURE__ */ jsx("button", { className: "btn", onClick: () => openPath(""), disabled: path === "", title: "Go to root", children: "🏠 Root" }),
      /* @__PURE__ */ jsx("button", { className: "btn", onClick: () => load(path), disabled: loading, title: "Refresh", children: "⟲ Refresh" }),
      /* @__PURE__ */ jsx("button", { className: "btn", onClick: loadTree, disabled: treeLoading, title: "Reload the folder index", children: "🗂️ Index" }),
      /* @__PURE__ */ jsx("span", { className: "toolbar-selection", title: selected?.relPath || "", children: selected ? `${selected.type === "dir" ? "📁" : "📄"} ${selected.name}` : "Nothing selected" }),
      /* @__PURE__ */ jsx(
        "button",
        {
          className: "btn",
          onClick: () => selected?.type === "dir" && openPath(selected.relPath),
          disabled: !selected || selected.type !== "dir",
          title: "Open the selected folder",
          children: "📂 Open"
        }
      ),
      /* @__PURE__ */ jsx(
        "button",
        {
          className: "btn danger",
          onClick: deleteSelected,
          disabled: !selected || deleting,
          title: "Delete the selected file or folder",
          children: deleting ? "Deleting…" : "🗑 Delete"
        }
      )
    ] }),
    /* @__PURE__ */ jsx("div", { className: "explorer-path", children: breadcrumbs.map((b, i) => /* @__PURE__ */ jsxs("span", { className: "crumb", children: [
      i > 0 ? /* @__PURE__ */ jsx("span", { className: "crumb-sep", children: "\\" }) : null,
      /* @__PURE__ */ jsx("button", { className: "btn crumb-btn", onClick: () => openPath(b.path), disabled: b.path === path, children: b.label })
    ] }, b.path + i)) }),
    /* @__PURE__ */ jsxs("div", { className: "explorer-body", children: [
      /* @__PURE__ */ jsxs("aside", { className: "explorer-sidebar", children: [
        /* @__PURE__ */ jsx("div", { className: "sidebar-title", children: "Folder index" }),
        /* @__PURE__ */ jsx(
          TreeNode,
          {
            node: tree,
            level: 0,
            currentPath: path,
            expanded,
            onToggle: toggleNode,
            onOpen: openPath
          }
        ),
        dirs.length === 0 && !treeLoading ? /* @__PURE__ */ jsx("div", { className: "small muted", style: { padding: 6 }, children: "No folders yet." }) : null
      ] }),
      /* @__PURE__ */ jsx("div", { className: "explorer-main", children: /* @__PURE__ */ jsx(AnimatePresence, { mode: "wait", initial: false, children: /* @__PURE__ */ jsxs(
        motion.div,
        {
          className: "icon-grid",
          initial: { opacity: 0, x: 18 },
          animate: { opacity: 1, x: 0 },
          exit: { opacity: 0, x: -18 },
          transition: { duration: 0.15 },
          children: [
            entries.map((e, i) => /* @__PURE__ */ jsxs(
              motion.button,
              {
                type: "button",
                className: `tile${selected?.relPath === e.relPath ? " selected" : ""}`,
                onClick: () => setSelected(e),
                onDoubleClick: () => e.type === "dir" ? openPath(e.relPath) : setSelected(e),
                whileHover: { y: -2 },
                whileTap: { scale: 0.96 },
                initial: { opacity: 0, y: 8 },
                animate: { opacity: 1, y: 0 },
                transition: { duration: 0.18, delay: Math.min(i * 0.012, 0.12) },
                children: [
                  /* @__PURE__ */ jsx("span", { className: "tile-icon", "aria-hidden": "true", children: iconFor(e) }),
                  /* @__PURE__ */ jsx("span", { className: "tile-name", children: e.name }),
                  e.type === "dir" ? /* @__PURE__ */ jsx("span", { className: "tile-meta", children: "folder" }) : /* @__PURE__ */ jsxs("span", { className: "tile-meta", children: [
                    /* @__PURE__ */ jsx("span", { className: "tile-ext", children: e.ext ? e.ext.slice(1) : "file" }),
                    " ",
                    fmtBytes(e.size)
                  ] })
                ]
              },
              e.relPath
            )),
            entries.length === 0 && /* @__PURE__ */ jsxs("div", { className: "explorer-empty", children: [
              "This folder is empty.",
              /* @__PURE__ */ jsx("br", {}),
              "Upload books or create a subfolder."
            ] })
          ]
        },
        path || "__root__"
      ) }) })
    ] }),
    /* @__PURE__ */ jsx(AnimatePresence, { initial: false, children: selected ? /* @__PURE__ */ jsxs(
      motion.div,
      {
        className: "details-bar",
        initial: { height: 0, opacity: 0 },
        animate: { height: "auto", opacity: 1 },
        exit: { height: 0, opacity: 0 },
        transition: { duration: 0.16 },
        style: { overflow: "hidden" },
        children: [
          /* @__PURE__ */ jsx("span", { className: "tile-icon", style: { fontSize: 24 }, "aria-hidden": "true", children: iconFor(selected) }),
          /* @__PURE__ */ jsxs("div", { className: "details-text", children: [
            /* @__PURE__ */ jsx("div", { className: "small", style: { fontWeight: "bold" }, children: selected.name }),
            /* @__PURE__ */ jsxs("div", { className: "small muted", children: [
              (selected.ext || "").replace(".", "").toUpperCase() || "file",
              " · ",
              fmtBytes(selected.size)
            ] })
          ] }),
          allowedFor(selected.name).length > 0 ? /* @__PURE__ */ jsxs(Fragment, { children: [
            /* @__PURE__ */ jsxs(
              "select",
              {
                className: "field details-select",
                value: selectedTargets[selected.relPath] || "",
                onChange: (ev) => setSelectedTargets((m) => ({ ...m, [selected.relPath]: ev.target.value })),
                children: [
                  /* @__PURE__ */ jsx("option", { value: "", children: "Convert to…" }),
                  allowedFor(selected.name).map((t) => /* @__PURE__ */ jsx("option", { value: t, children: t.toUpperCase() }, t))
                ]
              }
            ),
            /* @__PURE__ */ jsx(
              "button",
              {
                className: "btn primary",
                disabled: busyConvert[selected.relPath] || !selectedTargets[selected.relPath],
                onClick: () => convert(selected.relPath, selected.name),
                children: busyConvert[selected.relPath] ? "Converting…" : "Convert"
              }
            )
          ] }) : /* @__PURE__ */ jsx("span", { className: "small muted", children: "No conversion available" }),
          /* @__PURE__ */ jsxs("div", { className: "move-row", children: [
            /* @__PURE__ */ jsxs(
              "select",
              {
                className: "field details-select",
                value: moveDest,
                onChange: (e) => setMoveDest(e.target.value),
                disabled: moving,
                "aria-label": "Destination folder",
                children: [
                  /* @__PURE__ */ jsx("option", { value: "", children: "Move to…" }),
                  /* @__PURE__ */ jsx("option", { value: ".", children: "🏠 /books (root)" }),
                  dirs.filter((d) => {
                    const parent2 = selected.relPath.includes("/") ? selected.relPath.slice(0, selected.relPath.lastIndexOf("/")) : "";
                    if (d.path === parent2) return false;
                    if (d.path === selected.relPath) return false;
                    if (selected.type === "dir" && d.path.startsWith(selected.relPath + "/")) return false;
                    return true;
                  }).map((d) => /* @__PURE__ */ jsxs("option", { value: d.path, children: [
                    " ".repeat(Math.max(0, d.depth - 1) * 3),
                    "📁 ",
                    d.name
                  ] }, d.path))
                ]
              }
            ),
            /* @__PURE__ */ jsx("button", { className: "btn", onClick: moveSelected, disabled: moving || !moveDest, children: moving ? "Moving…" : "Move" })
          ] }),
          /* @__PURE__ */ jsx("button", { className: "btn", onClick: () => setSelected(null), children: "Close" })
        ]
      }
    ) : null })
  ] });
  const folderWindow = /* @__PURE__ */ jsxs("form", { className: "panel-body", onSubmit: (e) => {
    e.preventDefault();
    createSubfolder();
  }, children: [
    /* @__PURE__ */ jsx("label", { className: "label", htmlFor: "destFolder", children: "1. Select the destination folder" }),
    /* @__PURE__ */ jsxs(
      "select",
      {
        id: "destFolder",
        className: "field",
        value: destSelectValue,
        onChange: (e) => {
          const v = e.target.value;
          setDestPath(v === "" ? null : v === "." ? "" : v);
        },
        children: [
          /* @__PURE__ */ jsx("option", { value: "", children: "— Select a folder —" }),
          /* @__PURE__ */ jsx("option", { value: ".", children: "🏠 /books (root)" }),
          dirs.map((d) => /* @__PURE__ */ jsxs("option", { value: d.path, children: [
            " ".repeat(Math.max(0, d.depth - 1) * 3),
            "📁 ",
            d.name
          ] }, d.path))
        ]
      }
    ),
    /* @__PURE__ */ jsxs("div", { className: "form-row", children: [
      /* @__PURE__ */ jsx("button", { type: "button", className: "btn", onClick: () => setDestPath(path), children: "Use current folder" }),
      /* @__PURE__ */ jsx("button", { type: "button", className: "btn", onClick: loadTree, disabled: treeLoading, children: treeLoading ? "Loading…" : "Reload list" })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "small folder-hint", children: [
      "Destination: ",
      /* @__PURE__ */ jsx("b", { children: destLabel })
    ] }),
    /* @__PURE__ */ jsx("label", { className: "label", htmlFor: "subName", style: { marginTop: 10 }, children: "2. Folder name" }),
    /* @__PURE__ */ jsx(
      "input",
      {
        id: "subName",
        className: "field",
        value: subName,
        onChange: (e) => setSubName(e.target.value),
        placeholder: "e.g. Volume 02",
        disabled: destPath === null
      }
    ),
    /* @__PURE__ */ jsx("div", { className: "form-row", children: /* @__PURE__ */ jsx("button", { className: "btn primary", type: "submit", disabled: creating || destPath === null || !subName.trim(), children: "Create folder" }) }),
    /* @__PURE__ */ jsx("p", { className: "small muted", style: { margin: "8px 0 0" }, children: "The list includes nested subfolders. After creating one it stays selected, so you can keep nesting." })
  ] });
  const uploadWindow = /* @__PURE__ */ jsxs("div", { className: "panel-body", children: [
    /* @__PURE__ */ jsxs(
      "div",
      {
        onDragOver: (e) => {
          e.preventDefault();
          setDragOver(true);
        },
        onDragLeave: () => setDragOver(false),
        onDrop,
        className: "win-inset dropzone",
        style: { background: dragOver ? "#ffffcc" : "#fff" },
        children: [
          /* @__PURE__ */ jsx("div", { style: { fontSize: 26, marginBottom: 6 }, children: "📄⬇️" }),
          /* @__PURE__ */ jsx("div", { style: { fontWeight: "bold" }, children: "Drag your books here (PDF, EPUB, CBZ, CBR…)" }),
          /* @__PURE__ */ jsx("div", { className: "small muted", style: { margin: "6px 0" }, children: "or" }),
          /* @__PURE__ */ jsx(
            "input",
            {
              ref: fileInputRef,
              type: "file",
              multiple: true,
              accept: ".pdf,.epub,.cbz,.cbr,.zip,.rar,.7z,.mobi,.azw3",
              onChange: (e) => onPickFiles(e.target.files)
            }
          ),
          /* @__PURE__ */ jsx("div", { className: "small muted", style: { marginTop: 8 }, children: "Max 5 files per upload. Real type is validated and suspicious files are blocked." }),
          /* @__PURE__ */ jsxs("div", { className: "small muted", style: { marginTop: 4 }, children: [
            "Destination: ",
            /* @__PURE__ */ jsxs("b", { children: [
              "/books",
              path ? "/" + path : ""
            ] })
          ] })
        ]
      }
    ),
    pendingFiles.length > 0 && /* @__PURE__ */ jsxs("div", { style: { marginTop: 8 }, children: [
      /* @__PURE__ */ jsxs("div", { className: "small", style: { fontWeight: "bold", marginBottom: 4 }, children: [
        "Pending (",
        pendingFiles.length,
        "/5):"
      ] }),
      pendingFiles.map((item, i) => /* @__PURE__ */ jsxs("div", { className: "pending-row", children: [
        /* @__PURE__ */ jsxs("span", { className: "pending-name", children: [
          item.file.name,
          " ",
          /* @__PURE__ */ jsxs("span", { className: "muted", children: [
            "(",
            fmtBytes(item.file.size),
            ")"
          ] })
        ] }),
        /* @__PURE__ */ jsxs(
          "select",
          {
            className: "field",
            value: item.target,
            onChange: (e) => setPendingTarget(i, e.target.value),
            children: [
              /* @__PURE__ */ jsx("option", { value: "", children: "Keep format" }),
              allowedFor(item.file.name).map((t) => /* @__PURE__ */ jsxs("option", { value: t, children: [
                "Convert to ",
                t.toUpperCase()
              ] }, t))
            ]
          }
        ),
        /* @__PURE__ */ jsx("button", { type: "button", className: "btn", onClick: () => removePending(i), children: "Remove" })
      ] }, i)),
      /* @__PURE__ */ jsxs("div", { className: "form-row", children: [
        /* @__PURE__ */ jsx("button", { className: "btn primary", type: "button", onClick: upload, disabled: uploading, children: uploading ? "Processing…" : "Confirm (upload / convert)" }),
        /* @__PURE__ */ jsx(
          "button",
          {
            className: "btn",
            type: "button",
            onClick: () => {
              setPendingFiles([]);
              if (fileInputRef.current) fileInputRef.current.value = "";
            },
            disabled: uploading,
            children: "Clear"
          }
        )
      ] })
    ] }),
    uploadResults.length > 0 && /* @__PURE__ */ jsx("div", { className: "win-inset upload-results", children: uploadResults.map((r, i) => /* @__PURE__ */ jsxs("div", { className: "small", style: { color: r.ok ? "#006400" : "#8b0000" }, children: [
      r.ok ? "✔" : "✖",
      " ",
      r.name,
      " ",
      r.error ? `- ${r.error}` : ""
    ] }, i)) }),
    /* @__PURE__ */ jsx("div", { className: "small muted", style: { marginTop: 8 }, children: "Conversions: PDF→EPUB/CBZ, EPUB/MOBI/AZW3→PDF/EPUB/CBZ, CBZ/CBR/ZIP/RAR→PDF/EPUB. Heavy files are optimized. After uploading, refresh the library in Nervy Books." })
  ] });
  const itemTargets = [
    ...path ? [{ value: `folder:${path}`, label: `▸ /${path} (current folder)` }] : [],
    ...entries.map((e) => ({
      value: `${e.type === "dir" ? "folder" : "book"}:${e.relPath}`,
      label: `${e.type === "dir" ? "📁" : "📄"} ${e.name}`
    }))
  ];
  const usersWindow = /* @__PURE__ */ jsxs("div", { className: "panel-body", children: [
    /* @__PURE__ */ jsx("label", { className: "label", children: "Users with access to mbooks" }),
    /* @__PURE__ */ jsxs("div", { className: "user-list", children: [
      users.map((u) => /* @__PURE__ */ jsxs("div", { className: "user-select", children: [
        /* @__PURE__ */ jsx("span", { className: "user-select-name", children: u.displayName || u.username }),
        /* @__PURE__ */ jsx("span", { className: "badge", children: u.role }),
        !u.isActive ? /* @__PURE__ */ jsx("span", { className: "badge user-off", children: "off" }) : null
      ] }, u.id)),
      users.length === 0 ? /* @__PURE__ */ jsx("span", { className: "small muted", children: "No users with access." }) : null
    ] }),
    /* @__PURE__ */ jsx("p", { className: "small muted", style: { margin: "8px 0 0" }, children: "Read-only. Identities and permissions are managed in nai-usr." })
  ] });
  const itemWindow = /* @__PURE__ */ jsxs("div", { className: "panel-body", children: [
    /* @__PURE__ */ jsx("label", { className: "label", htmlFor: "itemTarget", children: "Target (folder or book)" }),
    /* @__PURE__ */ jsxs(
      "select",
      {
        id: "itemTarget",
        className: "field",
        value: itemTarget,
        onChange: (e) => loadItem(e.target.value),
        disabled: itemBusy,
        children: [
          /* @__PURE__ */ jsx("option", { value: "", children: "— Select an item —" }),
          itemTargets.map((t) => /* @__PURE__ */ jsx("option", { value: t.value, children: t.label }, t.value))
        ]
      }
    ),
    itemInfo ? /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsxs("div", { className: "item-preview", children: [
        itemInfo.coverUrl ? /* @__PURE__ */ jsx("img", { src: itemInfo.coverUrl, alt: "" }) : /* @__PURE__ */ jsx("div", { className: "item-preview-empty", children: "no cover" }),
        /* @__PURE__ */ jsxs("div", { className: "small", children: [
          /* @__PURE__ */ jsx("b", { children: itemInfo.name || itemInfo.title || itemInfo.path }),
          /* @__PURE__ */ jsx("div", { className: "muted mono", children: itemInfo.id })
        ] })
      ] }),
      /* @__PURE__ */ jsx("label", { className: "label", htmlFor: "itemName", children: "Name" }),
      /* @__PURE__ */ jsxs("div", { className: "form-row", children: [
        /* @__PURE__ */ jsx(
          "input",
          {
            id: "itemName",
            className: "field",
            style: { flex: "1 1 160px" },
            value: itemName,
            onChange: (e) => setItemName(e.target.value),
            disabled: itemBusy
          }
        ),
        /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "btn",
            onClick: renameItem,
            disabled: itemBusy || !itemName.trim(),
            children: "Rename"
          }
        )
      ] }),
      /* @__PURE__ */ jsx("label", { className: "label", htmlFor: "coverFile", children: "Cover image" }),
      /* @__PURE__ */ jsxs("div", { className: "form-row", children: [
        /* @__PURE__ */ jsx(
          "input",
          {
            id: "coverFile",
            ref: coverInputRef,
            type: "file",
            accept: "image/*",
            className: "field",
            onChange: (e) => setCoverFile(e.target.files?.[0] || null),
            disabled: itemBusy
          }
        ),
        /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "btn",
            onClick: uploadItemCover,
            disabled: itemBusy || !coverFile,
            children: "Upload cover"
          }
        )
      ] }),
      /* @__PURE__ */ jsxs("form", { onSubmit: saveItemMeta, children: [
        /* @__PURE__ */ jsx("label", { className: "label", htmlFor: "itemDesc", children: "Description" }),
        /* @__PURE__ */ jsx(
          "textarea",
          {
            id: "itemDesc",
            className: "field",
            rows: 2,
            value: itemDesc,
            onChange: (e) => setItemDesc(e.target.value),
            disabled: itemBusy
          }
        ),
        itemInfo.kind === "folder" ? /* @__PURE__ */ jsx("p", { className: "small muted", style: { margin: "4px 0 8px" }, children: "Folders only allow cover and description." }) : /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsx("label", { className: "label", children: "Metadata" }),
          /* @__PURE__ */ jsx("datalist", { id: "meta-keys", children: metaCatalog.filter((f) => f.key !== "orcid").map((f) => /* @__PURE__ */ jsx("option", { value: f.key, children: f.label }, f.key)) }),
          /* @__PURE__ */ jsx("label", { className: "label", children: "ORCID (linked to author / co-author)" }),
          (() => {
            const names = [
              ...metaRows.filter((r) => r.key === "author").flatMap((r) => String(r.value).split(",")),
              ...metaRows.filter((r) => r.key === "coauthors").flatMap((r) => String(r.value).split(","))
            ].map((n) => n.trim()).filter(Boolean);
            if (!names.length) {
              return /* @__PURE__ */ jsx("p", { className: "small muted", style: { margin: "0 0 8px" }, children: "Add an author or co-author first." });
            }
            return names.map((name) => /* @__PURE__ */ jsxs("div", { className: "orcid-row", children: [
              /* @__PURE__ */ jsx("span", { className: "orcid-author", children: name }),
              /* @__PURE__ */ jsx(
                "input",
                {
                  className: "field",
                  placeholder: "0000-0000-0000-0000",
                  value: orcids[name] || "",
                  onChange: (e) => setOrcids({ ...orcids, [name]: e.target.value }),
                  disabled: itemBusy
                }
              )
            ] }, name));
          })(),
          metaRows.length ? /* @__PURE__ */ jsxs(Fragment, { children: [
            /* @__PURE__ */ jsx("label", { className: "label", children: "Existing metadata" }),
            /* @__PURE__ */ jsx("div", { className: "meta-chips", children: metaRows.map((row, i) => /* @__PURE__ */ jsxs("span", { className: "meta-chip", children: [
              /* @__PURE__ */ jsx("b", { children: row.key }),
              row.value ? /* @__PURE__ */ jsxs("span", { children: [
                ": ",
                row.value
              ] }) : null,
              /* @__PURE__ */ jsx(
                "button",
                {
                  type: "button",
                  onClick: () => setMetaRows(metaRows.filter((_, j) => j !== i)),
                  disabled: itemBusy,
                  "aria-label": `Remove ${row.key}`,
                  children: "✕"
                }
              )
            ] }, `${row.key}-${i}`)) })
          ] }) : null,
          /* @__PURE__ */ jsx("div", { className: "meta-list", children: metaRows.map((row, i) => {
            const field = metaCatalog.find((f) => f.key === row.key);
            const mode = metaModes[row.key] || "facet";
            const showList = mode !== "text" && (metaValues[row.key] || []).length > 0;
            return /* @__PURE__ */ jsxs("div", { className: "meta-row", children: [
              /* @__PURE__ */ jsx(
                "input",
                {
                  className: "field",
                  list: "meta-keys",
                  placeholder: "key",
                  value: row.key,
                  onChange: (e) => {
                    const next = [...metaRows];
                    next[i] = { ...row, key: e.target.value };
                    setMetaRows(next);
                  },
                  disabled: itemBusy
                }
              ),
              field?.valueType === "list" ? /* @__PURE__ */ jsx(
                ListInput,
                {
                  value: row.value,
                  options: showList ? metaValues[row.key] : [],
                  placeholder: "value",
                  disabled: itemBusy,
                  onChange: (value) => {
                    const next = [...metaRows];
                    next[i] = { ...row, value };
                    setMetaRows(next);
                  }
                }
              ) : field?.valueType === "date" && (!row.value || /^\d{4}-\d{2}-\d{2}/.test(row.value)) ? /* @__PURE__ */ jsx(
                "input",
                {
                  className: "field meta-date",
                  type: "date",
                  value: String(row.value).slice(0, 10),
                  onChange: (e) => {
                    const next = [...metaRows];
                    next[i] = { ...row, value: e.target.value };
                    setMetaRows(next);
                  },
                  disabled: itemBusy
                }
              ) : /* @__PURE__ */ jsx(
                ValueInput,
                {
                  value: row.value,
                  options: showList ? metaValues[row.key] : [],
                  placeholder: field?.valueType === "list" ? "value1, value2, …" : "value",
                  disabled: itemBusy,
                  onChange: (value) => {
                    const next = [...metaRows];
                    next[i] = { ...row, value };
                    setMetaRows(next);
                  }
                }
              ),
              /* @__PURE__ */ jsx(
                "button",
                {
                  type: "button",
                  className: "btn danger",
                  onClick: () => setMetaRows(metaRows.filter((_, j) => j !== i)),
                  disabled: itemBusy,
                  "aria-label": "Remove field",
                  children: "✕"
                }
              )
            ] }, i);
          }) }),
          /* @__PURE__ */ jsxs("div", { className: "form-row", children: [
            /* @__PURE__ */ jsx(MetaAdd, { catalog: metaCatalog, rows: metaRows, onAdd: (key) => setMetaRows([...metaRows, { key, value: "" }]) }),
            /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                className: "btn",
                onClick: () => setMetaRows([...metaRows, { key: "", value: "" }]),
                disabled: itemBusy,
                children: "+ Custom field"
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ jsx("div", { className: "form-row", children: /* @__PURE__ */ jsx("button", { className: "btn primary", type: "submit", disabled: itemBusy, children: itemBusy ? "Saving…" : "Save changes" }) })
      ] })
    ] }) : /* @__PURE__ */ jsx("p", { className: "small muted", style: { margin: "8px 0 0" }, children: "Select a folder or book to edit its cover and metadata." })
  ] });
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsxs("div", { className: "desktop", children: [
      /* @__PURE__ */ jsxs("div", { className: "desktop-area", ref: areaRef, children: [
        WINDOW_DEFS.map((def) => {
          const state = wins[def.id];
          const rect = layout[def.id];
          return /* @__PURE__ */ jsxs(
            Window,
            {
              id: def.id,
              title: def.title,
              icon: def.icon,
              rect,
              minimized: state.min,
              maximized: state.max,
              z: stack.indexOf(def.id) + 1,
              desktopRef: areaRef,
              onFocus: () => focusWindow(def.id),
              onMinimize: () => minimizeWindow(def.id),
              onMaximize: () => maximizeWindow(def.id),
              bodyClass: def.id === "files" ? "no-scroll" : "",
              children: [
                def.id === "files" ? filesWindow : null,
                def.id === "folder" ? folderWindow : null,
                def.id === "upload" ? uploadWindow : null,
                def.id === "users" ? usersWindow : null,
                def.id === "item" ? itemWindow : null,
                def.id === "health" ? /* @__PURE__ */ jsx(HealthPanel, {}) : null
              ]
            },
            `${def.id}-${compact ? "compact" : "desktop"}`
          );
        }),
        /* @__PURE__ */ jsx(AnimatePresence, { children: err || msg ? /* @__PURE__ */ jsxs(
          motion.div,
          {
            className: `toast ${err ? "is-err" : "is-ok"}`,
            initial: { opacity: 0, y: -14 },
            animate: { opacity: 1, y: 0 },
            exit: { opacity: 0, y: -14 },
            transition: { duration: 0.18 },
            children: [
              /* @__PURE__ */ jsx("span", { className: "toast-text", children: err || msg }),
              /* @__PURE__ */ jsx(
                "button",
                {
                  type: "button",
                  className: "win-btn toast-close",
                  "aria-label": "Dismiss",
                  onClick: () => {
                    setErr("");
                    setMsg("");
                  },
                  children: "✕"
                }
              )
            ]
          }
        ) : null })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "taskbar", children: [
        /* @__PURE__ */ jsxs("div", { className: "taskbar-brand", children: [
          /* @__PURE__ */ jsx("span", { className: "taskbar-logo", "aria-hidden": "true", children: "📚" }),
          /* @__PURE__ */ jsx("span", { className: "taskbar-brand-text", children: "NervyAI Books" })
        ] }),
        /* @__PURE__ */ jsx("div", { className: "taskbar-tasks", children: WINDOW_DEFS.map((def) => {
          const state = wins[def.id];
          const isActive = !state.min && activeId === def.id;
          return /* @__PURE__ */ jsxs(
            "button",
            {
              type: "button",
              className: `taskbar-btn${state.min ? " is-min" : ""}${isActive ? " is-active" : ""}`,
              onClick: () => focusWindow(def.id),
              title: `${def.title}${state.min ? " (minimized)" : ""}`,
              children: [
                /* @__PURE__ */ jsx("span", { "aria-hidden": "true", children: def.icon }),
                /* @__PURE__ */ jsx("span", { className: "taskbar-btn-text", children: def.title })
              ]
            },
            def.id
          );
        }) }),
        /* @__PURE__ */ jsxs("div", { className: "taskbar-user", children: [
          /* @__PURE__ */ jsxs("span", { className: "small taskbar-user-name", children: [
            "👤 ",
            user?.username || "user"
          ] }),
          /* @__PURE__ */ jsx("button", { className: "btn taskbar-logout", type: "button", onClick: logout, children: "Log out" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsx(AnimatePresence, { children: showWelcome ? /* @__PURE__ */ jsx(
      WelcomeSplash,
      {
        username: user?.username || "user",
        onDone: () => setShowWelcome(false)
      }
    ) : null })
  ] });
}

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro();
const $$Manager = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Manager;
  const user = getUserFromCookie(Astro2.request.headers.get("cookie") || "");
  if (!user) {
    return Astro2.redirect("/");
  }
  return renderTemplate`${renderComponent($$result, "Base", $$Base, { "title": "NervyAI Books Manager" }, { "default": ($$result2) => renderTemplate(_a || (_a = __template([" ", `<main> <!-- Painted by the browser before any JS runs, so the dashboard never
         flashes before the welcome screen after login. --> <div id="boot-splash" class="welcome-screen" role="status" aria-live="polite"> <div class="welcome-window"> <div class="welcome-titlebar"> <span class="welcome-title-label">Welcome</span> <span class="welcome-title-buttons" aria-hidden="true"> <span>_</span> <span>\u25A1</span> <span>\u2715</span> </span> </div> <div class="welcome-body"> <div class="welcome-text">Welcome <span id="boot-user">user</span></div> <div class="welcome-sub">NervyAI Books Manager</div> <div class="welcome-progress" aria-hidden="true"> <div class="boot-progress-fill"></div> </div> <div class="welcome-actions"> <button type="button" class="welcome-btn">Continue</button> </div> </div> </div> <div class="welcome-hint">Old-school desktop \xB7 click anywhere to continue</div> </div> <script>
      (function () {
        try {
          var name = sessionStorage.getItem('nvmgr:welcome');
          if (!name) return;
          document.documentElement.classList.add('boot-welcome');
          var user = document.getElementById('boot-user');
          if (user) user.textContent = name;
          var splash = document.getElementById('boot-splash');
          if (splash) {
            splash.addEventListener('click', function () {
              document.documentElement.classList.remove('boot-welcome');
              try { sessionStorage.removeItem('nvmgr:welcome'); } catch (err) {}
            });
          }
        } catch (err) {
          /* private mode / storage disabled */
        }
      })();
    <\/script> `, " </main> "])), maybeRenderHead(), renderComponent($$result2, "ManagerApp", ManagerApp, { "client:load": true, "user": user, "client:component-hydration": "load", "client:component-path": "/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/components/ManagerApp.jsx", "client:component-export": "default" })) })}`;
}, "/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/pages/manager.astro", void 0);

const $$file = "/home/arelyxl/Downloads/Repos/Nervyai-books/app/src/pages/manager.astro";
const $$url = "/manager";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Manager,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
