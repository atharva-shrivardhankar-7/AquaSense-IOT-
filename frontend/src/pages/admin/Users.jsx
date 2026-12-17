import { useState } from 'react';
import { useApi } from '../../lib/useApi.js';
import { api } from '../../lib/api.js';
import { PageHeader, EmptyState, DataState, StatusBadge, ErrorBox } from '../../components/ui.jsx';
import { formatTime } from '../../components/format.js';

export default function Users() {
  const res = useApi('/api/admin/users');
  const [q, setQ] = useState('');
  const [form, setForm] = useState({ full_name: '', email: '', password: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const users = (res.data?.users || []).filter((u) => `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function create(e) {
    e.preventDefault();
    setMsg('');
    setErr(null);
    setBusy(true);
    try {
      await api('/api/admin/users', { method: 'POST', body: form });
      setMsg(`Customer ${form.email} created. Give them their email and temporary password; they can change it in Profile.`);
      setForm({ full_name: '', email: '', password: '' });
      res.reload();
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Users" actions={<input className="input" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />} />
      <div className="grid two-one">
        <DataState {...res} onRetry={res.reload} isEmpty={!users.length} empty={<EmptyState title="No users found" />}>
          <div className="table-wrap card">
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Devices</th><th>Created</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}><td>{u.full_name || '—'}</td><td>{u.email}</td><td><StatusBadge status={u.role} /></td><td>{u.devices}</td><td>{formatTime(u.created_at)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataState>
        <form className="card form-card" onSubmit={create}>
          <h3>Add customer</h3>
          <label>Full name<input className="input" value={form.full_name} onChange={set('full_name')} /></label>
          <label>Email<input className="input" type="email" value={form.email} onChange={set('email')} required /></label>
          <label>Temporary password<input className="input" type="text" value={form.password} onChange={set('password')} minLength={8} required autoComplete="off" /></label>
          {msg && <div className="notice info small">{msg}</div>}
          <ErrorBox error={err} />
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create customer'}</button>
          <p className="muted small">New accounts are always customers. Admins can only be made with the server script.</p>
        </form>
      </div>
    </>
  );
}
