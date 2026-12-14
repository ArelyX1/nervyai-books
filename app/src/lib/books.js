import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';

export const BOOKS_ROOT = process.env.BOOKS_DIR || '/books';
export const ALLOWED_EXT = new Set(['.pdf', '.epub', '.cbz', '.cbr', '.zip', '.rar', '.7z', '.mobi', '.azw3']);

const MIME_BY_EXT = {
  '.pdf': ['application/pdf'],
  '.epub': ['application/epub+zip', 'application/zip'],
  '.cbz': ['application/vnd.comicbook+zip', 'application/zip', 'application/x-cbz'],
  '.cbr': ['application/vnd.comicbook-rar', 'application/x-rar-compressed', 'application/vnd.rar', 'application/octet-stream'],
  '.zip': ['application/zip', 'application/x-zip-compressed'],
  '.rar': ['application/vnd.rar', 'application/x-rar-compressed', 'application/octet-stream'],
  '.7z': ['application/x-7z-compressed', 'application/octet-stream'],
  '.mobi': ['application/x-mobipocket-ebook', 'application/octet-stream'],
  '.azw3': ['application/vnd.amazon.ebook', 'application/octet-stream'],
};

export function ensureBooksRoot() {
  fs.mkdirSync(BOOKS_ROOT, { recursive: true });
}

export function safeJoin(rel = '') {
  const clean = (rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.some((p) => p === '..' || p === '.' || p.includes('\0'))) {
    throw new Error('invalid_path');
  }
  const full = path.resolve(BOOKS_ROOT, ...parts);
  const root = path.resolve(BOOKS_ROOT);
  if (!full.startsWith(root + path.sep) && full !== root) {
    throw new Error('invalid_path');
  }
  return { full, rel: parts.join('/') };
}

export function sanitizeName(name) {
  // Keep unicode letters/numbers, spaces, dot, dash, underscore; collapse others.
  const base = (name || '')
    .replace(/[\\/]/g, ' ')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[^\p{L}\p{N}\s._()\[\]-]+/gu, '')
    .trim()
    .replace(/\s+/g, ' ');
  return base.slice(0, 180) || 'archivo';
}

export function listDir(rel = '') {
  const { full, rel: safeRel } = safeJoin(rel);
  ensureBooksRoot();
  if (!fs.existsSync(full)) throw new Error('not_found');
  const stat = fs.statSync(full);
  if (!stat.isDirectory()) throw new Error('not_a_directory');
  const entries = fs.readdirSync(full, { withFileTypes: true }).map((d) => {
    const abs = path.join(full, d.name);
    const st = fs.statSync(abs);
    const ext = d.isFile() ? path.extname(d.name).toLowerCase() : '';
    return {
      name: d.name,
      type: d.isDirectory() ? 'dir' : 'file',
      ext,
      size: d.isFile() ? st.size : 0,
      mtimeMs: st.mtimeMs,
      relPath: path.posix.join(safeRel, d.name).replace(/^\/+/, ''),
    };
  });
  // dirs first, then files, alpha
  entries.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' });
  });
  const parent = safeRel ? path.posix.dirname(safeRel) === '.' ? '' : path.posix.dirname(safeRel) : null;
  return { root: BOOKS_ROOT, path: safeRel, parent, entries };
}

export function listTree({ maxDepth = 8, maxCount = 2000 } = {}) {
  ensureBooksRoot();
  const dirs = [];
  const walk = (rel, depth) => {
    if (dirs.length >= maxCount) return;
    let dirents;
    try {
      dirents = fs.readdirSync(path.join(BOOKS_ROOT, rel), { withFileTypes: true });
    } catch {
      return;
    }
    dirents = dirents.filter((d) => d.isDirectory() && !d.name.startsWith('.'));
    dirents.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' }));
    for (const d of dirents) {
      if (dirs.length >= maxCount) return;
      const childRel = path.posix.join(rel, d.name);
      dirs.push({ name: d.name, path: childRel, depth });
      if (depth < maxDepth) walk(childRel, depth + 1);
    }
  };
  walk('', 1);
  return { root: BOOKS_ROOT, dirs, truncated: dirs.length >= maxCount };
}

