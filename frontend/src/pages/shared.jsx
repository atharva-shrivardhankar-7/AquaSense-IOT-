// Pages that work for both dashboards. The API decides which devices the
// user may see (customer: own devices; admin: all).
import { useState } from 'react';
import { useApi } from '../lib/useApi.js';
import { api, download } from '../lib/api.js';
import { PageHeader, StatCard, StatusBadge, EmptyState, DataState, ErrorBox, ConnectionBadge } from '../components/ui.jsx';
import { formatTime, formatAgo, withLabels, fmt, makeRange } from '../components/format.js';
import ReadingChart from '../components/ReadingChart.jsx';
import RangePicker from '../components/RangePicker.jsx';
import LiveWaveform from '../components/LiveWaveform.jsx';

export function DeviceSelect({ devices, value, onChange }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Select device">
      {devices.map((d) => (
        <option key={d.id} value={d.id}>{d.device_id} — {d.device_name}</option>
      ))}
    </select>
  );
}

// ---------- latest reading cards ----------
export function LatestCards({ device }) {
  const r = device.latest;
  const stale = !device.online;
  return (
    <>
      <div className="row-info">
        <ConnectionBadge device={device} />
        <span className="muted">Last seen {formatAgo(device.last_seen)}</span>
        {r && <span className="muted small">· reading at {formatTime(r.created_at)}</span>}
      </div>
      {r && stale && (
        <div className="notice warn">This device is offline. The values below are the <strong>last received reading</strong>, not live data.</div>
      )}
      {!r ? (
        <EmptyState title="No readings received yet" text="Readings appear here after the device sends its first measurement." />
      ) : (
        <div className={`grid stats ${stale ? 'stale' : ''}`}>
          <StatCard label="Temperature" value={r.temperature === null ? null : Number(r.temperature)} unit="°C" note={r.temperature === null ? 'Invalid reading' : null} />
          <StatCard label="TDS" value={r.tds === null ? null : Number(r.tds)} unit="ppm" note={r.tds === null ? `Invalid${r.sensor_error ? `: ${r.sensor_error}` : ''}` : null} />
          <StatCard label="EC" value={r.ec === null ? null : Number(r.ec)} unit="µS/cm" note={r.ec === null ? 'Not available' : null} />
          <div className="card stat-card">
            <div className="stat-label">Water status</div>
            <div className="stat-value small"><StatusBadge status={r.water_status} /></div>
          </div>
        </div>
      )}
    </>
  );
}

// ---------- Live Monitoring (refreshes every 2 s) ----------
export function LiveMonitoring() {
  const devicesRes = useApi('/api/devices', { interval: 2000 });
  const [selected, setSelected] = useState(null);
  const devices = devicesRes.data?.devices.filter((d) => d.is_active) || [];
  const device = devices.find((d) => d.id === selected) || devices[0];
  const recent = useApi(device ? `/api/devices/${device.id}/readings?limit=60` : null, { interval: 2000 });
  const rows = withLabels(recent.data?.readings || []);

  return (
    <>
      <PageHeader
        title="Live Monitoring"
        subtitle="Updates every 2 seconds."
        actions={devices.length > 1 && <DeviceSelect devices={devices} value={device.id} onChange={setSelected} />}
      />
      <DataState {...devicesRes} onRetry={devicesRes.reload} isEmpty={!devices.length}
        empty={<EmptyState title="No active devices" text="Live readings appear here once a device is registered and sending data." />}>
        {device && (
          <>
            <h2 className="device-title">{device.device_id} — {device.device_name}</h2>
            <LatestCards device={device} />
            {rows.length > 0 && (
              <div className="live-panel">
                <div className="grid two live-panel-grid">
                  <LiveWaveform readings={rows} metric="temperature" label="Temperature" unit="°C" tone="cyan" online={device.online} lastSeen={device.last_seen} />
                  <LiveWaveform readings={rows} metric="tds" label="TDS" unit="ppm" tone="teal" online={device.online} lastSeen={device.last_seen} />
                </div>
              </div>
            )}
            <div className="grid two">
              <div className="card"><h3>Temperature (last 60 readings)</h3>{rows.length ? <ReadingChart data={rows} dataKey="temperature" unit="°C" color="#2563eb" height={200} /> : <EmptyState title="No readings yet" />}</div>
              <div className="card"><h3>TDS (last 60 readings)</h3>{rows.length ? <ReadingChart data={rows} dataKey="tds" unit="ppm" height={200} /> : <EmptyState title="No readings yet" />}</div>
            </div>
          </>
        )}
      </DataState>
    </>
  );
}

