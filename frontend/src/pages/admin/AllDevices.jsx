import { Link } from 'react-router-dom';
import { useApi } from '../../lib/useApi.js';
import { PageHeader, EmptyState, DataState, ConnectionBadge, WaterBadge } from '../../components/ui.jsx';
import { formatAgo, fmt } from '../../components/format.js';

export default function AllDevices() {
  const res = useApi('/api/admin/devices', { interval: 5000 });
  const devices = res.data?.devices || [];

  return (
    <>
      <PageHeader title="All Devices" subtitle="Every registered device across all customers." actions={<Link className="btn" to="/admin/manage">Register device</Link>} />
      <DataState {...res} onRetry={res.reload} isEmpty={!devices.length} empty={<EmptyState title="No devices registered" text="Use Device Management to register the first device." />}>
        <div className="table-wrap card">
          <table>
            <thead><tr><th>Device ID</th><th>Name</th><th>Owner</th><th>Connection</th><th>Temp</th><th>TDS</th><th>Water status</th><th>Last seen</th><th></th></tr></thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id}>
                  <td>{d.device_id}</td><td>{d.device_name}</td>
                  <td>{d.owner?.full_name || d.owner?.email || <span className="muted">Unassigned</span>}</td>
                  <td><ConnectionBadge device={d} /></td>
                  <td>{fmt(d.latest?.temperature, '°C')}</td><td>{fmt(d.latest?.tds, 'ppm')}</td>
                  <td><WaterBadge device={d} /></td>
                  <td>{formatAgo(d.last_seen)}</td>
                  <td><Link to={`/admin/devices/${d.id}`}>Details</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataState>
    </>
  );
}
