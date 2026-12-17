import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { api } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { PageHeader, ErrorBox } from '../../components/ui.jsx';
import { formatTime } from '../../components/format.js';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.full_name);
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState(null);

  async function saveName(e) {
    e.preventDefault();
    setMsg('');
    setErr(null);
    try {
      const { user: u } = await api('/api/me', { method: 'PATCH', body: { full_name: name } });
      setUser(u);
      setMsg('Name saved.');
    } catch (e2) {
      setErr(e2);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setMsg('');
    setErr(null);
    if (pw.length < 8) return setErr(new Error('Password must be at least 8 characters.'));
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return setErr(error);
    setPw('');
    setMsg('Password changed.');
  }

  return (
    <>
      <PageHeader title="Profile" />
      {msg && <div className="notice info" role="status">{msg}</div>}
      <ErrorBox error={err} />
      <div className="grid two">
        <form className="card form-card" onSubmit={saveName}>
          <h3>Account</h3>
          <label>Full name<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></label>
          <label>Email<input className="input" value={user.email} readOnly /></label>
          <label>Role<input className="input" value={user.role} readOnly /></label>
          <label>Member since<input className="input" value={formatTime(user.created_at)} readOnly /></label>
          <button className="btn" type="submit">Save name</button>
        </form>
        <form className="card form-card" onSubmit={changePassword}>
          <h3>Change password</h3>
          <label>New password<input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          <button className="btn" type="submit">Change password</button>
        </form>
      </div>
    </>
  );
}
