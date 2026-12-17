import { Link } from 'react-router-dom';
import { demoUsers, demoDevices, demoAlerts } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, StatCard, StatusBadge, Loading, EmptyState } from '../../components/ui.jsx';
import { formatAgo, formatTime } from '../../components/format.js';

export default function AdminOverview() {
  const { loading, data } = useDemoData(() => demoDevices);
  if (loading) return <Loading />;

  const customers = demoUsers.filter((u) => u.role === 'customer').length;
  const online = data.filter((d) => d.online).length;
  const unread = demoAlerts.filter((a) => !a.is_read);

  return (
    <>
      <PageHeader title="Admin Overview" subtitle="All customers and devices." />
      <div className="grid stats">
        <StatCard label="Customers" value={customers} />
        <StatCard label="Devices" value={data.length} />
        <StatCard label="Online now" value={online} />
        <StatCard label="Unread alerts" value={unread.length} />
      </div>
      <div className="grid two">
        <div className="card">
          <div className="card-head"><h3>Devices</h3><Link to="/admin/devices">All devices →</Link></div>
          {!data.length ? <EmptyState title="No devices registered" /> : (
            <div className="list">
              {data.map((d) => (
                <Link key={d.id} to={`/admin/devices/${d.id}`} className="list-item link-row">
                  <div><strong>{d.device_id}</strong> · {d.device_name}<div className="muted small">{d.owner || 'Unassigned'} · {formatAgo(d.last_seen)}</div></div>
                  <StatusBadge status={d.online ? 'Online' : 'Offline'} />
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-head"><h3>Unread alerts</h3><Link to="/admin/alerts">All alerts →</Link></div>
          {!unread.length ? <EmptyState title="No unread alerts" /> : (
            <div className="list">
              {unread.map((a) => (
                <div key={a.id} className="list-item">
                  <div><strong>{a.device_id}</strong> · {a.message}<div className="muted small">{formatTime(a.created_at)}</div></div>
                  <StatusBadge status={a.severity} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
