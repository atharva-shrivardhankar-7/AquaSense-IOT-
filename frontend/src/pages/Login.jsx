import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { configMissing } from '../lib/supabase.js';

export default function Login({ admin = false }) {
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      <form className="card login-card" onSubmit={submit}>
        <div className="brand center"><span className="brand-dot" /> AquaSense</div>
        <h1>{admin ? 'Admin login' : 'Customer login'}</h1>
        {configMissing && (
          <div className="notice warn small">
            Supabase is not configured. Copy <code>frontend/.env.example</code> to <code>frontend/.env</code> and fill in the values.
          </div>
        )}
        <label>Email<input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
        <label>Password<input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="btn full" type="submit" disabled={busy || configMissing}>{busy ? 'Logging in…' : 'Log in'}</button>
        <p className="muted small center">
          {admin ? <Link to="/login">Customer login</Link> : <Link to="/admin/login">Admin login</Link>}
        </p>
        {!admin && <p className="muted small center">No account? Ask your AquaSense administrator.</p>}
      </form>
    </div>
  );
}
