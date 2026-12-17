import { EXAMPLE_THRESHOLDS as T, devicesFor } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, StatusBadge, Loading, EmptyState } from '../../components/ui.jsx';

function check(value, ok) {
  if (value == null) return <span className="muted">No valid reading</span>;
  return ok ? <span className="ok-text">Within example range</span> : <span className="warn-text">Outside example range</span>;
}

export default function WaterQuality() {
  const { loading, data } = useDemoData(() => devicesFor('customer'));
  if (loading) return <Loading />;

  return (
    <>
      <PageHeader title="Water Quality" subtitle="Latest reading compared with configurable thresholds." />
      <div className="notice warn">
        Thresholds shown here are <strong>examples only</strong> (TDS ≤ {T.tdsMax} ppm, temperature {T.tempMin}–{T.tempMax} °C).
        They are not scientifically validated and must be calibrated for your aquarium and water type.
      </div>
      {!data.length ? (
        <EmptyState title="No devices assigned yet" />
      ) : (
        <div className="grid two">
          {data.map((d) => {
            const r = d.latest;
            return (
              <div key={d.id} className="card">
                <div className="card-head">
                  <div><strong>{d.device_name}</strong><div className="muted small">{d.device_id}</div></div>
                  <StatusBadge status={r?.water_status || 'Offline'} />
                </div>
                <table className="plain">
                  <tbody>
                    <tr><td>Temperature</td><td>{r?.temperature != null ? `${r.temperature} °C` : '—'}</td><td>{check(r?.temperature, r && r.temperature >= T.tempMin && r.temperature <= T.tempMax)}</td></tr>
                    <tr><td>TDS</td><td>{r?.tds != null ? `${r.tds} ppm` : '—'}</td><td>{check(r?.tds, r && r.tds <= T.tdsMax)}</td></tr>
                    <tr><td>EC</td><td>{r?.ec != null ? `${r.ec} µS/cm` : '—'}</td><td className="muted">Info only</td></tr>
                  </tbody>
                </table>
                {r?.sensor_error && <div className="notice bad small">Sensor error: {r.sensor_error}. TDS/EC values are not valid.</div>}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
