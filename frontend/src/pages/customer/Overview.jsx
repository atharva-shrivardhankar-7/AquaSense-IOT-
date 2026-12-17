import { Link } from 'react-router-dom';
import { demoAlerts, makeDemoHistory, devicesFor } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, StatCard, StatusBadge, Loading, EmptyState } from '../../components/ui.jsx';
import { formatAgo } from '../../components/format.js';
import ReadingChart from '../../components/ReadingChart.jsx';

export default function Overview() {
  const { loading, data } = useDemoData(() => devicesFor('customer'));
  if (loading) return <Loading />;

  if (!data.length) {
    return (
      <>
        <PageHeader title="Overview" />
        <EmptyState title="No devices assigned yet" text="Ask your AquaSense administrator to register your device to your account." />
      </>
    );
  }

  const ids = data.map((d) => d.device_id);
  const unread = demoAlerts.filter((a) => ids.includes(a.device_id) && !a.is_read).length;
  const online = data.filter((d) => d.online).length;
  const history = makeDemoHistory(data[0].device_id);

  return (
    <>
      <PageHeader title="Overview" subtitle="Summary of your registered devices." />
      <div className="grid stats">
        <StatCard label="My devices" value={data.length} />
        <StatCard label="Online" value={`${online} / ${data.length}`} />
        <StatCard label="Unread alerts" value={unread} />
      </div>

      <h2>My devices</h2>
      <div className="grid two">
        {data.map((d) => (
          <div key={d.id} className="card">
            <div className="card-head">
              <div><strong>{d.device_name}</strong><div className="muted small">{d.device_id} · {d.location}</div></div>
              <StatusBadge status={d.online ? 'Online' : 'Offline'} />
            </div>
            <div className="mini-stats">
              <div><span className="muted small">Temp</span><b>{d.latest?.temperature != null ? `${d.latest.temperature} °C` : '—'}</b></div>
              <div><span className="muted small">TDS</span><b>{d.latest?.tds != null ? `${d.latest.tds} ppm` : '—'}</b></div>
              <div><span className="muted small">Status</span><StatusBadge status={d.latest?.water_status || 'Offline'} /></div>
            </div>
            <div className="muted small">Last seen {formatAgo(d.last_seen)}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-head">
          <h3>TDS — last 24 hours ({data[0].device_id}, demo)</h3>
          <Link to="/app/history">View history →</Link>
        </div>
        <ReadingChart data={history} dataKey="tds" unit="ppm" />
      </div>
    </>
  );
}
