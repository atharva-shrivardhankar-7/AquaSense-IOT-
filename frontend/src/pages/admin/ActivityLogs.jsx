import { useApi } from '../../lib/useApi.js';
import { PageHeader, EmptyState, DataState } from '../../components/ui.jsx';
import { formatTime } from '../../components/format.js';

export default function ActivityLogs() {
  const res = useApi('/api/admin/activity', { interval: 15000 });
  const logs = res.data?.logs || [];

  return (
    <>
      <PageHeader title="Activity Logs" subtitle="Logins, device changes, settings and exports (latest 200)." />
      <DataState {...res} onRetry={res.reload} isEmpty={!logs.length} empty={<EmptyState title="No activity yet" />}>
        <div className="table-wrap card">
          <table>
            <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Description</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}><td>{formatTime(l.created_at, true)}</td><td>{l.user?.full_name || l.user?.email || '—'}</td><td><code>{l.action}</code></td><td>{l.description}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataState>
    </>
  );
}
