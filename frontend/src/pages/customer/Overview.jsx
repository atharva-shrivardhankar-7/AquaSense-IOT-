import { Link } from 'react-router-dom';
import { useApi } from '../../lib/useApi.js';
import { PageHeader, StatCard, EmptyState, DataState, ConnectionBadge, WaterBadge } from '../../components/ui.jsx';
import { formatAgo, fmt } from '../../components/format.js';
import { LivePanel } from '../../components/LiveWaveform.jsx';

export default function Overview() {
  const res = useApi('/api/devices', { interval: 5000 });
  const alerts = useApi('/api/alerts?unread=true', { interval: 15000 });
  const devices = res.data?.devices || [];

  return (
    <>
      <PageHeader title="Overview" subtitle="Summary of your registered devices." />
      <DataState {...res} onRetry={res.reload} isEmpty={!devices.length}
        empty={<EmptyState title="No devices assigned yet" text="Ask your AquaSense administrator to register your device to your account." />}>
        <div className="grid stats">
          <StatCard label="My devices" value={devices.length} />
          <StatCard label="Online" value={`${devices.filter((d) => d.online).length} / ${devices.length}`} />
          <StatCard label="Unread alerts" value={alerts.data ? alerts.data.alerts.length : null} />
        </div>

        <LivePanel device={devices.find((d) => d.online) || devices[0]} />

        <h2>My devices</h2>
        <div className="grid two">
          {devices.map((d) => (
            <div key={d.id} className="card">
              <div className="card-head">
                <div><strong>{d.device_name}</strong><div className="muted small">{d.device_id}{d.location ? ` · ${d.location}` : ''}</div></div>
                <ConnectionBadge device={d} />
              </div>
              <div className={`mini-stats ${d.online ? '' : 'stale'}`}>
                <div><span className="muted small">Temp</span><b>{fmt(d.latest?.temperature, '°C')}</b></div>
                <div><span className="muted small">TDS</span><b>{fmt(d.latest?.tds, 'ppm')}</b></div>
                <div><span className="muted small">Status</span><WaterBadge device={d} /></div>
              </div>
              <div className="muted small">
                Last seen {formatAgo(d.last_seen)}{d.latest && !d.online ? ' · last reading, not live' : ''}
              </div>
            </div>
          ))}
        </div>
        <p><Link to="/app/live">Open live monitoring →</Link></p>
      </DataState>
    </>
  );
}
