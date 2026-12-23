import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../../lib/useApi.js';
import { PageHeader, EmptyState, DataState, StatusBadge } from '../../components/ui.jsx';
import { formatTime, formatAgo, formatDuration, signalLabel, makeRange } from '../../components/format.js';
import RangePicker from '../../components/RangePicker.jsx';
import { LatestCards, HistoryCharts } from '../shared.jsx';

export default function DeviceDetails() {
  const { id } = useParams();
  const res = useApi(`/api/devices/${id}`, { interval: 2000 });
  const users = useApi('/api/admin/devices');
  const alerts = useApi('/api/alerts', { interval: 10000 });
  const [range, setRange] = useState(() => makeRange('day'));
  const device = res.data?.device;
  const owner = users.data?.devices.find((d) => d.id === id)?.owner;
  const deviceAlerts = (alerts.data?.alerts || []).filter((a) => a.device?.id === id).slice(0, 10);

  if (res.error?.status === 404 || res.error?.status === 400) {
    return (<><PageHeader title="Device not found" /><EmptyState title="No device with this ID" text={<Link to="/admin/devices">Back to all devices</Link>} /></>);
  }

  return (
    <DataState {...res} onRetry={res.reload}>
      {device && (
        <>
          <PageHeader title={`${device.device_id} — ${device.device_name}`} subtitle={<Link to="/admin/devices">← All devices</Link>} actions={<Link className="btn btn-light" to="/admin/manage">Edit in Device Management</Link>} />
          <div className="card">
            <table className="plain">
              <tbody>
                <tr><td>Owner</td><td>{owner ? `${owner.full_name || ''} ${owner.email}` : 'Unassigned'}</td></tr>
                <tr><td>Location</td><td>{device.location || '—'}</td></tr>
                <tr><td>Active</td><td><StatusBadge status={device.is_active ? 'Active' : 'Inactive'} /></td></tr>
                <tr><td>Last seen</td><td>{formatTime(device.last_seen, true)} ({formatAgo(device.last_seen)})</td></tr>
                <tr><td>Wi-Fi signal</td><td>{device.health?.wifi_rssi_dbm != null ? `${device.health.wifi_rssi_dbm} dBm (${signalLabel(device.health.wifi_rssi_dbm)})` : 'Not reported'}</td></tr>
                <tr><td>Firmware</td><td>{device.health?.firmware_version || 'Not reported'}</td></tr>
                <tr><td>Running since restart</td><td>{device.health?.uptime_seconds != null ? formatDuration(device.health.uptime_seconds) : 'Not reported'}{device.health && !device.online ? ' (at last contact)' : ''}</td></tr>
                <tr><td>Registered</td><td>{formatTime(device.created_at)}</td></tr>
              </tbody>
            </table>
          </div>
          <h2>Latest reading</h2>
          <LatestCards device={device} />
          <h2>History</h2>
          <div className="card"><RangePicker onChange={setRange} /></div>
          <HistoryCharts deviceId={device.id} range={range} />
          <div className="card">
            <h3>Recent alerts for this device</h3>
            {!deviceAlerts.length ? <EmptyState title="No alerts" /> : deviceAlerts.map((a) => (
              <div key={a.id} className="list-item">
                <div>{a.message}<div className="muted small">{formatTime(a.created_at)} · {a.resolved_at ? 'resolved' : 'open'}</div></div>
                <StatusBadge status={a.severity} />
              </div>
            ))}
          </div>
        </>
      )}
    </DataState>
  );
}
