import { useEffect, useState } from 'react';
import { motion } from 'motion/react';

function fmtBytes(n) {
  if (n === null || n === undefined) return 'n/a';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = Number(n);
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function pct(value, total) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, (value / total) * 100));
}

function Gauge({ label, value, total, color, caption }) {
  const p = pct(value, total);
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="gauge">
      <svg viewBox="0 0 110 110" className="gauge-svg" role="img" aria-label={`${label}: ${Math.round(p)}%`}>
        <circle cx="55" cy="55" r={r} fill="none" stroke="#b8b8b8" strokeWidth="12" />
        <motion.circle
          cx="55"
          cy="55"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - p / 100) }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          transform="rotate(-90 55 55)"
        />
        <text x="55" y="52" textAnchor="middle" className="gauge-value">{Math.round(p)}%</text>
        <text x="55" y="68" textAnchor="middle" className="gauge-caption">{caption}</text>
      </svg>
      <div className="gauge-label">{label}</div>
    </div>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint ? <div className="stat-hint">{hint}</div> : null}
    </div>
  );
}

export default function HealthPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        const d = await res.json().catch(() => ({}));
        if (!alive) return;
        if (res.ok && d.ok) {
          setData(d);
          setError('');
        } else {
          setError(d.error || 'Health check failed');
        }
      } catch {
        if (alive) setError('Network error while loading health data');
      }
    }
    load();
    const t = setInterval(load, 10000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  if (!data) {
    return (
      <div className="health">
        <div className="health-loading">{error || 'Loading system health…'}</div>
      </div>
    );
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

  return (
    <div className="health">
      <div className={`health-pill ${online ? 'is-ok' : 'is-bad'}`}>
        <span className="dot" />
        Books backend {online ? 'online' : 'offline'}
        {pod ? ` · ${pod.ready ? 'ready' : pod.phase} · ${pod.restarts} restart${pod.restarts === 1 ? '' : 's'}` : ''}
      </div>

      <div className="gauges">
        <Gauge
          label="Backend RAM"
          value={usage?.memBytes || 0}
          total={memLimit || 0}
          color="#000080"
          caption={usage?.memBytes ? fmtBytes(usage.memBytes) : 'no metrics'}
        />
        <Gauge
          label="System RAM"
          value={hostMem?.used || 0}
          total={hostMem?.total || 0}
          color="#008080"
          caption={`${fmtBytes(hostMem?.used)} / ${fmtBytes(hostMem?.total)}`}
        />
        <Gauge
          label="Books disk"
          value={disk?.used || 0}
          total={disk?.total || 0}
          color="#800000"
          caption={`${fmtBytes(disk?.used)} / ${fmtBytes(disk?.total)}`}
        />
      </div>

      <div className="stat-grid">
        <Stat label="Backend CPU" value={usage?.cpuMilli != null ? `${usage.cpuMilli} m` : 'n/a'} hint={pod?.cpuLimitMilli ? `limit ${pod.cpuLimitMilli} m` : ''} />
        <Stat label="Books files" value={books.files ?? 0} hint={books.truncated ? 'scan capped' : ''} />
        <Stat label="Folders" value={books.folders ?? 0} />
        <Stat label="Library size" value={fmtBytes(books.bytes)} />
        <Stat label="Free disk" value={fmtBytes(disk?.free)} />
        <Stat label="Host RAM free" value={fmtBytes(hostMem?.available)} />
        <Stat label="Uptime" value={`${uptimeH}h`} />
      </div>

      <div className="bars-block">
        <div className="bars-title">Files by format</div>
        {(books.byExt || []).length === 0 ? (
          <div className="bars-empty">No files yet.</div>
        ) : (
          <div className="bars">
            {books.byExt.map(({ ext, count }) => (
              <div className="bar-row" key={ext}>
                <span className="bar-label">{ext.toUpperCase()}</span>
                <div className="bar-track">
                  <motion.div
                    className="bar-fill"
                    initial={{ width: 0 }}
                    animate={{ width: `${(count / maxExt) * 100}%` }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                  />
                </div>
                <span className="bar-count">{count}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="health-foot">
        {pod ? `Node: ${pod.node || 'n/a'} · ` : ''}
        {backend.k8sAvailable ? 'live cluster metrics' : 'cluster metrics unavailable'} · updates every 10s
      </div>
    </div>
  );
}
