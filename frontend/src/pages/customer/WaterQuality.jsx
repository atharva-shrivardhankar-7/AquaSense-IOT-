import { useApi } from '../../lib/useApi.js';
import { PageHeader, EmptyState, DataState, WaterBadge } from '../../components/ui.jsx';
import { formatTime, fmt } from '../../components/format.js';

function check(value, ok) {
  if (value === null || value === undefined) return <span className="muted">No valid reading</span>;
  return ok ? <span className="ok-text">Within configured range</span> : <span className="warn-text">Outside configured range</span>;
}

export default function WaterQuality() {
  const res = useApi('/api/devices', { interval: 5000 });
  const settingsRes = useApi('/api/settings');
  const devices = res.data?.devices || [];
  const T = settingsRes.data?.settings;

  return (
    <>
      <PageHeader title="Water Quality" subtitle="Latest reading compared with the configured thresholds." />
      {T && (
        <div className="notice warn">
          Current thresholds: TDS ≤ {Number(T.tds_max)} ppm, temperature {Number(T.temp_min)}–{Number(T.temp_max)} °C.
          These are <strong>configurable examples</strong>, not scientifically validated limits. Ask your administrator to calibrate them for your aquarium.
        </div>
      )}
      <DataState {...res} onRetry={res.reload} isEmpty={!devices.length} empty={<EmptyState title="No devices assigned yet" />}>
        <div className="grid two">
          {devices.map((d) => {
            const r = d.latest;
            return (
              <div key={d.id} className="card">
                <div className="card-head">
                  <div><strong>{d.device_name}</strong><div className="muted small">{d.device_id}</div></div>
                  <WaterBadge device={d} />
                </div>
                {!r ? <EmptyState title="No readings yet" /> : (
                  <>
                    <table className="plain">
                      <tbody>
                        <tr><td>Temperature</td><td>{fmt(r.temperature, '°C')}</td><td>{T && check(r.temperature, r.temperature >= T.temp_min && r.temperature <= T.temp_max)}</td></tr>
                        <tr><td>TDS</td><td>{fmt(r.tds, 'ppm')}</td><td>{T && check(r.tds, Number(r.tds) <= Number(T.tds_max))}</td></tr>
                        <tr><td>EC</td><td>{fmt(r.ec, 'µS/cm')}</td><td className="muted">Info only</td></tr>
                      </tbody>
                    </table>
                    <div className="muted small">Reading at {formatTime(r.created_at, true)}{d.online ? '' : ' · device offline, not live'}</div>
                    {r.sensor_error && <div className="notice bad">Sensor error: {r.sensor_error}. The affected values are not valid measurements.</div>}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </DataState>
    </>
  );
}
