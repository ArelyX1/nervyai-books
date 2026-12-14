import { useEffect } from 'react';
import { motion } from 'motion/react';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Índice de navegación: muestra dónde estás dentro de la jerarquía y permite
 * saltar a cualquier nivel (Books, carpeta, subcarpeta...).
 */
export default function NavMenu({ open, user, breadcrumbs, onNavigate, onClose, onLogout, onSearch }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const entries = user
    ? [{ name: 'Books', path: '' }, ...(breadcrumbs || []).map((c) => ({ name: c.name, path: c.path }))]
    : [{ name: 'Sign in', path: null }];
  const activeIndex = entries.length - 1;

  return (
    <>
      <div className="nav-backdrop" onClick={onClose} />
      <motion.nav
        className="nav-menu"
        initial={{ opacity: 0, y: 12, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Page index"
      >
        {user ? (
          <button type="button" className="nav-search" onClick={onSearch}>
            <span className="nav-search-icon" aria-hidden="true">🔍</span>
            <span>Search library</span>
          </button>
        ) : null}
        <div className="nav-menu-head">Index</div>
        <ol className="nav-menu-list">
          {entries.map((entry, i) => (
            <li key={entry.path ?? entry.name}>
              <button
                type="button"
                className={i === activeIndex ? 'is-active' : ''}
                disabled={entry.path == null}
                onClick={() => {
                  if (entry.path != null) onNavigate(entry.path);
                }}
              >
                <span className="nav-num">{pad(i + 1)}</span>
                <span className="nav-name">{entry.name}</span>
              </button>
            </li>
          ))}
        </ol>
        {user ? (
          <button type="button" className="nav-logout" onClick={onLogout}>
            Sign out
          </button>
        ) : null}
      </motion.nav>
    </>
  );
}
