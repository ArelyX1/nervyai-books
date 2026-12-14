import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { api } from '../api.js';

const pad = (n) => String(n).padStart(2, '0');

function keywordsOf(metadata) {
  const raw = metadata?.keywords;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') return raw.split(',').map((k) => k.trim()).filter(Boolean);
  return [];
}

function FacetFilter({ field, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!boxRef.current?.contains(e.target)) setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const needle = query.trim().toLowerCase();
  const options = needle
    ? field.values.filter((v) => String(v.value).toLowerCase().includes(needle))
    : field.values;

  return (
    <div className="search-filter" ref={boxRef}>
      <span>{field.label}</span>
      <div className={`filter-combo ${open ? 'is-open' : ''}`}>
        <button
          type="button"
          className="filter-combo-value"
          onClick={() => {
            setOpen((o) => !o);
            setQuery('');
          }}
        >
          <span className={value ? '' : 'is-placeholder'}>{value || 'All'}</span>
          <span className="filter-combo-caret" aria-hidden="true">▾</span>
        </button>
        {open ? (
          <div className="filter-combo-pop">
            <input
              className="filter-combo-search"
              autoFocus
              placeholder={`Search ${field.label.toLowerCase()}…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <ul className="filter-combo-list">
              <li>
                <button
                  type="button"
                  className={!value ? 'is-active' : ''}
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                >
                  <span>All</span>
                </button>
              </li>
              {options.map((v) => (
                <li key={v.value}>
                  <button
                    type="button"
                    className={value === v.value ? 'is-active' : ''}
                    onClick={() => {
                      onChange(v.value);
                      setOpen(false);
                    }}
                  >
                    <span>{v.value}</span>
                    <span className="filter-combo-count">{v.count}</span>
                  </button>
                </li>
              ))}
              {options.length === 0 ? <li className="filter-combo-empty">No matches</li> : null}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function RangeFilter({ field, range, onChange }) {
  const isDate = field.valueType === 'date';
  if (!isDate) {
    return (
      <div className="search-filter search-range">
        <span>{field.label}</span>
        <div className="search-range-inputs">
          <input type="number" min="0" placeholder="Min" value={range.min || ''} onChange={(e) => onChange('min', e.target.value)} />
          <input type="number" min="0" placeholder="Max" value={range.max || ''} onChange={(e) => onChange('max', e.target.value)} />
        </div>
      </div>
    );
  }

  const years = (() => {
    const set = new Set();
    for (const v of field.values || []) {
      const match = String(v.value).match(/\d{4}/);
      if (match) set.add(Number(match[0]));
    }
    if (set.size === 0) set.add(new Date().getFullYear());
    else {
      const min = Math.min(...set);
      const max = Math.max(...set, new Date().getFullYear());
      for (let y = min; y <= max; y++) set.add(y);
    }
    return [...set].sort((a, b) => a - b);
  })();

  const minYear = years[0];
  const maxYear = years[years.length - 1];
  return (
    <div className="search-filter search-range">
      <span>{field.label}</span>
      <div className="search-range-inputs">
        <DatePicker
          selected={range.min ? new Date(Number(range.min), 0, 1) : null}
          onChange={(d) => onChange('min', d ? String(d.getFullYear()) : '')}
          showYearPicker
          dateFormat="yyyy"
          placeholderText="From year"
          className="year-picker-input"
          maxDate={range.max ? new Date(Number(range.max), 11, 31) : new Date(maxYear, 11, 31)}
          isClearable
        />
        <DatePicker
          selected={range.max ? new Date(Number(range.max), 0, 1) : null}
          onChange={(d) => onChange('max', d ? String(d.getFullYear()) : '')}
          showYearPicker
          dateFormat="yyyy"
          placeholderText="To year"
          className="year-picker-input"
          minDate={range.min ? new Date(Number(range.min), 0, 1) : new Date(minYear, 0, 1)}
          isClearable
        />
      </div>
    </div>
  );
}

function ResultRow({ book, index, onOpen }) {
  const m = book.metadata || {};
  const bits = [
    m.author,
    m.area,
    m.published_at ? String(m.published_at).slice(0, 4) : null,
    (book.format || '').toUpperCase(),
  ].filter(Boolean);
  const keywords = keywordsOf(m);
  return (
    <motion.button
      type="button"
      className="search-item"
      onClick={onOpen}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.02, 0.2), duration: 0.3 }}
    >
      <span className="search-cover">
        {book.coverUrl ? (
          <img src={book.coverUrl} alt="" loading="lazy" />
        ) : (
          <span>{book.title.slice(0, 1).toUpperCase()}</span>
        )}
      </span>
      <span className="search-body">
        <span className="search-title">{book.title}</span>
        {bits.length ? <span className="search-meta">{bits.join(' · ')}</span> : null}
        {keywords.length ? (
          <span className="search-tags">
            {keywords.slice(0, 6).map((k) => (
              <span key={k}>{k}</span>
            ))}
          </span>
        ) : null}
      </span>
      <span className="search-index">{pad(index + 1)}</span>
    </motion.button>
  );
}

export default function SearchView({ onOpenBook, onClose }) {
  const [q, setQ] = useState('');
  const [facets, setFacets] = useState([]);
  const [filters, setFilters] = useState({});
  const [ranges, setRanges] = useState({});
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    api
      .searchFacets()
      .then((r) => setFacets(r.fields || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = { q };
        for (const [key, value] of Object.entries(filters)) {
          if (value) params[key] = value;
        }
        for (const [key, range] of Object.entries(ranges)) {
          const field = facets.find((f) => f.key === key);
          const isDate = field?.valueType === 'date';
          if (range.min) {
            params[`${key}_min`] =
              isDate && String(range.min).length === 4 ? `${range.min}-01-01` : range.min;
          }
          if (range.max) {
            params[`${key}_max`] =
              isDate && String(range.max).length === 4 ? `${range.max}-12-31` : range.max;
          }
        }
        const r = await api.search(params);
        if (alive) {
          setResults(r.books || []);
          setSearched(true);
        }
      } catch (e) {
        if (alive) setError(e.message || 'search_failed');
      } finally {
        if (alive) setLoading(false);
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, filters, ranges, facets]);

  const visibleFacets = useMemo(() => facets.filter((f) => f.values?.length), [facets]);
  const activeFilters =
    Object.values(filters).filter(Boolean).length +
    Object.values(ranges).filter((r) => r.min || r.max).length;

  function clearFilters() {
    setFilters({});
    setRanges({});
  }

  function setRange(key, side, value) {
    setRanges((prev) => ({ ...prev, [key]: { ...prev[key], [side]: value } }));
  }

  return (
    <div className="search-view">
      <header className="search-head">
        <div className="search-head-row">
          <button type="button" className="search-back" onClick={onClose} aria-label="Back to library">
            ←
          </button>
          <input
            className="search-input"
            autoFocus
            placeholder="Search the library…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search"
          />
          <span className="search-count">{loading ? '…' : results.length}</span>
        </div>
      </header>

      <div className="search-filters">
        {visibleFacets.map((field) => {
          if (field.filterMode === 'hidden') return null;
          if (field.filterMode === 'text') {
            return (
              <label className="search-filter" key={field.key}>
                <span>{field.label}</span>
                <input
                  value={filters[field.key] || ''}
                  placeholder="Type to filter…"
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                />
              </label>
            );
          }
          if (field.filterMode === 'range') {
            return (
              <RangeFilter
                key={field.key}
                field={field}
                range={ranges[field.key] || {}}
                onChange={(side, value) => setRange(field.key, side, value)}
              />
            );
          }
          return (
            <FacetFilter
              key={field.key}
              field={field}
              value={filters[field.key] || ''}
              onChange={(value) => setFilters((prev) => ({ ...prev, [field.key]: value }))}
            />
          );
        })}
        {activeFilters > 0 ? (
          <button type="button" className="search-clear" onClick={clearFilters}>
            Clear ({activeFilters})
          </button>
        ) : null}
      </div>

      <div className="search-results">
        {error ? <p className="search-empty">{error}</p> : null}
        {!error && searched && !loading && results.length === 0 ? (
          <p className="search-empty">Nothing found.</p>
        ) : null}
        {results.map((book, i) => (
          <ResultRow key={book.path} book={book} index={i} onOpen={() => onOpenBook(book)} />
        ))}
      </div>
    </div>
  );
}
