import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function AuthPage({ mode = 'login' }) {
  const { login, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState(mode);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (tab === 'login') await login(form.email, form.password);
      else await register({ name: form.name, username: form.username, email: form.email, password: form.password });
      toast('Welcome to Nexus! 👋');
      navigate('/');
    } catch (err) { toast(err.message, true); }
    finally { setBusy(false); }
  };

  const demoLogin = async () => {
    setBusy(true);
    try { await login('alice@demo.app', 'demo1234'); navigate('/'); }
    catch { toast('Demo user not found — run: npm run seed', true); }
    finally { setBusy(false); }
  };

  return (
    <section className="auth-screen">
      <div className="auth-card">
        <div className="logo">🌐 Nexus</div>
        <p className="muted">Connect, post, chat — a full social network in Node.js</p>
        <div className="tabs">
          <button className={`tab${tab === 'login' ? ' active' : ''}`} onClick={() => setTab('login')}>Log in</button>
          <button className={`tab${tab === 'register' ? ' active' : ''}`} onClick={() => setTab('register')}>Sign up</button>
        </div>
        {tab === 'login' ? (
          <form onSubmit={submit}>
            <input name="email" placeholder="Email or username" required value={form.email} onChange={set('email')} autoComplete="username" />
            <input name="password" type="password" placeholder="Password" required value={form.password} onChange={set('password')} autoComplete="current-password" />
            <button className="btn primary block" type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
            <Link className="link center-link" to="/forgot-password">Forgot password?</Link>
          </form>
        ) : (
          <form onSubmit={submit}>
            <input name="name" placeholder="Full name" required value={form.name} onChange={set('name')} autoComplete="name" />
            <input name="username" placeholder="Username (a-z, 0-9, _)" required value={form.username} onChange={set('username')} autoComplete="username" />
            <input name="email" type="email" placeholder="Email" required value={form.email} onChange={set('email')} autoComplete="email" />
            <input name="password" type="password" placeholder="Password (min 8 chars)" required value={form.password} onChange={set('password')} autoComplete="new-password" />
            <button className="btn primary block" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
          </form>
        )}
        <div className="demo-box">
          <strong>Try the demo</strong><br />
          Run <code>npm run seed</code>, then:<br />
          <code>alice@demo.app / demo1234</code>
          <button className="btn small block" type="button" onClick={demoLogin} disabled={busy}>Log in as Alice (demo)</button>
        </div>
      </div>
    </section>
  );
}

export function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    try {
      const d = await api('/auth/forgot-password', { method: 'POST', body: { email } }, false);
      setResult(d);
      toast(d.message);
    } catch (err) { toast(err.message, true); }
  };

  return (
    <section className="auth-screen">
      <div className="auth-card">
        <div className="logo">🌐 Nexus</div>
        <h2>Reset your password</h2>
        <form onSubmit={submit}>
          <input type="email" placeholder="Account email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn primary block" type="submit">Send reset link</button>
        </form>
        {result?.resetToken && (
          <p className="demo-box">Dev mode only — your reset token is{' '}
            <Link to={`/reset-password?token=${result.resetToken}`}><code>{result.resetToken}</code></Link>
            {' '}(in production this arrives by email).</p>
        )}
        <Link className="link center-link" to="/login">← Back to log in</Link>
      </div>
    </section>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const toast = useToast();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password } }, false);
      toast('Password reset! Log in with the new one.');
      navigate('/login');
    } catch (err) { toast(err.message, true); }
  };

  return (
    <section className="auth-screen">
      <div className="auth-card">
        <div className="logo">🌐 Nexus</div>
        <h2>Set a new password</h2>
        {!token && <p className="err-text">Missing reset token — open the link from your email.</p>}
        <form onSubmit={submit}>
          <input type="password" placeholder="New password (min 8)" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <button className="btn primary block" type="submit" disabled={!token}>Update password</button>
        </form>
        <Link className="link center-link" to="/login">← Back to log in</Link>
      </div>
    </section>
  );
}
