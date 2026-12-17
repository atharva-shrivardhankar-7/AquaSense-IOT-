import { Link } from 'react-router-dom';
import { useApi } from '../../lib/useApi.js';
import { PageHeader, StatCard, StatusBadge, EmptyState, DataState, ConnectionBadge } from '../../components/ui.jsx';
import { formatAgo, formatTime } from '../../components/format.js';

export default function AdminOverview() {
  const stats = useApi('/api/admin/statistics', { interval: 5000 });
  const devices = useApi('/api/admin/devices', { interval: 5000 });
  const alerts = useApi('/api/alerts?unread=true', { interval: 10000 });
  const s = stats.data?.statistics;

  return (
    <>
      <PageHeader title="Admin Overview" subtitle="All customers and devices." />
      <DataState {...stats} onRetry={stats.reload}>
        {s && (
          <div className="grid stats">
            <StatCard label="Customers" value={s.customers} />
            <StatCard label="Devices" value={s.devices} note={`${s.unassigned_devices} unassigned`} />
            <StatCard label="Online now" value={s.online_devices} note={`${s.active_devices} active`} />
            <StatCard label="Readings (24 h)" value={s.readings_last_24h} />
            <StatCard label="Unread alerts" value={s.unread_alerts} note={`${s.open_alerts} still open`} />
          </div>
        )}
      </DataState>
      <div className="grid two">
        <div className="card">
          <div className="card-head"><h3>Devices</h3><Link to="/admin/devices">All devices →</Link></div>
          <DataState {...devices} isEmpty={!devices.data?.devices.length} empty={<EmptyState title="No devices registered" text={<Link to="/admin/manage">Register the first device</Link>} />}>
            <div className="list">
              {devices.data?.devices.slice(0, 8).map((d) => (
                <Link key={d.id} to={`/admin/devices/${d.id}`} className="list-item link-row">
                  <div><strong>{d.device_id}</strong> · {d.device_name}<div className="muted small">{d.owner?.full_name || d.owner?.email || 'Unassigned'} · {formatAgo(d.last_seen)}</div></div>
                  <ConnectionBadge device={d} />
                </Link>
              ))}
            </div>
          </DataState>
        </div>
        <div className="card">
          <div className="card-head"><h3>Unread alerts</h3><Link to="/admin/alerts">All alerts →</Link></div>
          <DataState {...alerts} isEmpty={!alerts.data?.alerts.length} empty={<EmptyState title="No unread alerts" />}>
            <div className="list">
              {alerts.data?.alerts.slice(0, 8).map((a) => (
                <div key={a.id} className="list-item">
                  <div><strong>{a.device?.device_id}</strong> · {a.message}<div className="muted small">{formatTime(a.created_at)}</div></div>
                  <StatusBadge status={a.severity} />
                </div>
              ))}
            </div>
          </DataState>
        </div>
      </div>
    </>
  );
}
