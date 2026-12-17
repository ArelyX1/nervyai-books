import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Window from './Window.jsx';
import HealthPanel from './HealthPanel.jsx';
import WelcomeSplash from './WelcomeSplash.jsx';

function fmtBytes(n) {
  if (!n && n !== 0) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0; let v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

function extOf(name) {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
}

const ICONS = {
  pdf: '📕',
  epub: '📗',
  cbz: '📚',
  cbr: '📚',
  zip: '🗜️',
  rar: '🗜️',
  '7z': '🗜️',
  mobi: '📘',
  azw3: '📘',
};

function iconFor(entry) {
  if (entry.type === 'dir') return '📁';
  return ICONS[extOf(entry.name)] || '📄';
}

function buildTree(dirs) {
  const root = { name: 'books', path: '', depth: 0, children: [] };
  const map = new Map([['', root]]);
  for (const d of dirs) {
    const node = { ...d, children: [] };
    map.set(d.path, node);
    const idx = d.path.lastIndexOf('/');
    const parentPath = idx === -1 ? '' : d.path.slice(0, idx);
    const parent = map.get(parentPath) || root;
    parent.children.push(node);
  }
  return root;
}

function ancestorsOf(relPath) {
  const parts = (relPath || '').split('/').filter(Boolean);
  const out = [''];
  let acc = '';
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
  return (
    <div>
      <div className={`tree-row${active ? ' active' : ''}`} style={{ paddingLeft: level * 12 }}>
        <button
          type="button"
          className="tree-caret"
          aria-label={isOpen ? 'Collapse' : 'Expand'}
          onClick={() => hasChildren && onToggle(node.path)}
          disabled={!hasChildren}
        >
          {hasChildren ? (isOpen ? '▾' : '▸') : '•'}
        </button>
        <button type="button" className="tree-label" onClick={() => onOpen(node.path)} title={`/books/${node.path}`}>
          {node.path === '' ? '🏠' : '📁'} {node.name}
        </button>
      </div>
      <AnimatePresence initial={false}>
        {hasChildren && isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16 }}
            style={{ overflow: 'hidden' }}
          >
            {node.children.map((child) => (
              <TreeNode
                key={child.path}
                node={child}
                level={level + 1}
                currentPath={currentPath}
                expanded={expanded}
                onToggle={onToggle}
                onOpen={onOpen}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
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
    if (!open) return undefined;
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) onClose();
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open, onClose, ref]);
}

function ValueInput({ value, onChange, options, placeholder, disabled }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  useClickOutside(wrapRef, open, () => setOpen(false));

  const matches = useMemo(() => {
    const scored = (options || [])
      .map((option) => [option, fuzzyScore(option, value)])
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
    return scored.map(([option]) => option);
  }, [options, value]);

  const exact = (options || []).some((o) => o.toLowerCase() === String(value).toLowerCase().trim());

  return (
    <div className="meta-value" ref={wrapRef}>
      <input
        className="field"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
          if (e.key === 'Enter' && open) {
            e.preventDefault();
            setOpen(false);
          }
        }}
      />
      {open && (matches.length > 0 || String(value).trim()) ? (
        <ul className="meta-value-list">
          {String(value).trim() && !exact ? (
            <li>
              <button type="button" className="is-new" onClick={() => setOpen(false)}>
                + Use “{value}” (new)
              </button>
            </li>
          ) : null}
          {matches.map((option, i) => (
            <li key={option}>
              <button
                type="button"
                className={i === 0 && !exact ? 'is-nearest' : ''}
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
              >
                {option}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function parseItems(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return [];
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v));
    } catch {
      /* separado por comas */
    }
  }
  return raw.split(',').map((v) => v.trim()).filter(Boolean);
}

function ListInput({ value, onChange, options, placeholder, disabled }) {
  const items = parseItems(value);
  const commit = (next) => onChange(JSON.stringify(next));
  return (
    <div className="meta-multi">
      {items.map((item, i) => (
        <div className="meta-multi-row" key={i}>
          <ValueInput
            value={item}
            options={options}
            placeholder={placeholder}
            disabled={disabled}
            onChange={(v) => {
              const next = [...items];
              next[i] = v;
              commit(next);
            }}
          />
          <button
            type="button"
            className="btn danger"
            onClick={() => commit(items.filter((_, j) => j !== i))}
            disabled={disabled}
            aria-label="Remove value"
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn meta-multi-add"
        onClick={() => commit([...items, ''])}
        disabled={disabled}
      >
        + Add value
      </button>
    </div>
  );
}

function MetaAdd({ catalog, rows, onAdd }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  useClickOutside(wrapRef, open, () => setOpen(false));

  const available = catalog.filter(
    (f) => f.key !== 'orcid' && !rows.some((r) => r.key === f.key)
  );
  const list = available
    .map((f) => [f, fuzzyScore(`${f.label} ${f.key}`, query)])
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([f]) => f);

  return (
    <div className="meta-add" ref={wrapRef}>
      <input
        className="field"
        placeholder="+ Add catalog field…"
        value={query}
        disabled={false}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
      />
      {open ? (
        <ul className="meta-add-list">
          {list.map((f) => (
            <li key={f.key}>
              <button
                type="button"
                onClick={() => {
                  onAdd(f.key);
                  setQuery('');
                  setOpen(false);
                }}
              >
                {f.label} <span>{f.key}</span>
              </button>
            </li>
          ))}
          {list.length === 0 ? <li className="meta-add-empty">No matches</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

const WINDOW_DEFS = [
  { id: 'files', title: 'File Explorer', icon: '🗂️' },
  { id: 'health', title: 'System Health', icon: '📊' },
  { id: 'folder', title: 'New Folder', icon: '📁' },
  { id: 'upload', title: 'Upload Books', icon: '⬆️' },
  { id: 'users', title: 'Users', icon: '👥' },
  { id: 'item', title: 'Cover & Metadata', icon: '🏷️' },
];

const INITIAL_WINDOWS = {
  files: { min: false, max: false },
  health: { min: false, max: false },
  folder: { min: false, max: false },
  upload: { min: false, max: false },
  users: { min: false, max: false },
  item: { min: false, max: false },
};

function parseListValue(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return [];
  if (value.startsWith('[')) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      /* separado por comas */
    }
  }
  return value.split(',').map((v) => v.trim()).filter(Boolean);
}

function parseMetaValue(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (value === 'true' || value === 'false') return value === 'true';
  if ((value.startsWith('[') && value.endsWith(']')) || (value.startsWith('{') && value.endsWith('}'))) {
    try { return JSON.parse(value); } catch { /* texto normal */ }
  }
  return value;
}

export default function ManagerApp({ user }) {
  const [path, setPath] = useState('');
  const [entries, setEntries] = useState([]);
  const [parent, setParent] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [dirs, setDirs] = useState([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [expanded, setExpanded] = useState(() => new Set(['']));

  const [destPath, setDestPath] = useState(null); // null = none, '' = root
  const [subName, setSubName] = useState('');
  const [creating, setCreating] = useState(false);

  const [selected, setSelected] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [moveDest, setMoveDest] = useState('');
  const [moving, setMoving] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState({});
  const [busyConvert, setBusyConvert] = useState({});
  const [uploading, setUploading] = useState(false);
  const [uploadResults, setUploadResults] = useState([]);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);

  const [users, setUsers] = useState([]);

  const [itemTarget, setItemTarget] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemInfo, setItemInfo] = useState(null);
  const [itemDesc, setItemDesc] = useState('');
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
      const res = await fetch('/api/users');
      const data = await res.json();
      if (res.ok) setUsers(data.users || []);
    } catch {
      /* backend no disponible */
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    fetch('/api/meta-fields')
      .then((r) => r.json())
      .then((d) => setMetaCatalog(d.fields || []))
      .catch(() => {});
    fetch('/api/meta-values')
      .then((r) => r.json())
      .then((d) => {
        const values = {};
        const modes = {};
        for (const field of d.fields || []) {
          values[field.key] = (field.values || []).map((v) => v.value);
          modes[field.key] = field.filterMode || 'facet';
        }
        setMetaValues(values);
        setMetaModes(modes);
        setMetaCatalog((prev) => {
          const known = new Set(prev.map((f) => f.key));
          const extra = (d.fields || [])
            .filter((f) => !known.has(f.key))
            .map((f) => ({ key: f.key, label: f.label, valueType: f.valueType }));
          return [...prev, ...extra];
        });
      })
      .catch(() => {});
  }, []);
  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      const pending = sessionStorage.getItem('nvmgr:welcome');
      if (pending) {
        sessionStorage.removeItem('nvmgr:welcome');
        setShowWelcome(true);
      }
    } catch {
      /* private mode / storage disabled */
    }
  }, []);

  // Desktop / window management.
  const areaRef = useRef(null);
  const [desk, setDesk] = useState({ w: 1280, h: 720 });
  const [wins, setWins] = useState(INITIAL_WINDOWS);
  const [stack, setStack] = useState(['upload', 'folder', 'health', 'files', 'users', 'item']);
  const compact = desk.w < 860;

  const pathRef = useRef(path);
  useEffect(() => { pathRef.current = path; }, [path]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return undefined;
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
      item: { x: rx, y: pad + h1 + h2 + h3 + h4 + gap * 4, w: rw, h: h5 },
    };
  }, [desk]);

  // One window at a time on phones/tablets, floating windows on desktop.
  useEffect(() => {
    if (compact) {
      setWins({
        files: { min: false, max: true },
        health: { min: true, max: false },
        folder: { min: true, max: false },
        upload: { min: true, max: false },
        users: { min: true, max: false },
        item: { min: true, max: false },
      });
      setStack(['folder', 'upload', 'health', 'files', 'users', 'item']);
    } else {
      setWins(INITIAL_WINDOWS);
      setStack(['upload', 'folder', 'health', 'files', 'users', 'item']);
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
    // On phones the window always fills the desktop; on desktop keep the toggle.
    if (!compact) focusWindow(id);
  }

  async function load(p = path) {
    setLoading(true);
    setErr('');
    try {
      const res = await fetch(`/api/list?path=${encodeURIComponent(p)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'list_failed');
      setEntries(data.entries || []);
      setParent(data.parent);
      setPath(data.path || '');
      setSelected(null);
      return true;
    } catch (e) {
      setErr('Could not list this folder. ' + (e.message || ''));
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function loadTree() {
    setTreeLoading(true);
    try {
      const res = await fetch('/api/tree');
      const data = await res.json();
      if (res.ok && data.ok) setDirs(data.dirs || []);
    } catch {
      /* silent */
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

  useEffect(() => { load(''); loadTree(); }, []);

  // SSE auto-refresh (keep a single connection; read the current path via ref).
  useEffect(() => {
    let es;
    try {
      es = new EventSource('/api/events');
      const onRefresh = () => { load(pathRef.current); loadTree(); };
      es.addEventListener('refresh', onRefresh);
      es.onerror = () => { /* browser auto-reconnects */ };
      return () => { es.removeEventListener('refresh', onRefresh); es.close(); };
    } catch {
      return () => {};
    }
  }, []);

  // Keep the sidebar tree opened around the folder currently being viewed.
  useEffect(() => { expandAncestors(path); }, [path]);

  const breadcrumbs = useMemo(() => {
    const out = [{ label: 'books', path: '' }];
    let acc = '';
    for (const p of (path ? path.split('/').filter(Boolean) : [])) {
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
      if (next.has(p)) next.delete(p); else next.add(p);
      return next;
    });
  }

  function onPickFiles(fileList) {
    const arr = Array.from(fileList || []).map((file) => ({ file, target: '' }));
    if (!arr.length) return;
    const merged = [...pendingFiles, ...arr].slice(0, 5);
    setPendingFiles(merged);
    if (arr.length + pendingFiles.length > 5) {
      setErr('Maximum 5 files per upload. Only the first 5 were kept.');
    } else {
      setErr('');
    }
  }

  function removePending(idx) {
    setPendingFiles((f) => f.filter((_, i) => i !== idx));
  }

  function setPendingTarget(idx, value) {
    setPendingFiles((files) => files.map((f, i) => (i === idx ? { ...f, target: value } : f)));
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    onPickFiles(e.dataTransfer.files);
  }

  async function upload() {
    if (!pendingFiles.length) return;
    setUploading(true);
    setErr(''); setMsg(''); setUploadResults([]);
    try {
      const fd = new FormData();
      fd.set('path', path);
      for (const item of pendingFiles) fd.append('files', item.file);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      const results = data.results || [];
      setUploadResults(results);
      if (data.ok) {
        // Optional per-file conversion requested in the pending list.
        let converted = 0;
        for (let i = 0; i < results.length; i++) {
          const r = results[i];
          const target = pendingFiles[i]?.target;
          if (!r.ok || !target) continue;
          const rel = path ? `${path}/${r.name}` : r.name;
          try {
            const cres = await fetch('/api/convert', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ path: rel, target }),
            });
            const cdata = await cres.json();
            if (cres.ok && cdata.ok) converted += 1;
          } catch {
            /* conversion errors are non-fatal for the upload */
          }
        }
        setMsg(
          `Upload finished: ${data.okCount} ok, ${data.failCount} failed` +
          `${converted ? `, ${converted} converted` : ''}.`
        );
        setPendingFiles([]);
        if (fileInputRef.current) fileInputRef.current.value = '';
        await load(path);
      } else {
        setErr(`Upload failed or partial. ${data.failCount || 0} file(s) rejected.`);
      }
      await loadTree();
    } catch {
      setErr('Upload error.');
    } finally {
      setUploading(false);
    }
  }

  async function deleteSelected() {
    if (!selected) return;
    const what = selected.type === 'dir' ? 'folder' : 'file';
    if (!window.confirm(`Delete ${what} "${selected.name}"? This cannot be undone.`)) return;
    setErr('');
    setMsg('');
    setDeleting(true);
    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: selected.relPath }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'delete_failed');
      setMsg(`Deleted: ${selected.relPath}`);
      setSelected(null);
      await load(path);
      await loadTree();
    } catch (e) {
      setErr('Could not delete. ' + (e.message || ''));
    } finally {
      setDeleting(false);
    }
  }

  async function moveSelected() {
    if (!selected || !moveDest) return;
    setErr('');
    setMsg('');
    setMoving(true);
    try {
      const res = await fetch('/api/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: selected.relPath, to: moveDest === '.' ? '' : moveDest }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'move_failed');
      setMsg(`Moved: ${selected.relPath} → ${data.path}`);
      setSelected(null);
      setMoveDest('');
      await load(path);
      await loadTree();
    } catch (e) {
      setErr('Could not move. ' + (e.message || ''));
    } finally {
      setMoving(false);
    }
  }

  async function createSubfolder() {
    if (destPath === null) { setErr('Select a destination folder first.'); return; }
    const name = subName.trim();
    if (!name) { setErr('Type a name for the folder.'); return; }
    setCreating(true); setErr(''); setMsg('');
    try {
      const res = await fetch('/api/mkdir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: destPath, name }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'mkdir_failed');
      const childPath = destPath ? `${destPath}/${data.name}` : data.name;
      setMsg(`Folder created: /books/${childPath}`);
      setSubName('');
      // Leave the new folder selected so nested subfolders are one step away.
      setDestPath(childPath);
      expandAncestors(childPath);
      await loadTree();
      if (path === destPath) await load(path);
    } catch (e) {
      setErr('Could not create the folder. ' + (e.message || ''));
    } finally {
      setCreating(false);
    }
  }

  async function convert(relPath, name) {
    const target = selectedTargets[relPath];
    if (!target) { setErr('Choose a target format.'); return; }
    setBusyConvert((m) => ({ ...m, [relPath]: true }));
    setErr(''); setMsg('');
    try {
      const res = await fetch('/api/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: relPath, target }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'convert_failed');
      setMsg(
        data.pending
          ? `Conversion started: ${name} -> ${data.output}`
          : `Converted: ${name} -> ${data.output} (original removed)`
      );
      await load(path);
    } catch (e) {
      setErr(`Could not convert ${name}. (${e.message || 'error'})`);
    } finally {
      setBusyConvert((m) => ({ ...m, [relPath]: false }));
    }
  }

  async function loadItem(target) {
    setItemTarget(target);
    setErr('');
    setMsg('');
    if (!target) return;
    const [kind, ...rest] = target.split(':');
    const rel = rest.join(':');
    setItemBusy(true);
    try {
      const res = await fetch(`/api/item?kind=${encodeURIComponent(kind)}&path=${encodeURIComponent(rel)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'load_failed');
      setItemInfo({ kind, ...data });
      setItemName(
        kind === 'folder'
          ? data.name || data.path.split('/').pop()
          : (data.path.split('/').pop() || '').replace(/\.[^.]+$/, '')
      );
      setItemDesc(data.description || '');
      const raw = data.metadata || {};
      setMetaRows(
        Object.entries(raw)
          .filter(([key]) => key !== 'orcid')
          .map(([key, value]) => ({
            key,
            value:
              Array.isArray(value) || (value && typeof value === 'object')
                ? JSON.stringify(value)
                : String(value ?? ''),
          }))
      );
      const authorName = String(raw.author || '').split(',')[0].trim();
      if (raw.orcid && typeof raw.orcid === 'object' && !Array.isArray(raw.orcid)) {
        setOrcids(raw.orcid);
      } else if (typeof raw.orcid === 'string' && authorName) {
        setOrcids({ [authorName]: raw.orcid });
      } else {
        setOrcids({});
      }
      setCoverFile(null);
      if (coverInputRef.current) coverInputRef.current.value = '';
    } catch (e2) {
      setItemInfo(null);
      setErr(String(e2.message || e2));
    } finally {
      setItemBusy(false);
    }
  }

  async function refreshMetaValues() {
    try {
      const res = await fetch('/api/meta-values');
      const d = await res.json();
      const values = {};
      const modes = {};
      for (const f of d.fields || []) {
        values[f.key] = (f.values || []).map((v) => v.value);
        modes[f.key] = f.filterMode || 'facet';
      }
      setMetaValues(values);
      setMetaModes(modes);
    } catch {
      /* sin conexión al backend */
    }
  }

  async function saveItemMeta(e) {
    e.preventDefault();
    if (!itemInfo) return;
    setErr('');
    setMsg('');
    setItemBusy(true);
    try {
      const metadata = {};
      for (const row of metaRows) {
        const key = row.key.trim();
        if (!key) continue;
        const field = metaCatalog.find((f) => f.key === key);
        metadata[key] =
          field?.valueType === 'list' ? parseListValue(row.value) : parseMetaValue(row.value);
      }
      const authorNames = [
        ...metaRows.filter((r) => r.key === 'author').flatMap((r) => String(r.value).split(',')),
        ...metaRows.filter((r) => r.key === 'coauthors').flatMap((r) => String(r.value).split(',')),
      ]
        .map((n) => n.trim())
        .filter(Boolean);
      const orcidMap = Object.fromEntries(
        Object.entries(orcids)
          .map(([name, value]) => [name, String(value || '').trim()])
          .filter(([name, value]) => value && authorNames.includes(name))
      );
      if (Object.keys(orcidMap).length) metadata.orcid = orcidMap;

      const remove = Object.keys(itemInfo.metadata || {}).filter((k) => !(k in metadata));
      const payload = { kind: itemInfo.kind, path: itemInfo.path, description: itemDesc };
      // En carpetas solo se edita portada/descripción.
      if (itemInfo.kind !== 'folder') {
        payload.metadata = metadata;
        payload.remove = remove;
      }
      const res = await fetch('/api/item', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'save_failed');
      setItemInfo({ ...itemInfo, metadata: data.metadata, description: itemDesc });
      await refreshMetaValues();
      setMsg('Metadata saved');
    } catch (e2) {
      setErr(String(e2.message || e2));
    } finally {
      setItemBusy(false);
    }
  }

  async function renameItem() {
    if (!itemInfo || !itemName.trim()) return;
    setErr('');
    setMsg('');
    setItemBusy(true);
    try {
      const res = await fetch('/api/rename', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: itemInfo.kind,
          path: itemInfo.path,
          name: itemName.trim(),
          description: itemDesc,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'rename_failed');

      const oldPath = itemInfo.path;
      const newPath = data.path;
      const rebased =
        path === oldPath
          ? newPath
          : path.startsWith(oldPath + '/')
            ? newPath + path.slice(oldPath.length)
            : path;

      await loadItem(`${itemInfo.kind}:${newPath}`);
      if (rebased !== path) await openPath(rebased);
      else {
        await load(path);
        await loadTree();
      }
      setMsg(`Renamed to ${newPath}`);
    } catch (e) {
      setErr('Could not rename. ' + (e.message || ''));
    } finally {
      setItemBusy(false);
    }
  }

  async function uploadItemCover() {
    if (!itemInfo || !coverFile) return;
    setErr('');
    setMsg('');
    setItemBusy(true);
    try {
      const fd = new FormData();
      fd.append('kind', itemInfo.kind);
      fd.append('path', itemInfo.path);
      fd.append('file', coverFile);
      const res = await fetch('/api/cover', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'cover_failed');
      setMsg('Cover updated');
      await loadItem(`${itemInfo.kind}:${itemInfo.path}`);
    } catch (e2) {
      setErr(String(e2.message || e2));
    } finally {
      setItemBusy(false);
    }
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/';
  }

  const allowedFor = (name) => {
    const map = {
      pdf: ['epub', 'cbz'],
      epub: ['pdf'],
      cbz: ['pdf', 'epub'],
      cbr: ['pdf', 'epub'],
      zip: ['pdf', 'epub'],
      rar: ['pdf', 'epub'],
      mobi: ['epub', 'pdf'],
      azw3: ['epub', 'pdf'],
    };
    return map[extOf(name)] || [];
  };

  const destSelectValue = destPath === null ? '' : destPath === '' ? '.' : destPath;
  const destLabel = destPath === null ? 'none' : `/books${destPath ? '/' + destPath : ''}`;
  const activeId = stack[stack.length - 1];

  const filesWindow = (
    <div className="explorer">
      <div className="explorer-toolbar">
        <button className="btn" onClick={goBack} disabled={history.length === 0} title="Back">← Back</button>
        <button className="btn" onClick={() => load(parent ?? '')} disabled={parent === null} title="Up one level">⬆ Up</button>
        <button className="btn" onClick={() => openPath('')} disabled={path === ''} title="Go to root">🏠 Root</button>
        <button className="btn" onClick={() => load(path)} disabled={loading} title="Refresh">⟲ Refresh</button>
        <button className="btn" onClick={loadTree} disabled={treeLoading} title="Reload the folder index">🗂️ Index</button>
        <span className="toolbar-selection" title={selected?.relPath || ''}>
          {selected ? `${selected.type === 'dir' ? '📁' : '📄'} ${selected.name}` : 'Nothing selected'}
        </span>
        <button
          className="btn"
          onClick={() => selected?.type === 'dir' && openPath(selected.relPath)}
          disabled={!selected || selected.type !== 'dir'}
          title="Open the selected folder"
        >
          📂 Open
        </button>
        <button
          className="btn danger"
          onClick={deleteSelected}
          disabled={!selected || deleting}
          title="Delete the selected file or folder"
        >
          {deleting ? 'Deleting…' : '🗑 Delete'}
        </button>
      </div>

      <div className="explorer-path">
        {breadcrumbs.map((b, i) => (
          <span key={b.path + i} className="crumb">
            {i > 0 ? <span className="crumb-sep">\</span> : null}
            <button className="btn crumb-btn" onClick={() => openPath(b.path)} disabled={b.path === path}>
              {b.label}
            </button>
          </span>
        ))}
      </div>

      <div className="explorer-body">
        <aside className="explorer-sidebar">
          <div className="sidebar-title">Folder index</div>
          <TreeNode
            node={tree}
            level={0}
            currentPath={path}
            expanded={expanded}
            onToggle={toggleNode}
            onOpen={openPath}
          />
          {dirs.length === 0 && !treeLoading ? (
            <div className="small muted" style={{ padding: 6 }}>No folders yet.</div>
          ) : null}
        </aside>

        <div className="explorer-main">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={path || '__root__'}
              className="icon-grid"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.15 }}
            >
              {entries.map((e, i) => (
                <motion.button
                  key={e.relPath}
                  type="button"
                  className={`tile${selected?.relPath === e.relPath ? ' selected' : ''}`}
                  onClick={() => setSelected(e)}
                  onDoubleClick={() => (e.type === 'dir' ? openPath(e.relPath) : setSelected(e))}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: Math.min(i * 0.012, 0.12) }}
                >
                  <span className="tile-icon" aria-hidden="true">{iconFor(e)}</span>
                  <span className="tile-name">{e.name}</span>
                  {e.type === 'dir' ? (
                    <span className="tile-meta">folder</span>
                  ) : (
                    <span className="tile-meta">
                      <span className="tile-ext">{e.ext ? e.ext.slice(1) : 'file'}</span> {fmtBytes(e.size)}
                    </span>
                  )}
                </motion.button>
              ))}
              {entries.length === 0 && (
                <div className="explorer-empty">
                  This folder is empty.<br />Upload books or create a subfolder.
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {selected ? (
          <motion.div
            className="details-bar"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16 }}
            style={{ overflow: 'hidden' }}
          >
            <span className="tile-icon" style={{ fontSize: 24 }} aria-hidden="true">{iconFor(selected)}</span>
            <div className="details-text">
              <div className="small" style={{ fontWeight: 'bold' }}>{selected.name}</div>
              <div className="small muted">
                {(selected.ext || '').replace('.', '').toUpperCase() || 'file'} · {fmtBytes(selected.size)}
              </div>
            </div>
            {allowedFor(selected.name).length > 0 ? (
              <>
                <select
                  className="field details-select"
                  value={selectedTargets[selected.relPath] || ''}
                  onChange={(ev) => setSelectedTargets((m) => ({ ...m, [selected.relPath]: ev.target.value }))}
                >
                  <option value="">Convert to…</option>
                  {allowedFor(selected.name).map((t) => <option key={t} value={t}>{t.toUpperCase()}</option>)}
                </select>
                <button
                  className="btn primary"
                  disabled={busyConvert[selected.relPath] || !selectedTargets[selected.relPath]}
                  onClick={() => convert(selected.relPath, selected.name)}
                >
                  {busyConvert[selected.relPath] ? 'Converting…' : 'Convert'}
                </button>
              </>
            ) : (
              <span className="small muted">No conversion available</span>
            )}
            <div className="move-row">
              <select
                className="field details-select"
                value={moveDest}
                onChange={(e) => setMoveDest(e.target.value)}
                disabled={moving}
                aria-label="Destination folder"
              >
                <option value="">Move to…</option>
                <option value=".">🏠 /books (root)</option>
                {dirs
                  .filter((d) => {
                    const parent = selected.relPath.includes('/')
                      ? selected.relPath.slice(0, selected.relPath.lastIndexOf('/'))
                      : '';
                    if (d.path === parent) return false;
                    if (d.path === selected.relPath) return false;
                    if (selected.type === 'dir' && d.path.startsWith(selected.relPath + '/')) return false;
                    return true;
                  })
                  .map((d) => (
                    <option key={d.path} value={d.path}>
                      {'\u00a0'.repeat(Math.max(0, d.depth - 1) * 3)}📁 {d.name}
                    </option>
                  ))}
              </select>
              <button className="btn" onClick={moveSelected} disabled={moving || !moveDest}>
                {moving ? 'Moving…' : 'Move'}
              </button>
            </div>
            <button className="btn" onClick={() => setSelected(null)}>Close</button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );

  const folderWindow = (
    <form className="panel-body" onSubmit={(e) => { e.preventDefault(); createSubfolder(); }}>
      <label className="label" htmlFor="destFolder">1. Select the destination folder</label>
      <select
        id="destFolder"
        className="field"
        value={destSelectValue}
        onChange={(e) => {
          const v = e.target.value;
          setDestPath(v === '' ? null : v === '.' ? '' : v);
        }}
      >
        <option value="">— Select a folder —</option>
        <option value=".">🏠 /books (root)</option>
        {dirs.map((d) => (
          <option key={d.path} value={d.path}>
            {'\u00a0'.repeat(Math.max(0, d.depth - 1) * 3)}
            {'📁 '}{d.name}
          </option>
        ))}
      </select>
      <div className="form-row">
        <button type="button" className="btn" onClick={() => setDestPath(path)}>
          Use current folder
        </button>
        <button type="button" className="btn" onClick={loadTree} disabled={treeLoading}>
          {treeLoading ? 'Loading…' : 'Reload list'}
        </button>
      </div>
      <div className="small folder-hint">Destination: <b>{destLabel}</b></div>

      <label className="label" htmlFor="subName" style={{ marginTop: 10 }}>2. Folder name</label>
      <input
        id="subName"
        className="field"
        value={subName}
        onChange={(e) => setSubName(e.target.value)}
        placeholder="e.g. Volume 02"
        disabled={destPath === null}
      />
      <div className="form-row">
        <button className="btn primary" type="submit" disabled={creating || destPath === null || !subName.trim()}>
          Create folder
        </button>
      </div>
      <p className="small muted" style={{ margin: '8px 0 0' }}>
        The list includes nested subfolders. After creating one it stays selected, so you can keep nesting.
      </p>
    </form>
  );

  const uploadWindow = (
    <div className="panel-body">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className="win-inset dropzone"
        style={{ background: dragOver ? '#ffffcc' : '#fff' }}
      >
        <div style={{ fontSize: 26, marginBottom: 6 }}>📄⬇️</div>
        <div style={{ fontWeight: 'bold' }}>Drag your books here (PDF, EPUB, CBZ, CBR…)</div>
        <div className="small muted" style={{ margin: '6px 0' }}>or</div>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.epub,.cbz,.cbr,.zip,.rar,.7z,.mobi,.azw3"
          onChange={(e) => onPickFiles(e.target.files)}
        />
        <div className="small muted" style={{ marginTop: 8 }}>
          Max 5 files per upload. Real type is validated and suspicious files are blocked.
        </div>
        <div className="small muted" style={{ marginTop: 4 }}>
          Destination: <b>/books{path ? '/' + path : ''}</b>
        </div>
      </div>

      {pendingFiles.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <div className="small" style={{ fontWeight: 'bold', marginBottom: 4 }}>Pending ({pendingFiles.length}/5):</div>
          {pendingFiles.map((item, i) => (
            <div key={i} className="pending-row">
              <span className="pending-name">
                {item.file.name} <span className="muted">({fmtBytes(item.file.size)})</span>
              </span>
              <select
                className="field"
                value={item.target}
                onChange={(e) => setPendingTarget(i, e.target.value)}
              >
                <option value="">Keep format</option>
                {allowedFor(item.file.name).map((t) => <option key={t} value={t}>Convert to {t.toUpperCase()}</option>)}
              </select>
              <button type="button" className="btn" onClick={() => removePending(i)}>Remove</button>
            </div>
          ))}
          <div className="form-row">
            <button className="btn primary" type="button" onClick={upload} disabled={uploading}>
              {uploading ? 'Processing…' : 'Confirm (upload / convert)'}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => { setPendingFiles([]); if (fileInputRef.current) fileInputRef.current.value = ''; }}
              disabled={uploading}
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {uploadResults.length > 0 && (
        <div className="win-inset upload-results">
          {uploadResults.map((r, i) => (
            <div key={i} className="small" style={{ color: r.ok ? '#006400' : '#8b0000' }}>
              {r.ok ? '✔' : '✖'} {r.name} {r.error ? `- ${r.error}` : ''}
            </div>
          ))}
        </div>
      )}

      <div className="small muted" style={{ marginTop: 8 }}>
        Conversions: PDF→EPUB/CBZ, EPUB/MOBI/AZW3→PDF/EPUB/CBZ, CBZ/CBR/ZIP/RAR→PDF/EPUB.
        Heavy files are optimized. After uploading, refresh the library in Nervy Books.
      </div>
    </div>
  );

  const itemTargets = [
    ...(path ? [{ value: `folder:${path}`, label: `▸ /${path} (current folder)` }] : []),
    ...entries.map((e) => ({
      value: `${e.type === 'dir' ? 'folder' : 'book'}:${e.relPath}`,
      label: `${e.type === 'dir' ? '📁' : '📄'} ${e.name}`,
    })),
  ];

  const usersWindow = (
    <div className="panel-body">
      <label className="label">Users with access to mbooks</label>
      <div className="user-list">
        {users.map((u) => (
          <div className="user-select" key={u.id}>
            <span className="user-select-name">{u.displayName || u.username}</span>
            <span className="badge">{u.role}</span>
            {!u.isActive ? <span className="badge user-off">off</span> : null}
          </div>
        ))}
        {users.length === 0 ? <span className="small muted">No users with access.</span> : null}
      </div>
      <p className="small muted" style={{ margin: '8px 0 0' }}>
        Read-only. Identities and permissions are managed in nai-usr.
      </p>
    </div>
  );

  const itemWindow = (
    <div className="panel-body">
      <label className="label" htmlFor="itemTarget">Target (folder or book)</label>
      <select
        id="itemTarget"
        className="field"
        value={itemTarget}
        onChange={(e) => loadItem(e.target.value)}
        disabled={itemBusy}
      >
        <option value="">— Select an item —</option>
        {itemTargets.map((t) => (
          <option key={t.value} value={t.value}>{t.label}</option>
        ))}
      </select>

      {itemInfo ? (
        <>
          <div className="item-preview">
            {itemInfo.coverUrl ? (
              <img src={itemInfo.coverUrl} alt="" />
            ) : (
              <div className="item-preview-empty">no cover</div>
            )}
            <div className="small">
              <b>{itemInfo.name || itemInfo.title || itemInfo.path}</b>
              <div className="muted mono">{itemInfo.id}</div>
            </div>
          </div>

          <label className="label" htmlFor="itemName">Name</label>
          <div className="form-row">
            <input
              id="itemName"
              className="field"
              style={{ flex: '1 1 160px' }}
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              disabled={itemBusy}
            />
            <button
              type="button"
              className="btn"
              onClick={renameItem}
              disabled={itemBusy || !itemName.trim()}
            >
              Rename
            </button>
          </div>

          <label className="label" htmlFor="coverFile">Cover image</label>
          <div className="form-row">
            <input
              id="coverFile"
              ref={coverInputRef}
              type="file"
              accept="image/*"
              className="field"
              onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
              disabled={itemBusy}
            />
            <button
              type="button"
              className="btn"
              onClick={uploadItemCover}
              disabled={itemBusy || !coverFile}
            >
              Upload cover
            </button>
          </div>

          <form onSubmit={saveItemMeta}>
            <label className="label" htmlFor="itemDesc">Description</label>
            <textarea
              id="itemDesc"
              className="field"
              rows={2}
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              disabled={itemBusy}
            />

            {itemInfo.kind === 'folder' ? (
              <p className="small muted" style={{ margin: '4px 0 8px' }}>
                Folders only allow cover and description.
              </p>
            ) : (
              <>
                <label className="label">Metadata</label>
                <datalist id="meta-keys">
                  {metaCatalog
                    .filter((f) => f.key !== 'orcid')
                    .map((f) => (
                      <option key={f.key} value={f.key}>{f.label}</option>
                    ))}
                </datalist>

                <label className="label">ORCID (linked to author / co-author)</label>
                {(() => {
                  const names = [
                    ...metaRows.filter((r) => r.key === 'author').flatMap((r) => String(r.value).split(',')),
                    ...metaRows.filter((r) => r.key === 'coauthors').flatMap((r) => String(r.value).split(',')),
                  ]
                    .map((n) => n.trim())
                    .filter(Boolean);
                  if (!names.length) {
                    return <p className="small muted" style={{ margin: '0 0 8px' }}>Add an author or co-author first.</p>;
                  }
                  return names.map((name) => (
                    <div className="orcid-row" key={name}>
                      <span className="orcid-author">{name}</span>
                      <input
                        className="field"
                        placeholder="0000-0000-0000-0000"
                        value={orcids[name] || ''}
                        onChange={(e) => setOrcids({ ...orcids, [name]: e.target.value })}
                        disabled={itemBusy}
                      />
                    </div>
                  ));
                })()}

                {metaRows.length ? (
                  <>
                    <label className="label">Existing metadata</label>
                    <div className="meta-chips">
                      {metaRows.map((row, i) => (
                        <span className="meta-chip" key={`${row.key}-${i}`}>
                          <b>{row.key}</b>
                          {row.value ? <span>: {row.value}</span> : null}
                          <button
                            type="button"
                            onClick={() => setMetaRows(metaRows.filter((_, j) => j !== i))}
                            disabled={itemBusy}
                            aria-label={`Remove ${row.key}`}
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  </>
                ) : null}

                <div className="meta-list">
                  {metaRows.map((row, i) => {
                    const field = metaCatalog.find((f) => f.key === row.key);
                    const mode = metaModes[row.key] || 'facet';
                    const listId = `meta-values-${i}`;
                    const showList = mode !== 'text' && (metaValues[row.key] || []).length > 0;
                    return (
                      <div className="meta-row" key={i}>
                        <input
                          className="field"
                          list="meta-keys"
                          placeholder="key"
                          value={row.key}
                          onChange={(e) => {
                            const next = [...metaRows];
                            next[i] = { ...row, key: e.target.value };
                            setMetaRows(next);
                          }}
                          disabled={itemBusy}
                        />
                        {field?.valueType === 'list' ? (
                          <ListInput
                            value={row.value}
                            options={showList ? metaValues[row.key] : []}
                            placeholder="value"
                            disabled={itemBusy}
                            onChange={(value) => {
                              const next = [...metaRows];
                              next[i] = { ...row, value };
                              setMetaRows(next);
                            }}
                          />
                        ) : field?.valueType === 'date' && (!row.value || /^\d{4}-\d{2}-\d{2}/.test(row.value)) ? (
                          <input
                            className="field meta-date"
                            type="date"
                            value={String(row.value).slice(0, 10)}
                            onChange={(e) => {
                              const next = [...metaRows];
                              next[i] = { ...row, value: e.target.value };
                              setMetaRows(next);
                            }}
                            disabled={itemBusy}
                          />
                        ) : (
                          <ValueInput
                            value={row.value}
                            options={showList ? metaValues[row.key] : []}
                            placeholder={field?.valueType === 'list' ? 'value1, value2, …' : 'value'}
                            disabled={itemBusy}
                            onChange={(value) => {
                              const next = [...metaRows];
                              next[i] = { ...row, value };
                              setMetaRows(next);
                            }}
                          />
                        )}
                        <button
                          type="button"
                          className="btn danger"
                          onClick={() => setMetaRows(metaRows.filter((_, j) => j !== i))}
                          disabled={itemBusy}
                          aria-label="Remove field"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="form-row">
                  <MetaAdd catalog={metaCatalog} rows={metaRows} onAdd={(key) => setMetaRows([...metaRows, { key, value: '' }])} />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setMetaRows([...metaRows, { key: '', value: '' }])}
                    disabled={itemBusy}
                  >
                    + Custom field
                  </button>
                </div>
              </>
            )}

            <div className="form-row">
              <button className="btn primary" type="submit" disabled={itemBusy}>
                {itemBusy ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </>
      ) : (
        <p className="small muted" style={{ margin: '8px 0 0' }}>
          Select a folder or book to edit its cover and metadata.
        </p>
      )}
    </div>
  );

  return (
    <>
      <div className="desktop">
      <div className="desktop-area" ref={areaRef}>
        {WINDOW_DEFS.map((def) => {
          const state = wins[def.id];
          const rect = layout[def.id];
          return (
            <Window
              key={`${def.id}-${compact ? 'compact' : 'desktop'}`}
              id={def.id}
              title={def.title}
              icon={def.icon}
              rect={rect}
              minimized={state.min}
              maximized={state.max}
              z={stack.indexOf(def.id) + 1}
              desktopRef={areaRef}
              onFocus={() => focusWindow(def.id)}
              onMinimize={() => minimizeWindow(def.id)}
              onMaximize={() => maximizeWindow(def.id)}
              bodyClass={def.id === 'files' ? 'no-scroll' : ''}
            >
              {def.id === 'files' ? filesWindow : null}
              {def.id === 'folder' ? folderWindow : null}
              {def.id === 'upload' ? uploadWindow : null}
              {def.id === 'users' ? usersWindow : null}
              {def.id === 'item' ? itemWindow : null}
              {def.id === 'health' ? <HealthPanel /> : null}
            </Window>
          );
        })}

        <AnimatePresence>
          {err || msg ? (
            <motion.div
              className={`toast ${err ? 'is-err' : 'is-ok'}`}
              initial={{ opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.18 }}
            >
              <span className="toast-text">{err || msg}</span>
              <button
                type="button"
                className="win-btn toast-close"
                aria-label="Dismiss"
                onClick={() => { setErr(''); setMsg(''); }}
              >
                ✕
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="taskbar">
        <div className="taskbar-brand">
          <span className="taskbar-logo" aria-hidden="true">📚</span>
          <span className="taskbar-brand-text">NervyAI Books</span>
        </div>
        <div className="taskbar-tasks">
          {WINDOW_DEFS.map((def) => {
            const state = wins[def.id];
            const isActive = !state.min && activeId === def.id;
            return (
              <button
                key={def.id}
                type="button"
                className={`taskbar-btn${state.min ? ' is-min' : ''}${isActive ? ' is-active' : ''}`}
                onClick={() => focusWindow(def.id)}
                title={`${def.title}${state.min ? ' (minimized)' : ''}`}
              >
                <span aria-hidden="true">{def.icon}</span>
                <span className="taskbar-btn-text">{def.title}</span>
              </button>
            );
          })}
        </div>
        <div className="taskbar-user">
          <span className="small taskbar-user-name">👤 {user?.username || 'user'}</span>
          <button className="btn taskbar-logout" type="button" onClick={logout}>Log out</button>
        </div>
      </div>
      </div>

      <AnimatePresence>
        {showWelcome ? (
          <WelcomeSplash
            username={user?.username || 'user'}
            onDone={() => setShowWelcome(false)}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}
