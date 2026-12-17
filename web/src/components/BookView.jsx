import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { api, mediaUrl } from '../api.js';

function prettyKey(key) {
  return key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDate(value) {
  if (typeof value !== 'string') return String(value);
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function formatValue(value, type) {
  if (value == null || value === '') return null;
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  if (type === 'date') return formatDate(value);
  if (type === 'url') {
    return (
      <a href={String(value)} target="_blank" rel="noreferrer">
        {String(value)}
      </a>
    );
  }
  return String(value);
}

function buildTree(comments) {
  const map = new Map(comments.map((c) => [c.id, { ...c, children: [] }]));
  const roots = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) map.get(node.parentId).children.push(node);
    else roots.push(node);
  }
  return roots;
}

function CommentNode({ node, me, onReply, onDelete, readOnly }) {
  return (
    <li className="comment">
      <div className="comment-head">
        <b>{node.username}</b>
        <span>{new Date(node.createdAt).toLocaleString()}</span>
      </div>
      <div className="comment-body">{node.body}</div>
      {readOnly ? null : (
        <div className="comment-actions">
          <button type="button" onClick={() => onReply(node)}>
            Reply
          </button>
          {me && (me.id === node.userId || me.role === 'admin') ? (
            <button type="button" className="danger" onClick={() => onDelete(node)}>
              Delete
            </button>
          ) : null}
        </div>
      )}
      {node.children.length ? (
        <ul className="comment-children">
          {node.children.map((child) => (
            <CommentNode
              key={child.id}
              node={child}
              me={me}
              onReply={onReply}
              onDelete={onDelete}
              readOnly={readOnly}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export default function BookView({ book, me, onBack, onOpenRelated }) {
  const [fields, setFields] = useState([]);
  const [rating, setRating] = useState(book.myRating || 0);
  const [stats, setStats] = useState({ avg: book.ratingAvg ?? null, count: book.ratingCount ?? 0 });
  const [comments, setComments] = useState([]);
  const [related, setRelated] = useState([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .metadataFields()
      .then((r) => alive && setFields(r.fields || []))
      .catch(() => {});
    api
      .comments(book.id)
      .then((r) => alive && setComments(r.comments || []))
      .catch(() => {})
      .finally(() => alive && setLoaded(true));
    api
      .relatedBooks(book.id)
      .then((r) => alive && setRelated(r.books || []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [book.id]);

  const catalog = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields]);
  const metadata = book.metadata && typeof book.metadata === 'object' ? book.metadata : {};
  const metaEntries = Object.keys(metadata)
    .map((key) => ({ key, value: metadata[key], field: catalog.get(key) }))
    .filter((e) => formatValue(e.value, e.field?.valueType) !== null)
    .sort((a, b) => {
      const oa = a.field?.sortOrder ?? 999;
      const ob = b.field?.sortOrder ?? 999;
      return oa - ob || a.key.localeCompare(b.key);
    });

  const author = metadata.author || metadata.coauthors;
  const series = metadata.series
    ? `${metadata.series}${metadata.series_index ? ` #${metadata.series_index}` : ''}`
    : null;
  const year = metadata.published_at ? String(metadata.published_at).slice(0, 4) : null;
  const tree = useMemo(() => buildTree(comments), [comments]);
  const isGuest = me?.role === 'guest';
  const url = mediaUrl(book.path);
  const filename = book.path.split('/').pop();

  async function rate(stars) {
    const next = rating === stars ? null : stars;
    const previous = rating;
    setRating(next || 0);
    try {
      const res = await api.rateBook(book.id, next);
      setStats({ avg: res.avg, count: res.count });
    } catch {
      setRating(previous);
    }
  }

  async function submitComment(e) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.addComment(book.id, body, replyTo?.id || null);
      setComments((prev) => [...prev, res.comment]);
      setDraft('');
      setReplyTo(null);
    } catch (e2) {
      setError(e2.message || 'comment_failed');
    } finally {
      setBusy(false);
    }
  }

  async function removeComment(node) {
    if (!window.confirm('Delete this comment and its replies?')) return;
    try {
      await api.deleteComment(node.id);
      setComments((prev) => prev.filter((c) => c.id !== node.id && c.parentId !== node.id));
    } catch (e2) {
      setError(e2.message || 'delete_failed');
    }
  }

  return (
    <div className="book-view">
      <header className="book-view-head">
        <button type="button" className="search-back" onClick={onBack} aria-label="Back">
          ←
        </button>
        <span className="book-view-path">{book.path}</span>
        <div className="book-view-links">
          <button type="button" className="book-link" onClick={() => window.open(url, '_blank', 'noopener')}>
            Read
          </button>
          <a className="book-link" href={url} download={filename}>
            Download
          </a>
        </div>
      </header>

      <div className="book-view-scroll">
        <article className="book-article">
          <div className="book-kicker">
            {(book.format || 'book').toUpperCase()}
            {book.sizeBytes ? ` · ${(book.sizeBytes / 1024).toFixed(0)} KB` : ''}
            {book.isActive === false ? ' · hidden' : ''}
          </div>
          <h1 className="book-view-title">{book.title}</h1>
          <p className="book-byline">
            {[author, series, year].filter(Boolean).join(' · ') || 'Unknown author'}
          </p>

          <div className="book-layout">
            <figure className="book-cover">
              {book.coverUrl ? (
                <img src={book.coverUrl} alt="" />
              ) : (
                <span>{book.title.slice(0, 1).toUpperCase()}</span>
              )}
            </figure>

            <div className="book-facts">
              <div className="detail-rating" role="group" aria-label="Your rating">
                <span className="detail-rating-label">Rating</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`star-btn ${n <= rating ? 'on' : ''}`}
                    onClick={() => rate(n)}
                    aria-label={`${n} star${n === 1 ? '' : 's'}`}
                  >
                    ★
                  </button>
                ))}
                {stats.count > 0 ? (
                  <span className="detail-rating-avg">
                    {stats.avg?.toFixed(1)} <span>({stats.count})</span>
                  </span>
                ) : null}
              </div>
              {isGuest ? (
                <p className="guest-note">Guest mode · sign in to rate and comment.</p>
              ) : null}

              <dl className="meta-table">
                {metaEntries.map(({ key, value, field }) => (
                  <div className="meta-row" key={key}>
                    <dt>{field?.label || prettyKey(key)}</dt>
                    <dd>{formatValue(value, field?.valueType)}</dd>
                  </div>
                ))}
              </dl>
              {metaEntries.length === 0 ? <p className="book-empty">No metadata yet.</p> : null}
            </div>
          </div>

          {book.description ? <p className="book-lede">{book.description}</p> : null}

          <section className="book-section">
            <h2 className="book-section-title">
              Comments <span className="count">{comments.length}</span>
            </h2>
            {isGuest ? (
              <p className="book-empty">Sign in to comment.</p>
            ) : (
            <form className="comment-form" onSubmit={submitComment}>
              {replyTo ? (
                <div className="comment-reply-to">
                  Replying to <b>{replyTo.username}</b>
                  <button type="button" onClick={() => setReplyTo(null)}>
                    cancel
                  </button>
                </div>
              ) : null}
              <textarea
                className="comment-input"
                rows={3}
                placeholder="Write a comment…"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={busy}
              />
              <div className="comment-form-actions">
                <button type="submit" className="btn primary" disabled={busy || !draft.trim()}>
                  {busy ? 'Sending…' : 'Comment'}
                </button>
              </div>
            </form>
            )}
            {error ? <p className="form-error">{error}</p> : null}
            {loaded && tree.length === 0 ? (
              <p className="book-empty">No comments yet.</p>
            ) : (
              <ul className="comment-tree">
                {tree.map((node) => (
                  <CommentNode
                    key={node.id}
                    node={node}
                    me={me}
                    onReply={(n) => {
                      setReplyTo(n);
                      document.querySelector('.comment-input')?.focus();
                    }}
                    onDelete={removeComment}
                    readOnly={isGuest}
                  />
                ))}
              </ul>
            )}
          </section>

          {related.length ? (
            <section className="book-section">
              <h2 className="book-section-title">Recommended</h2>
              <div className="related-row">
                {related.map((item, i) => (
                  <motion.button
                    type="button"
                    className="related-card"
                    key={item.path}
                    onClick={() => onOpenRelated(item.id)}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.04, 0.3), duration: 0.35 }}
                  >
                    <span className="related-cover">
                      {item.coverUrl ? (
                        <img src={item.coverUrl} alt="" loading="lazy" />
                      ) : (
                        <span>{item.title.slice(0, 1).toUpperCase()}</span>
                      )}
                    </span>
                    <span className="related-title">{item.title}</span>
                  </motion.button>
                ))}
              </div>
            </section>
          ) : null}
        </article>
      </div>
    </div>
  );
}