export function makeDir(relDir, name) {
  const safeName = sanitizeName(name);
  const { full } = safeJoin(path.posix.join(relDir || '', safeName));
  fs.mkdirSync(full, { recursive: true });
  return { ok: true, name: safeName };
}

function readMagic(filePath, len = 16) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(len);
    const n = fs.readSync(fd, buf, 0, len, 0);
    return buf.subarray(0, n);
  } finally {
    fs.closeSync(fd);
  }
}

export function sniffFileType(filePath) {
  const buf = readMagic(filePath, 16);
  const hex = buf.toString('hex');
  const ascii4 = buf.subarray(0, 4).toString('ascii');
  const ascii5 = buf.subarray(0, 5).toString('ascii');

  if (ascii4 === '%PDF') return { ext: '.pdf', label: 'PDF' };
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07)) {
    // ZIP container: could be epub/cbz/zip. Peek for mimetype/file layout.
    try {
      const out = spawnSync('python3', ['-c', `
import sys, zipfile
p=sys.argv[1]
try:
  with zipfile.ZipFile(p) as z:
    names=z.namelist()[:200]
    has_mimetype = 'mimetype' in names
    mt=''
    if has_mimetype:
      mt=z.read('mimetype').decode('utf-8','ignore').strip().lower()
    print('mimetype='+mt)
    print('has_mimetype='+str(has_mimetype).lower())
    print('names='+'|'.join(names[:30]))
except Exception as e:
  print('error='+str(e))
`, filePath], { encoding: 'utf8', timeout: 5000 });
      const text = out.stdout || '';
      const mt = (text.match(/mimetype=([^\n]*)/) || [,''])[1].trim();
      if (mt === 'application/epub+zip') return { ext: '.epub', label: 'EPUB' };
      // Heuristics: cbz tends to contain images; epub has META-INF/container.xml
      if (/META-INF\/container\.xml/.test(text)) return { ext: '.epub', label: 'EPUB' };
      if (/\.(jpg|jpeg|png|webp|gif|avif)\|/i.test(text + '|')) return { ext: '.cbz', label: 'CBZ/ZIP' };
      return { ext: '.zip', label: 'ZIP' };
    } catch {
      return { ext: '.zip', label: 'ZIP' };
    }
  }
  if (ascii4 === 'Rar!' ) return { ext: '.rar', label: 'RAR/CBR' };
  if (buf.length >= 6 && hex.startsWith('377abcaf271c')) return { ext: '.7z', label: '7Z' };
  // MOBI/AZW3 often have 'BOOKMOBI' at offset 60, but we only read 16 bytes; use a secondary read.
  try {
    const fd = fs.openSync(filePath, 'r');
    const b = Buffer.alloc(8);
    fs.readSync(fd, b, 0, 8, 60);
    fs.closeSync(fd);
    if (b.toString('ascii') === 'BOOKMOBI') {
      // Distinguish azw3 vs mobi is non-trivial; accept as ebook container.
      const name = filePath.toLowerCase();
      if (name.endsWith('.azw3')) return { ext: '.azw3', label: 'AZW3' };
      return { ext: '.mobi', label: 'MOBI/AZW' };
    }
  } catch {}
  return { ext: '', label: 'desconocido' };
}

export function validateUploadedFile(tempPath, originalName, claimedMime) {
  const ext = path.extname(originalName || '').toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    return { ok: false, reason: 'extension_not_allowed' };
  }
  const sniff = sniffFileType(tempPath);
  if (!sniff.ext) return { ok: false, reason: 'unknown_signature' };

  // Accept compatible containers (zip-family, rar-family)
  const zipFamily = new Set(['.zip', '.cbz', '.epub']);
  const rarFamily = new Set(['.rar', '.cbr']);
  const mobiFamily = new Set(['.mobi', '.azw3']);
  const extOk =
    sniff.ext === ext ||
    (zipFamily.has(sniff.ext) && zipFamily.has(ext)) ||
    (rarFamily.has(sniff.ext) && rarFamily.has(ext)) ||
    (mobiFamily.has(sniff.ext) && mobiFamily.has(ext));

  if (!extOk) {
    return { ok: false, reason: 'signature_mismatch', sniff };
  }

  if (claimedMime && MIME_BY_EXT[ext] && !MIME_BY_EXT[ext].includes(claimedMime) && claimedMime !== 'application/octet-stream') {
    // Don't hard-fail on mime alone (browsers vary), but require signature match (already done).
  }

  // Basic malware/zip-bomb guard for zip containers.
  if (zipFamily.has(ext)) {
    const z = inspectZip(tempPath);
    if (!z.ok) return z;
  }

  return { ok: true, sniff };
}

