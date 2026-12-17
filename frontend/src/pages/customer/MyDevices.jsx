import { useApi } from '../../lib/useApi.js';
import { PageHeader, EmptyState, DataState, ConnectionBadge, WaterBadge } from '../../components/ui.jsx';
import { formatAgo, formatTime } from '../../components/format.js';

export default function MyDevices() {
  const res = useApi('/api/devices', { interval: 10000 });
  const devices = res.data?.devices || [];

  return (
    <>
      <PageHeader title="My Devices" subtitle="Devices registered to your account." />
      <DataState {...res} onRetry={res.reload} isEmpty={!devices.length}
        empty={<EmptyState title="No devices assigned yet" text="Ask your AquaSense administrator to register your device." />}>
        <div className="table-wrap card">
          <table>
            <thead><tr><th>Device ID</th><th>Name</th><th>Location</th><th>Connection</th><th>Water status</th><th>Last seen</th><th>Registered</th></tr></thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id}>
                  <td>{d.device_id}</td><td>{d.device_name}</td><td>{d.location || '—'}</td>
                  <td><ConnectionBadge device={d} /></td>
                  <td><WaterBadge device={d} /></td>
                  <td>{formatAgo(d.last_seen)}</td>
                  <td>{formatTime(d.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataState>
    </>
  );
}
