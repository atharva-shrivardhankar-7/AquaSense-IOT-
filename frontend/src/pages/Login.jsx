import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { configMissing } from '../lib/supabase.js';
import Icon from '../components/icons.jsx';
import logo from '../assets/logo.svg';

const FEATURES = [
  ['live', 'Live temperature & TDS readings'],
  ['bell', 'Instant alerts when water quality drops'],
  ['history', 'History, charts and downloadable reports'],
];

export default function Login({ admin = false }) {
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/app'} replace />;

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!email || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      const u = await login(email.trim(), password);
      if (admin && u.role !== 'admin') {
        setError('This account is not an admin. Opening the customer dashboard.');
        setTimeout(() => navigate('/app', { replace: true }), 1200);
        return;
      }
      navigate(u.role === 'admin' ? '/admin' : '/app', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-hero" aria-hidden="true">
        <div className="login-hero-inner">
          <div className="brand light"><img src={logo} alt="" className="brand-logo" /> AquaSense</div>
          <div className="hero-copy">
            <h2>Clean water,<br />measured in real time.</h2>
            <p>Smart IoT sensors that watch your tank around the clock, so you always know what you are drinking.</p>
            <ul className="hero-features">
              {FEATURES.map(([icon, text]) => (
                <li key={text}><span className="hero-ico"><Icon name={icon} size={16} /></span>{text}</li>
              ))}
            </ul>
          </div>
          <div className="hero-foot">© AquaSense IoT · Smart water monitoring</div>
        </div>
      </section>

      <section className="login-side">
        <form className="login-card" onSubmit={submit}>
          <div className="brand mobile-only"><img src={logo} alt="" className="brand-logo" /> AquaSense</div>
          <div className="login-pill">
            <Icon name={admin ? 'shield' : 'drop'} size={14} /> {admin ? 'Admin console' : 'Customer portal'}
          </div>
          <h1>{admin ? 'Admin login' : 'Customer login'}</h1>
          <p className="muted login-sub">Welcome back! Please sign in to continue.</p>
          {configMissing && (
            <div className="notice warn small">
              Supabase is not configured. Copy <code>frontend/.env.example</code> to <code>frontend/.env</code> and fill in the values.
            </div>
          )}
          <label>Email
            <span className="input-icon">
              <Icon name="mail" size={17} />
              <input className="input" type="email" placeholder="you@example.com" value={email}
                onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
            </span>
          </label>
          <label>Password
            <span className="input-icon">
              <Icon name="lock" size={17} />
              <input className="input has-toggle" type={showPassword ? 'text' : 'password'} placeholder="Enter your password"
                value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              <button type="button" className="pw-toggle" onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}
                title={showPassword ? 'Hide password' : 'Show password'}>
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </span>
          </label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="btn full btn-lg" type="submit" disabled={busy || configMissing}>
            {busy ? <><span className="spinner light" /> Logging in…</> : 'Log in'}
          </button>
          <div className="login-switch">
            {admin ? <Link to="/login">← Customer login</Link> : <Link to="/admin/login">Admin login →</Link>}
          </div>
          {!admin && <p className="muted small center">No account? Ask your AquaSense administrator.</p>}
        </form>
      </section>
    </div>
  );
}
