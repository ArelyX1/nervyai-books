import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';

/**
 * Login con el diseño "old internet" heredado de app/ (ventana Win95).
 * Mantiene el flujo de mbooks: se lee el form (autofill), cooldown y límite.
 */
export default function Login({ onLoggedIn }) {
  const formRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [remaining, setRemaining] = useState(5);
  const [cooldownMs, setCooldownMs] = useState(0);

  useEffect(() => {
    if (cooldownMs <= 0) return undefined;
    const t = setInterval(() => {
      setCooldownMs((ms) => Math.max(0, ms - 1000));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownMs > 0]);

  async function enterAsGuest() {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/guest', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        onLoggedIn(data.user);
        return;
      }
      setError(
        data.error === 'guest_disabled'
          ? 'Guest access is disabled.'
          : 'Could not enter as guest.'
      );
    } catch {
      setError('Network error while entering as guest.');
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    if (cooldownMs > 0 || loading) return;
    const fd = new FormData(formRef.current);
    const username = String(fd.get('username') || '').trim();
    const password = String(fd.get('password') || '');
    if (!username || !password) {
      setError('Enter your username and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        onLoggedIn(data.user);
        return;
      }
      if (data.error === 'cooldown') {
        setCooldownMs(Number(data.retryAfterMs || 180000));
        setRemaining(0);
        setError('Too many attempts. Wait for the cooldown before trying again.');
      } else if (data.error === 'unauthorized') {
        setRemaining((r) => Math.max(0, r - 1));
        setError('Wrong username or password.');
      } else if (data.error === 'missing_credentials') {
        setError('Enter your username and password.');
      } else {
        setError('Could not sign in. Check the configuration.');
      }
    } catch {
      setError('Network error while signing in.');
    } finally {
      setLoading(false);
    }
  }

  const blocked = cooldownMs > 0;
  const mm = Math.floor(cooldownMs / 60000);
  const ss = String(Math.floor((cooldownMs % 60000) / 1000)).padStart(2, '0');

  return (
    <div className="w95-login">
      <motion.div
        className="login-window"
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="welcome-titlebar login-titlebar">
          <span className="welcome-title-label">📚 Nervy Books Manager</span>
          <span className="welcome-title-buttons" aria-hidden="true">
            <span>_</span>
            <span>□</span>
            <span>✕</span>
          </span>
        </div>

        <div className="login-banner">
          <div className="login-banner-icon" aria-hidden="true">🔐</div>
          <div className="login-banner-text">
            <div className="login-banner-title">Welcome to the book manager</div>
            <div className="login-banner-sub">Sign in to manage your local library.</div>
          </div>
        </div>

        <div className="login-body">
          <form ref={formRef} onSubmit={onSubmit} noValidate>
            <fieldset className="login-group">
              <legend>Account</legend>
              <div className="login-field">
                <label className="label" htmlFor="username">User name:</label>
                <input
                  id="username"
                  name="username"
                  className="field"
                  defaultValue=""
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  disabled={loading || blocked}
                />
              </div>
              <div className="login-field">
                <label className="label" htmlFor="password">Password:</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  className="field"
                  defaultValue=""
                  autoComplete="current-password"
                  enterKeyHint="go"
                  disabled={loading || blocked}
                />
              </div>
            </fieldset>

            {error ? (
              <div className="login-msgbox">
                <div className="login-msgbox-title">⚠ Sign in</div>
                <div className="login-msgbox-body">{error}</div>
              </div>
            ) : null}

            {blocked ? (
              <div className="win-inset cooldown-box">
                <b>Cooldown active:</b> {mm}:{ss} (limit: 5 attempts)
              </div>
            ) : (
              <div className="small muted login-hint">
                Allowed attempts: 5 · Cooldown: 3 min
              </div>
            )}

            <div className="login-actions">
              <button className="btn primary login-submit" type="submit" disabled={loading || blocked}>
                {loading ? 'Signing in…' : 'Sign in'}
              </button>
            </div>
            <div className="login-guest">
              <button
                type="button"
                className="btn guest-btn"
                onClick={enterAsGuest}
                disabled={loading || blocked}
              >
                Continue as guest
              </button>
              <span className="small muted">Read only · no rating or comments</span>
            </div>
          </form>
        </div>

        <div className="login-statusbar">
          <span className="status-cell">{blocked ? 'Status: locked' : 'Status: ready'}</span>
          <span className="status-cell">Attempts left: {blocked ? 0 : remaining}</span>
          <span className="status-cell status-cell-grow">nervy books · local</span>
        </div>
      </motion.div>
    </div>
  );
}
