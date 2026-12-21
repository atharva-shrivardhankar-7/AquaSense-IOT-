import { useState } from 'react';
import { useApi } from '../../lib/useApi.js';
import { api } from '../../lib/api.js';
import { PageHeader, EmptyState, DataState, StatusBadge } from '../../components/ui.jsx';
import { useAction, ActionButton, FormError } from '../../components/feedback.jsx';
import { formatTime } from '../../components/format.js';
import BulkUpload from '../../components/BulkUpload.jsx';

export default function Users() {
  const res = useApi('/api/admin/users');
  const [q, setQ] = useState('');
  const [form, setForm] = useState({ full_name: '', email: '', password: '' });
  const [msg, setMsg] = useState('');

  const users = (res.data?.users || []).filter((u) => `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const action = useAction(async () => {
    setMsg('');
    await api('/api/admin/users', { method: 'POST', body: form });
    setMsg(`Customer ${form.email} created. Give them their email and temporary password; they can change it in Profile.`);
    setForm({ full_name: '', email: '', password: '' });
    res.reload();
    return `Customer ${form.email} created.`;
  });

  return (
    <>
      <PageHeader title="Users" actions={<input className="input" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />} />
      <div className="grid two-one">
        <DataState {...res} onRetry={res.reload} isEmpty={!users.length} empty={<EmptyState title="No users found" />}>
          <div className="table-wrap card">
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Phone</th><th>Devices</th><th>Created</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}><td>{u.full_name || '—'}</td><td>{u.email}</td><td><StatusBadge status={u.role} /></td><td>{u.phone || '—'}</td><td>{u.devices}</td><td>{formatTime(u.created_at)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </DataState>
        <form className="card form-card" onSubmit={action.submit}>
          <h3>Add customer</h3>
          <label>Full name<input className="input" value={form.full_name} onChange={set('full_name')} /></label>
          <label>Email<input className="input" type="email" value={form.email} onChange={set('email')} required /></label>
          <label>Temporary password<input className="input" type="text" value={form.password} onChange={set('password')} minLength={8} required autoComplete="off" /></label>
          {msg && <div className="notice info small">{msg}</div>}
          <FormError action={action} />
          <ActionButton action={action} busyText="Creating…" doneText="Created">Create customer</ActionButton>
          <p className="muted small">New accounts are always customers. Admins can only be made with the server script.</p>
        </form>
      </div>
      <BulkUpload existingEmails={new Set((res.data?.users || []).map((u) => u.email.toLowerCase()))} onDone={res.reload} />
    </>
  );
}
