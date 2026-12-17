import { Link, useParams } from 'react-router-dom';
import { demoDevices, demoAlerts, makeDemoHistory } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, StatCard, StatusBadge, Loading, EmptyState } from '../../components/ui.jsx';
import { formatTime, formatAgo } from '../../components/format.js';
import ReadingChart from '../../components/ReadingChart.jsx';

export default function DeviceDetails() {
  const { id } = useParams();
  const { loading, data } = useDemoData(() => demoDevices.find((d) => d.id === id) || null);
  if (loading) return <Loading />;
  if (!data) return (<><PageHeader title="Device not found" /><EmptyState title="No device with this ID" text={<Link to="/admin/devices">Back to all devices</Link>} /></>);

  const r = data.latest;
  const history = data.latest ? makeDemoHistory(data.device_id) : [];
  const alerts = demoAlerts.filter((a) => a.device_id === data.device_id);

  return (
    <>
      <PageHeader title={`${data.device_id} — ${data.device_name}`} subtitle={<Link to="/admin/devices">← All devices</Link>} />
      <div className="grid two">
        <div className="card">
          <h3>Device info</h3>
          <table className="plain">
            <tbody>
              <tr><td>Owner</td><td>{data.owner || 'Unassigned'}</td></tr>
              <tr><td>Location</td><td>{data.location}</td></tr>
              <tr><td>Active</td><td><StatusBadge status={data.is_active ? 'Active' : 'Inactive'} /></td></tr>
              <tr><td>Connection</td><td><StatusBadge status={data.online ? 'Online' : 'Offline'} /></td></tr>
              <tr><td>Last seen</td><td>{formatTime(data.last_seen)} ({formatAgo(data.last_seen)})</td></tr>
            </tbody>
          </table>
        </div>
        <div className="grid stats tight">
          <StatCard label="Temperature" value={r?.temperature} unit="°C" />
          <StatCard label="TDS" value={r?.tds} unit="ppm" note={r?.sensor_error || null} />
          <StatCard label="EC" value={r?.ec} unit="µS/cm" />
          <div className="card stat-card"><div className="stat-label">Water status</div><div className="stat-value small"><StatusBadge status={r?.water_status || 'Offline'} /></div></div>
        </div>
      </div>
      <div className="card">
        <h3>Temperature — last 24 hours (demo)</h3>
        {history.length ? <ReadingChart data={history} dataKey="temperature" unit="°C" color="#2563eb" /> : <EmptyState title="No readings received yet" />}
      </div>
      <div className="card">
        <h3>Alerts for this device</h3>
        {!alerts.length ? <EmptyState title="No alerts" /> : alerts.map((a) => (
          <div key={a.id} className="list-item"><div>{a.message}<div className="muted small">{formatTime(a.created_at)}</div></div><StatusBadge status={a.severity} /></div>
        ))}
      </div>
    </>
  );
}