function inspectZip(filePath) {
  const script = `
import json, sys, zipfile
p=sys.argv[1]
try:
  with zipfile.ZipFile(p) as z:
    infos=z.infolist()
    total=sum(i.file_size for i in infos)
    compressed=sum(i.compress_size for i in infos) or 1
    ratio=total/compressed
    names=[i.filename for i in infos[:50]]
    bad=[n for n in names if n.startswith('/') or n.startswith('\\\\') or '..' in n.replace('\\\\','/')]
    # reject obvious executables/scripts inside archives
    risky_ext=('.exe','.dll','.bat','.cmd','.ps1','.sh','.js','.vbs','.scr','.msi','.com','.jar')
    risky=[n for n in names if n.lower().endswith(risky_ext)]
    print(json.dumps({"ok":True,"entries":len(infos),"total":total,"ratio":ratio,"bad":bad[:5],"risky":risky[:5]}))
except Exception as e:
  print(json.dumps({"ok":False,"error":str(e)}))
`;
  const out = spawnSync('python3', ['-c', script, filePath], { encoding: 'utf8', timeout: 10000 });
  if (out.status !== 0) return { ok: false, reason: 'zip_inspect_failed' };
  try {
    const data = JSON.parse((out.stdout || '').trim());
    if (!data.ok) return { ok: false, reason: 'zip_invalid' };
    if (data.entries > 20000) return { ok: false, reason: 'zip_too_many_entries' };
    if (data.total > 2 * 1024 * 1024 * 1024) return { ok: false, reason: 'zip_too_large_uncompressed' };
    if (data.ratio > 200 && data.total > 50 * 1024 * 1024) return { ok: false, reason: 'zip_suspicious_ratio' };
    if (data.bad && data.bad.length) return { ok: false, reason: 'zip_path_traversal' };
    if (data.risky && data.risky.length) return { ok: false, reason: 'zip_risky_content', risky: data.risky };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'zip_inspect_failed' };
  }
}

export function uniqueDest(dirFull, baseName) {
  const ext = path.extname(baseName);
  const stem = path.basename(baseName, ext);
  let candidate = `${stem}${ext}`;
  let n = 1;
  while (fs.existsSync(path.join(dirFull, candidate))) {
    candidate = `${stem} (${n})${ext}`;
    n += 1;
  }
  return candidate;
}

export function supportedTargetsFor(srcExt) {
  const e = srcExt.toLowerCase();
  const map = {
    '.pdf': ['.epub', '.cbz'],
    '.epub': ['.pdf'],
    '.cbz': ['.pdf', '.epub'],
    '.cbr': ['.pdf', '.epub'],
    '.zip': ['.pdf', '.epub'],
    '.rar': ['.pdf', '.epub'],
    '.mobi': ['.epub', '.pdf'],
    '.azw3': ['.epub', '.pdf'],
  };
  return map[e] || [];
}

