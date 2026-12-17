import { Link } from 'react-router-dom';
import { demoDevices } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, StatusBadge, Loading, EmptyState } from '../../components/ui.jsx';
import { formatAgo } from '../../components/format.js';

export default function AllDevices() {
  const { loading, data } = useDemoData(() => demoDevices);
  if (loading) return <Loading text="Loading devices…" />;

  return (
    <>
      <PageHeader title="All Devices" subtitle="Every registered device across all customers." actions={<Link className="btn" to="/admin/manage">Register device</Link>} />
      {!data.length ? <EmptyState title="No devices registered" text="Use Device Management to register the first device." /> : (
        <div className="table-wrap card">
          <table>
            <thead><tr><th>Device ID</th><th>Name</th><th>Owner</th><th>Active</th><th>Connection</th><th>Water status</th><th>Last seen</th><th></th></tr></thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.id}>
                  <td>{d.device_id}</td><td>{d.device_name}</td><td>{d.owner || <span className="muted">Unassigned</span>}</td>
                  <td><StatusBadge status={d.is_active ? 'Active' : 'Inactive'} /></td>
                  <td><StatusBadge status={d.online ? 'Online' : 'Offline'} /></td>
                  <td>{d.latest ? <StatusBadge status={d.latest.water_status} /> : '—'}</td>
                  <td>{formatAgo(d.last_seen)}</td>
                  <td><Link to={`/admin/devices/${d.id}`}>Details</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
