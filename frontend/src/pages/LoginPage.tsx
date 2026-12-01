import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { IconArrowRight, IconBuildingWarehouse } from '@tabler/icons-react';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { API_BASE_URL } from '../api/client';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const message = sessionStorage.getItem('shelfshuttle.sessionExpired');
    if (message) {
      setError(message);
      sessionStorage.removeItem('shelfshuttle.sessionExpired');
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const timer = window.setTimeout(() => setSlow(true), 4000);
    try {
      await login(username.trim(), password);
      navigate((location.state as { from?: string } | null)?.from || '/', { replace: true });
    } catch (reason) {
      const failure = reason as ApiError;
      setError(reason instanceof TypeError
        ? `Unable to reach the warehouse server at ${API_BASE_URL}. Check your connection and try again.`
        : failure.status === 401
          ? 'Username or password is incorrect.'
          : failure.message || 'Unable to sign in. Please try again.');
    } finally {
      window.clearTimeout(timer);
      setSlow(false);
      setBusy(false);
    }
  }

  return <div className="login-screen">
    <div className="login-visual">
      <div className="login-visual-inner"><div className="login-emblem"><IconBuildingWarehouse size={28} /></div><div className="eyebrow">WAREHOUSE OPERATIONS</div><h1>Every pallet.<br /><span>Right where it belongs.</span></h1><p>Real-time visibility and control for your warehouse floor.</p>
        <div className="login-mini-map" aria-hidden="true">{Array.from({ length: 25 }, (_, i) => <span key={i} className={i === 0 ? 'mini-transfer' : [3, 8, 14, 20].includes(i) ? 'mini-occupied' : ''} />)}</div>
        <div className="login-visual-foot"><span className="live-dot" /> Live warehouse monitoring</div>
      </div>
    </div>
    <main className="login-form-side"><div className="login-card"><div className="login-mobile-brand"><span className="brand-mark">S</span> ShelfShuttle</div><div className="eyebrow">WELCOME BACK</div><h2>Sign in to your workspace</h2><p className="muted">Enter your credentials to continue.</p>
      <form onSubmit={submit} className="form-stack">
        <label>Username<input autoComplete="username" required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Your username" /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" /></label>
        {error && <div role="alert" className="inline-error">{error}</div>}
        {slow && <div className="inline-info">The server may be waking up. Please wait while we connect…</div>}
        <button className="button button-primary login-submit" type="submit" disabled={busy}>{busy ? <><span className="spinner spinner-white" /> Signing in…</> : <>Sign in <IconArrowRight size={17} /></>}</button>
      </form><div className="login-note">Access is managed by your warehouse administrator.</div>
    </div></main>
  </div>;
}