export function convertFile(relPath, targetExt) {
  const src = safeJoin(relPath);
  if (!fs.existsSync(src.full)) throw new Error('not_found');
  const stat = fs.statSync(src.full);
  if (!stat.isFile()) throw new Error('not_a_file');
  const srcExt = path.extname(src.full).toLowerCase();
  const dstExt = ('.' + targetExt.replace(/^\./, '').toLowerCase());
  const allowed = supportedTargetsFor(srcExt);
  if (!allowed.includes(dstExt)) throw new Error('unsupported_conversion');
  if (srcExt === dstExt) throw new Error('same_format');

  const dir = path.dirname(src.full);
  const base = path.basename(src.full, srcExt) + dstExt;
  const outName = uniqueDest(dir, base);
  const outFull = path.join(dir, outName);

  if (srcExt === '.pdf' && dstExt === '.cbz') {
    runScript('pdf2cbz.py', [src.full, outFull, '--dpi', '140', '--format', 'webp', '--quality', '70', '--max-width', '1600']);
  } else if (srcExt === '.pdf' && dstExt === '.epub') {
    runScript('pdfToEpub.py', [src.full, outFull]);
  } else if (srcExt === '.epub' && dstExt === '.pdf') {
    runCmd('ebook-convert', [src.full, outFull, '--paper-size', 'a4', '--pdf-default-font-size', '12']);
  } else if (srcExt === '.cbz' && dstExt === '.pdf') {
    cbzToPdf(src.full, outFull);
  } else if ((srcExt === '.cbz' || srcExt === '.cbr' || srcExt === '.zip' || srcExt === '.rar') && (dstExt === '.epub' || dstExt === '.pdf')) {
    const r = spawnSync('ebook-convert', [src.full, outFull], { encoding: 'utf8', timeout: 1000 * 60 * 10 });
    if (r.status !== 0) {
      if (dstExt === '.pdf') cbzToPdf(src.full, outFull);
      else imagesArchiveToEpub(src.full, outFull);
    }
  } else if ((srcExt === '.mobi' || srcExt === '.azw3') && (dstExt === '.epub' || dstExt === '.pdf')) {
    runCmd('ebook-convert', [src.full, outFull]);
  } else {
    throw new Error('unsupported_conversion');
  }

  if (!fs.existsSync(outFull)) throw new Error('conversion_failed');
  const outStat = fs.statSync(outFull);
  return { ok: true, output: path.posix.join(path.posix.dirname(relPath), outName).replace(/^\.\/?/, ''), size: outStat.size };
}

function scriptsDir() {
  return process.env.SCRIPTS_DIR || path.resolve(process.cwd(), '../k8s/scripts');
}

function runScript(name, args) {
  const script = path.join(scriptsDir(), name);
  const r = spawnSync('python3', [script, ...args], { encoding: 'utf8', timeout: 1000 * 60 * 10 });
  if (r.status !== 0) {
    const msg = (r.stderr || r.stdout || '').slice(-1000);
    const err = new Error('conversion_failed');
    err.detail = msg;
    throw err;
  }
  return r.stdout;
}

function runCmd(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 1000 * 60 * 10 });
  if (r.status !== 0) {
    const err = new Error('conversion_failed');
    err.detail = (r.stderr || r.stdout || '').slice(-1000);
    throw err;
  }
  return r.stdout;
}

function cbzToPdf(src, out) {
  const script = `
import sys, zipfile, os, io
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
imgs=[]
with zipfile.ZipFile(src) as z:
    names=sorted([n for n in z.namelist() if n.lower().endswith(('.jpg','.jpeg','.png','.webp','.gif'))])
    for n in names:
        data=z.read(n)
        im=Image.open(io.BytesIO(data)).convert('RGB')
        imgs.append(im)
if not imgs:
    raise SystemExit('no images')
imgs[0].save(out, save_all=True, append_images=imgs[1:])
`;
  const r = spawnSync('python3', ['-c', script, src, out], { encoding: 'utf8', timeout: 1000 * 60 * 10 });
  if (r.status !== 0) { const e = new Error('conversion_failed'); e.detail = (r.stderr||r.stdout||'').slice(-1000); throw e; }
}

function imagesArchiveToEpub(src, out) {
  // Minimal fallback using ebook-convert if possible; else fail clearly.
  const r = spawnSync('ebook-convert', [src, out], { encoding: 'utf8', timeout: 1000 * 60 * 10 });
  if (r.status !== 0) { const e = new Error('conversion_failed'); e.detail = (r.stderr||r.stdout||'').slice(-1000); throw e; }
}
