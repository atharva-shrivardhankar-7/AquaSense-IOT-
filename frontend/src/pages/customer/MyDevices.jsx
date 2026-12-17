import { devicesFor } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, StatusBadge, Loading, EmptyState } from '../../components/ui.jsx';
import { formatAgo } from '../../components/format.js';

export default function MyDevices() {
  const { loading, data } = useDemoData(() => devicesFor('customer'));
  if (loading) return <Loading text="Loading devices…" />;

  return (
    <>
      <PageHeader title="My Devices" subtitle="Devices registered to your account." />
      {!data.length ? (
        <EmptyState title="No devices assigned yet" text="Ask your AquaSense administrator to register your device." />
      ) : (
        <div className="table-wrap card">
          <table>
            <thead><tr><th>Device ID</th><th>Name</th><th>Location</th><th>Connection</th><th>Water status</th><th>Last seen</th></tr></thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.id}>
                  <td>{d.device_id}</td><td>{d.device_name}</td><td>{d.location}</td>
                  <td><StatusBadge status={d.online ? 'Online' : 'Offline'} /></td>
                  <td><StatusBadge status={d.latest?.water_status || 'Offline'} /></td>
                  <td>{formatAgo(d.last_seen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
