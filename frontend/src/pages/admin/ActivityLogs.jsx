import { demoActivity } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, Loading, EmptyState } from '../../components/ui.jsx';
import { formatTime } from '../../components/format.js';

export default function ActivityLogs() {
  const { loading, data } = useDemoData(() => [...demoActivity].sort((a, b) => b.created_at.localeCompare(a.created_at)));
  if (loading) return <Loading text="Loading activity…" />;

  return (
    <>
      <PageHeader title="Activity Logs" subtitle="Logins, device changes and exports." />
      {!data.length ? <EmptyState title="No activity yet" /> : (
        <div className="table-wrap card">
          <table>
            <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Description</th></tr></thead>
            <tbody>
              {data.map((l) => <tr key={l.id}><td>{formatTime(l.created_at)}</td><td>{l.user}</td><td><code>{l.action}</code></td><td>{l.description}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
