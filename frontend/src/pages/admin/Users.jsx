import { useState } from 'react';
import { demoUsers } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, Loading, EmptyState } from '../../components/ui.jsx';
import { formatTime } from '../../components/format.js';

export default function Users() {
  const { loading, data } = useDemoData(() => demoUsers);
  const [q, setQ] = useState('');
  if (loading) return <Loading text="Loading users…" />;

  const shown = data.filter((u) => `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Customer accounts are created in Supabase Auth (Phase 2/4)."
        actions={<input className="input" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />}
      />
      {!shown.length ? <EmptyState title="No users found" /> : (
        <div className="table-wrap card">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Devices</th><th>Created</th></tr></thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.id}><td>{u.full_name}</td><td>{u.email}</td><td>{u.role}</td><td>{u.devices}</td><td>{formatTime(u.created_at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
