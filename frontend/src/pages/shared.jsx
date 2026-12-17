// Pages that look the same for customers and admins.
// `scope="customer"` shows only the logged-in demo customer's devices.
import { useState } from 'react';
import { demoAlerts, demoReports, makeDemoHistory, devicesFor } from '../data/demoData.js';
import { useDemoData } from '../components/useDemoData.js';
import { PageHeader, StatCard, StatusBadge, Loading, EmptyState } from '../components/ui.jsx';
import { formatTime, formatAgo } from '../components/format.js';
import ReadingChart from '../components/ReadingChart.jsx';


// ---------- Live Monitoring ----------
export function LiveMonitoring({ scope }) {
  const { loading, data } = useDemoData(() => devicesFor(scope).filter((d) => d.is_active));
  const [selected, setSelected] = useState(null);

  if (loading) return <Loading text="Loading devices…" />;
  if (!data.length) return (<><PageHeader title="Live Monitoring" /><EmptyState title="No active devices" text="Live readings appear here once a device is registered and sending data." /></>);

  const device = data.find((d) => d.id === selected) || data[0];
  const r = device.latest;
  const recent = makeDemoHistory(device.device_id, 30, 0.1);

  return (
    <>
      <PageHeader
        title="Live Monitoring"
        subtitle="Will refresh about every 2 seconds once connected to the API (Phase 4)."
        actions={<DeviceSelect devices={data} value={device.id} onChange={setSelected} />}
      />
      <div className="row-info">
        <StatusBadge status={device.online ? 'Online' : 'Offline'} />
        <span className="muted">Last seen {formatAgo(device.last_seen)}</span>
      </div>
      {!device.online && (
        <div className="notice warn">This device is offline. Values below are the last received reading, not live data.</div>
      )}
      <div className="grid stats">
        <StatCard label="Temperature" value={r?.temperature} unit="°C" />
        <StatCard label="TDS" value={r?.tds} unit="ppm" note={r?.sensor_error ? `Invalid: ${r.sensor_error}` : null} />
        <StatCard label="EC" value={r?.ec} unit="µS/cm" note={r?.sensor_error ? 'Not available' : null} />
        <div className="card stat-card">
          <div className="stat-label">Water status</div>
          <div className="stat-value small"><StatusBadge status={r?.water_status || 'Offline'} /></div>
        </div>
      </div>
      <div className="grid two">
        <div className="card"><h3>Temperature (recent, demo)</h3><ReadingChart data={recent} dataKey="temperature" unit="°C" color="#2563eb" height={200} /></div>
        <div className="card"><h3>TDS (recent, demo)</h3>
          {r?.sensor_error ? <EmptyState title="TDS reading invalid" text="The sensor reported an error, so no TDS values are shown." /> : <ReadingChart data={recent} dataKey="tds" unit="ppm" height={200} />}
        </div>
      </div>
    </>
  );
}

export function DeviceSelect({ devices, value, onChange }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Select device">
      {devices.map((d) => (
        <option key={d.id} value={d.id}>{d.device_id} — {d.device_name}</option>
      ))}
    </select>
  );
}

// ---------- Alerts ----------
export function Alerts({ scope }) {
  const allowedIds = devicesFor(scope).map((d) => d.device_id);
  const { loading, data } = useDemoData(() => demoAlerts.filter((a) => allowedIds.includes(a.device_id)));
  const [filter, setFilter] = useState('all');

  if (loading) return <Loading text="Loading alerts…" />;
  const shown = filter === 'unread' ? data.filter((a) => !a.is_read) : data;

  return (
    <>
      <PageHeader
        title="Alerts"
        subtitle="Offline, sensor error and water status change alerts."
        actions={
          <div className="tabs">
            <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All</button>
            <button className={filter === 'unread' ? 'active' : ''} onClick={() => setFilter('unread')}>Unread</button>
          </div>
        }
      />
      {!shown.length ? (
        <EmptyState title="No alerts" text="You're all caught up." />
      ) : (
        <div className="card list">
          {shown.map((a) => (
            <div key={a.id} className={`list-item ${a.is_read ? '' : 'unread'}`}>
              <div>
                <div><strong>{a.device_id}</strong> · {a.message}</div>
                <div className="muted small">{formatTime(a.created_at)} · {a.alert_type}</div>
              </div>
              <StatusBadge status={a.severity} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- Reports ----------
export function Reports({ scope }) {
  const { loading, data } = useDemoData(() => devicesFor(scope));
  if (loading) return <Loading text="Loading reports…" />;

  return (
    <>
      <PageHeader title="Reports" subtitle="CSV and PDF exports will be enabled in Phase 5." />
      {!data.length ? (
        <EmptyState title="No devices to report on" />
      ) : (
        <div className="grid three">
          {demoReports.map((r) => (
            <div key={r.id} className="card">
              <h3>{r.name}</h3>
              <p className="muted">{r.period} · {r.format}</p>
              <div className="btn-row">
                <button className="btn" disabled title="Available in Phase 5">Download CSV</button>
                <button className="btn btn-light" disabled title="Available in Phase 5">Download PDF</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- Readings table (used by History and Sensor Data) ----------
export function ReadingsTable({ rows, showDevice }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {showDevice && <th>Device</th>}
            <th>Time</th><th>Temp (°C)</th><th>TDS (ppm)</th><th>EC (µS/cm)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {showDevice && <td>{r.device_id}</td>}
              <td>{r.label}</td><td>{r.temperature}</td><td>{r.tds ?? '—'}</td><td>{r.ec ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
