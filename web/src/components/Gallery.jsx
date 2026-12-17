import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { placeholderLook } from '../lib/placeholder.js';
import Typewriter from './Typewriter.jsx';

const BRAND_TITLE = 'NervyAI Books';

const BRAND_LINES = [
  'I think, therefore I export.',
  'A library is a mind that remembers.',
  'Every book is a door that opens inward.',
  'To read is to borrow another life.',
  'Knowledge grows when it is shared.',
  'Order is the shape of care.',
  'The archive is a conversation across time.',
  'We are what we remember, and what we choose to keep.',
  'A page is a thought that learned to wait.',
];

const BRAND_PHRASES = BRAND_LINES.flatMap((line) => [BRAND_TITLE, line]);

/**
 * Vista archivo: sin scroll de página. La rueda/el swipe mueve la columna
 * vertical de portadas cuadradas; el resto de la pantalla queda fijo.
 */
export default function Gallery({ folders, onOpen }) {
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const rootRef = useRef(null);
  const trackRef = useRef(null);
  const firstRowRef = useRef(null);
  const indexRefs = useRef([]);
  const accRef = useRef(0);
  const lockRef = useRef(0);
  const touchRef = useRef(null);

  const count = folders.length;
  const active = folders[index] || null;
  const clamp = useCallback((i) => Math.min(Math.max(i, 0), Math.max(0, count - 1)), [count]);
  const move = useCallback((dir) => setIndex((i) => clamp(i + dir)), [clamp]);

  // Altura de fila + gap para centrar siempre la tarjeta activa.
  useLayoutEffect(() => {
    const measure = () => {
      const row = firstRowRef.current;
      const track = trackRef.current;
      if (!row || !track) return;
      const gap = parseFloat(getComputedStyle(track).rowGap || getComputedStyle(track).gap) || 0;
      setStep(row.offsetHeight + gap);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (firstRowRef.current) ro.observe(firstRowRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [count]);

  // Rueda: mueve las imágenes, nunca la página.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const now = performance.now();
      if (now < lockRef.current) return;
      accRef.current += e.deltaY;
      if (Math.abs(accRef.current) > 70) {
        move(Math.sign(accRef.current));
        accRef.current = 0;
        lockRef.current = now + 160;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [move]);

  useEffect(() => {
    indexRefs.current[index]?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  function open(folder) {
    if (folder) onOpen(folder);
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        move(1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        move(-1);
      } else if (e.key === 'Enter' && active) {
        open(active, index);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, active, index]);

  function onTouchStart(e) {
    touchRef.current = e.touches[0]?.clientY ?? null;
  }
  function onTouchEnd(e) {
    if (touchRef.current == null) return;
    const dy = touchRef.current - (e.changedTouches[0]?.clientY ?? touchRef.current);
    if (Math.abs(dy) > 40) move(Math.sign(dy));
    touchRef.current = null;
  }

  return (
    <div
      ref={rootRef}
      className="archive"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="archive-brand">
        <Typewriter phrases={BRAND_PHRASES} />
      </div>

      <div className="archive-stage">
        <div className="archive-stack">
          <motion.div
            ref={trackRef}
            className="archive-track"
            animate={{ y: -index * step }}
            transition={{ type: 'spring', stiffness: 240, damping: 30 }}
          >
            {folders.map((folder, i) => {
              const hasCover = Boolean(folder.coverUrl);
              const look = hasCover ? null : placeholderLook(folder.path);
              return (
                <div
                  key={folder.path}
                  ref={i === 0 ? firstRowRef : undefined}
                  className={`archive-row ${i === index ? 'is-active' : ''}`}
                  onClick={() => (i === index ? open(folder) : setIndex(i))}
                  title={i === index ? 'Click to open' : folder.name}
                >
                  <span className="archive-row-title">{folder.id}</span>
                  <div className={`archive-thumb ${hasCover ? '' : 'is-blank'}`}>
                    {hasCover ? (
                      <img src={folder.coverUrl} alt="" draggable="false" />
                    ) : (
                      <span
                        className="archive-blank"
                        style={{ background: look.bg, color: look.fg }}
                      >
                        <span className="archive-blank-title">{folder.name}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </motion.div>
        </div>
      </div>

      <aside className="archive-info">
        {active ? (
          <motion.div
            key={active.path}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
              <div className="archive-count">
                <span>
                  {String(index + 1).padStart(2, '0')}
                  <span className="archive-count-sep"> / </span>
                  {String(count).padStart(2, '0')}
                </span>
                <span className="archive-count-id">{active.id}</span>
              </div>
              <h1 className="archive-title">{active.name}</h1>
              <p className="archive-desc">
                {active.description || `Folder · books/${active.path}`}
              </p>
              <button type="button" className="archive-open" onClick={() => open(active)}>
                Open <span aria-hidden="true">↗</span>
              </button>
          </motion.div>
        ) : (
          <div className="archive-empty">
            <h1 className="archive-title">Empty</h1>
            <p className="archive-desc">No folders inside the books root yet.</p>
          </div>
        )}
      </aside>

      {count > 0 ? (
        <ol className="archive-index">
          {folders.map((folder, i) => (
            <li key={folder.path}>
              <button
                type="button"
                className={i === index ? 'is-active' : ''}
                ref={(el) => {
                  indexRefs.current[i] = el;
                }}
                onClick={() => setIndex(i)}
                onDoubleClick={() => open(folder)}
              >
                <span className="idx-num">{String(i + 1).padStart(2, '0')}</span>
                <span className="idx-name">{folder.name}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="archive-hint">Scroll to browse · click the cover to open</div>
    </div>
  );
}