// ---------- Alerts ----------
export function Alerts() {
  const [filter, setFilter] = useState('all');
  const res = useApi(`/api/alerts${filter === 'unread' ? '?unread=true' : ''}`, { interval: 10000 });
  const [err, setErr] = useState(null);

  async function markRead(id) {
    try {
      await api(`/api/alerts/${id}/read`, { method: 'PATCH' });
      res.reload();
    } catch (e) {
      setErr(e);
    }
  }

  const alerts = res.data?.alerts || [];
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
      <ErrorBox error={err} />
      <DataState {...res} onRetry={res.reload} isEmpty={!alerts.length} empty={<EmptyState title="No alerts" text="You're all caught up." />}>
        <div className="card list">
          {alerts.map((a) => (
            <div key={a.id} className={`list-item ${a.is_read ? '' : 'unread'}`}>
              <div>
                <div><strong>{a.device?.device_id}</strong> · {a.message}</div>
                <div className="muted small">
                  {formatTime(a.created_at)} · {a.alert_type.replace('_', ' ')} · {a.resolved_at ? `resolved ${formatAgo(a.resolved_at)}` : 'still open'}
                </div>
              </div>
              <div className="btn-row">
                <StatusBadge status={a.severity} />
                {!a.is_read && <button className="btn btn-light small" onClick={() => markRead(a.id)}>Mark read</button>}
              </div>
            </div>
          ))}
        </div>
      </DataState>
    </>
  );
}

// ---------- Reports (CSV / PDF) ----------
export function Reports() {
  const res = useApi('/api/devices');
  const [selected, setSelected] = useState(null);
  const [range, setRange] = useState(() => makeRange('day'));
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState(null);
  const devices = res.data?.devices || [];
  const device = devices.find((d) => d.id === selected) || devices[0];

  async function get(format) {
    setErr(null);
    setBusy(format);
    try {
      const q = new URLSearchParams({ device: device.id, from: range.from, to: range.to, format });
      await download(`/api/reports/readings?${q}`);
    } catch (e) {
      setErr(e);
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="Download readings as CSV (spreadsheet) or PDF (summary + table)." />
      <DataState {...res} onRetry={res.reload} isEmpty={!devices.length} empty={<EmptyState title="No devices to report on" />}>
        {device && (
          <div className="card form-card wide">
            <label>Device<DeviceSelect devices={devices} value={device.id} onChange={setSelected} /></label>
            <div><div className="label-text">Period</div><RangePicker onChange={setRange} /></div>
            <p className="muted small">From {formatTime(range.from)} to {formatTime(range.to)}</p>
            <ErrorBox error={err} />
            <div className="btn-row">
              <button className="btn" disabled={!!busy} onClick={() => get('csv')}>{busy === 'csv' ? 'Preparing…' : 'Download CSV'}</button>
              <button className="btn btn-light" disabled={!!busy} onClick={() => get('pdf')}>{busy === 'pdf' ? 'Preparing…' : 'Download PDF'}</button>
            </div>
            <p className="muted small">Invalid sensor values are left empty in reports, never shown as 0.</p>
          </div>
        )}
      </DataState>
    </>
  );
}

// ---------- History charts for one device ----------
export function HistoryCharts({ deviceId, range }) {
  const q = new URLSearchParams(range);
  const res = useApi(`/api/devices/${deviceId}/history?${q}`);
  const points = withLabels(res.data?.points || [], 'bucket', true);
  return (
    <DataState {...res} onRetry={res.reload} isEmpty={!points.length} empty={<EmptyState title="No readings in this period" />}>
      <p className="muted small">Each point is the average of {Math.round((res.data?.bucket_seconds || 0) / 60) || '<1'} min of readings. Invalid readings are excluded.</p>
      <div className="grid three">
        <div className="card"><h3>Temperature (°C)</h3><ReadingChart data={points} dataKey="temperature" unit="°C" color="#2563eb" height={200} /></div>
        <div className="card"><h3>TDS (ppm)</h3><ReadingChart data={points} dataKey="tds" unit="ppm" height={200} /></div>
        <div className="card"><h3>EC (µS/cm)</h3><ReadingChart data={points} dataKey="ec" unit="µS" color="#0891b2" height={200} /></div>
      </div>
    </DataState>
  );
}

// ---------- Readings table ----------
export function ReadingsTable({ rows, showDevice }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {showDevice && <th>Device</th>}
            <th>Time</th><th>Temp (°C)</th><th>TDS (ppm)</th><th>EC (µS/cm)</th><th>Status</th><th>Error</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {showDevice && <td>{r.device?.device_id}</td>}
              <td>{formatTime(r.created_at, true)}</td>
              <td>{fmt(r.temperature)}</td><td>{fmt(r.tds)}</td><td>{fmt(r.ec)}</td>
              <td><StatusBadge status={r.water_status} /></td>
              <td>{r.sensor_error || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
