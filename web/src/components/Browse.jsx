import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { placeholderLook } from '../lib/placeholder.js';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Sección de subcarpeta full-width con parallax scroll-linked:
 * la imagen se mueve más lento que la página y el caption aparece/desaparece
 * según el progreso de la sección por el viewport.
 */
function ParallaxSection({ folder, index, total, scrollRef, onOpen }) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    container: scrollRef,
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], ['-11%', '11%']);
  const captionOpacity = useTransform(scrollYProgress, [0, 0.18, 0.82, 1], [0.15, 1, 1, 0.15]);
  const hasCover = Boolean(folder.coverUrl);
  const look = hasCover ? null : placeholderLook(folder.path);

  return (
    <motion.section
      ref={ref}
      className="sub-section"
      onClick={() => onOpen(folder)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      <div className="sub-parallax">
        {hasCover ? (
          <motion.img
            className="sub-parallax-img"
            src={folder.coverUrl}
            alt=""
            style={{ y }}
            draggable="false"
          />
        ) : (
          <motion.div
            className="sub-parallax-img placeholder"
            style={{ y, background: look.bg }}
          />
        )}
        {hasCover ? null : (
          <span className="sub-placeholder-index" style={{ color: look.fg }} aria-hidden="true">
            {pad(index + 1)}
          </span>
        )}
      </div>
      <motion.div className="sub-caption" style={{ opacity: captionOpacity }}>
        <h3 className="sub-name">{folder.name}</h3>
        <span className="sub-meta">
          {pad(index + 1)} / {pad(total)} - {folder.id}
        </span>
      </motion.div>
    </motion.section>
  );
}

function BookCard({ book, index, onOpen }) {
  return (
    <motion.button
      type="button"
      layout
      layoutId={`book-${book.path}`}
      className="book-card"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ delay: index * 0.03, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      onClick={() => onOpen(book)}
    >
      <div className="book-cover-wrap">
        {book.coverUrl ? (
          <img className="book-cover" src={book.coverUrl} alt="" loading="lazy" />
        ) : (
          <div className="book-cover placeholder">{book.title.slice(0, 1).toUpperCase()}</div>
        )}
      </div>
      <div className="book-meta">
        <div className="book-title">{book.title}</div>
        <div className="book-sub">
          {(book.format || 'book').toUpperCase()}
          {book.sizeBytes ? ` · ${(book.sizeBytes / 1024).toFixed(0)} KB` : ''}
        </div>
      </div>
    </motion.button>
  );
}

export default function Browse({ data, onOpenFolder, onOpenBook, onNavigate }) {
  const scrollRef = useRef(null);
  const folders = data?.folders || [];
  const books = data?.books || [];
  const crumbs = data?.breadcrumbs || [];

  return (
    <div className="browse">
      <motion.header layout className="browse-head">
        <div className="crumbs">
          <button type="button" className="crumb" onClick={() => onNavigate('')}>
            Books
          </button>
          {crumbs.map((c) => (
            <span key={c.path} className="crumb-row">
              <span className="crumb-sep">›</span>
              <button type="button" className="crumb" onClick={() => onNavigate(c.path)}>
                {c.name}
              </button>
            </span>
          ))}
        </div>
        <motion.h1 layoutId="browse-title" className="browse-title">
          {crumbs[crumbs.length - 1]?.name || 'Books'}
        </motion.h1>
        <div className="browse-count">
          {folders.length} folders · {books.length} books
        </div>
      </motion.header>

      <div ref={scrollRef} className="browse-scroll">
      {folders.length > 0 ? (
        <section className="section">
          <div className="sub-list">
            {folders.map((f, i) => (
              <ParallaxSection
                key={f.path}
                folder={f}
                index={i}
                total={folders.length}
                scrollRef={scrollRef}
                onOpen={onOpenFolder}
              />
            ))}
          </div>
        </section>
      ) : null}

      {books.length > 0 ? (
        <section className="section">
          <div className="book-grid">
            {books.map((b, i) => (
              <BookCard key={b.path} book={b} index={i} onOpen={onOpenBook} />
            ))}
          </div>
        </section>
      ) : null}

      {folders.length === 0 && books.length === 0 ? (
        <div className="empty-state">
          <p>This folder is empty.</p>
        </div>
      ) : null}
      </div>
    </div>
  );
}
