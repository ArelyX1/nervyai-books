import { useEffect, useRef, useState } from 'react';

export default function LoginApp() {
  const formRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [remaining, setRemaining] = useState(5);
  const [cooldownMs, setCooldownMs] = useState(0);

  useEffect(() => {
    if (cooldownMs <= 0) return undefined;
    const t = setInterval(() => {
      setCooldownMs((ms) => {
        const next = ms - 1000;
        return next > 0 ? next : 0;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownMs > 0]);

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    if (cooldownMs > 0 || loading) return;
    // Read from the form instead of React state: mobile password managers and
    // iOS/Android autofill often fill fields without firing onChange.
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
        try {
          sessionStorage.setItem('nvmgr:welcome', username);
        } catch {
          /* private mode / storage disabled */
        }
        window.location.assign('/manager');
        return;
      }
      if (typeof data.remaining === 'number') setRemaining(data.remaining);
      if (data.error === 'cooldown') {
        setCooldownMs(Number(data.retryAfterMs || 180000));
        setError('Too many attempts. Wait for the cooldown before trying again.');
      } else if (data.error === 'invalid_credentials') {
        setError(`Wrong username or password. Remaining attempts: ${data.remaining ?? '?'}`);
      } else if (data.error === 'auth_unavailable') {
        setError('The books backend is not reachable.');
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
    <div className="win">
      <div className="titlebar">
        <span>📚 NervyAI Books Manager</span>
        <span className="dots titlebar-dots">[ _ ][ □ ][ x ]</span>
      </div>
      <div className="login-body">
        <div className="login-head">
          <div className="login-icon">🔐</div>
          <div className="login-head-text">
            <div className="login-title">Welcome to the book manager</div>
            <div className="small">Sign in with your Nervy Books account to manage the library.</div>
          </div>
        </div>

        <form ref={formRef} onSubmit={onSubmit} noValidate>
          <div className="login-field">
            <label className="label" htmlFor="username">Username</label>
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
            <label className="label" htmlFor="password">Password</label>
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

          {error ? <div className="err" style={{ marginBottom: 10 }}>{error}</div> : null}
          {blocked ? (
            <div className="win-inset cooldown-box">
              <b>Cooldown active:</b> {mm}:{ss} (limit: 5 attempts)
            </div>
          ) : (
            <div className="small muted" style={{ marginBottom: 10 }}>Allowed attempts: 5 · Cooldown: 3 min</div>
          )}

          <div className="login-actions">
            <span className="small muted">Status: {blocked ? 'locked' : `ready (${remaining} remaining)`}</span>
            <button className="btn primary login-submit" type="submit" disabled={loading || blocked}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </form>

        <hr className="bevel" />
        <div className="small muted">Note: this manager only handles files. Reading happens in Nervy Books.</div>
      </div>
    </div>
  );
}
