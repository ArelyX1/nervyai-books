import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from './api.js';
import Login from './components/Login.jsx';
import Welcome from './components/Welcome.jsx';
import Gallery from './components/Gallery.jsx';
import Browse from './components/Browse.jsx';
import CurtainTransition from './components/CurtainTransition.jsx';
import DotsMorphButton from './components/DotsMorphButton.jsx';
import NavMenu from './components/NavMenu.jsx';
import SearchView from './components/SearchView.jsx';
import BookView from './components/BookView.jsx';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);
  const [phase, setPhase] = useState('login'); // login | welcome | app
  const [path, setPath] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [curtain, setCurtain] = useState(null); // carpeta destino
  const [navOpen, setNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [bookHistory, setBookHistory] = useState([]);

  useEffect(() => {
    api
      .me()
      .then((r) => {
        setUser(r.user);
        setPhase('app');
      })
      .catch(() => {})
      .finally(() => setBooting(false));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.library(path);
      setData(r);
    } catch (e) {
      if (e.status === 401) {
        setUser(null);
        setPhase('login');
      }
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    if (phase === 'app') load();
  }, [phase, load]);

  function onLoggedIn(u) {
    setUser(u);
    setPhase('welcome');
  }

  async function logout() {
    try {
      await api.logout();
    } catch {
      /* ignore */
    }
    setUser(null);
    setData(null);
    setPath('');
    setNavOpen(false);
    setSearchOpen(false);
    setDetail(null);
    setBookHistory([]);
    setPhase('login');
  }

  function openFolder(folder) {
    setCurtain(folder);
  }

  function onReveal() {
    if (curtain) setPath(curtain.path);
  }

  function onCurtainDone() {
    setCurtain(null);
  }

  function navigate(nextPath) {
    setPath(nextPath);
  }

  function openBook(book) {
    setBookHistory((h) => (detail ? [...h, detail] : []));
    setDetail(book);
  }

  function backFromBook() {
    if (bookHistory.length === 0) {
      setDetail(null);
      return;
    }
    setDetail(bookHistory[bookHistory.length - 1]);
    setBookHistory(bookHistory.slice(0, -1));
  }

  async function openRelated(id) {
    try {
      const r = await api.bookById(id);
      setBookHistory((h) => (detail ? [...h, detail] : h));
      setDetail(r.book);
    } catch {
      /* ignore */
    }
  }

  if (booting) return <div className="boot" />;

  return (
    <div className="app">
      <AnimatePresence mode="wait">
        {phase === 'login' ? (
          <motion.div key="login" className="view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Login onLoggedIn={onLoggedIn} />
          </motion.div>
        ) : null}

        {phase === 'welcome' ? (
          <Welcome
            key="welcome"
            username={user?.username}
            onDone={() => setPhase('app')}
          />
        ) : null}
      </AnimatePresence>

      {phase === 'app' ? (
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={detail ? `book-${detail.id}` : searchOpen ? 'search-view' : `view-${path}`}
            className="view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0 } }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            {detail ? (
              <BookView
                book={detail}
                me={user}
                onBack={backFromBook}
                onOpenRelated={openRelated}
              />
            ) : searchOpen ? (
              <SearchView
                onOpenBook={openBook}
                onClose={() => setSearchOpen(false)}
              />
            ) : path === '' ? (
              <Gallery folders={data?.folders || []} onOpen={openFolder} />
            ) : (
              <Browse
                data={data}
                onOpenFolder={openFolder}
                onOpenBook={openBook}
                onNavigate={navigate}
              />
            )}
          </motion.div>
        </AnimatePresence>
      ) : null}

      {loading && phase === 'app' ? <div className="loading-bar" /> : null}

      {curtain ? (
        <CurtainTransition
          key={curtain.path}
          onReveal={onReveal}
          onDone={onCurtainDone}
        />
      ) : null}

      <DotsMorphButton open={navOpen} onClick={() => setNavOpen((v) => !v)} />

      <AnimatePresence>
        {navOpen ? (
          <NavMenu
            key="index"
            open={navOpen}
            user={user}
            breadcrumbs={data?.breadcrumbs || []}
            onNavigate={(next) => {
              setPath(next);
              setSearchOpen(false);
              setDetail(null);
              setBookHistory([]);
              setNavOpen(false);
            }}
            onClose={() => setNavOpen(false)}
            onLogout={logout}
            onSearch={() => {
              setSearchOpen(true);
              setDetail(null);
              setBookHistory([]);
              setNavOpen(false);
            }}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
