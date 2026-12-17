import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

// Phase 1: demo login only. Nothing is checked or sent anywhere.
// Phase 4 will replace this with Supabase Auth (email + password).
export default function Login({ admin = false }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  function submit(e) {
    e.preventDefault();
    if (!email || !password) {
      setError('Please enter your email and password.');
      return;
    }
    navigate(admin ? '/admin' : '/app');
  }

  return (
    <div className="login-page">
      <form className="card login-card" onSubmit={submit}>
        <div className="brand center"><span className="brand-dot" /> AquaSense</div>
        <h1>{admin ? 'Admin login' : 'Customer login'}</h1>
        <div className="notice info small">
          Demo mode: any email and password will open the {admin ? 'admin' : 'customer'} dashboard. Real login comes in Phase 4.
        </div>
        <label>Email<input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
        <label>Password<input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
        {error && <div className="form-error">{error}</div>}
        <button className="btn full" type="submit">Log in</button>
        <p className="muted small center">
          {admin ? <Link to="/login">Customer login</Link> : <Link to="/admin/login">Admin login</Link>}
        </p>
      </form>
    </div>
  );
}
