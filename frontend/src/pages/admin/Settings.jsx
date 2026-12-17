import { EXAMPLE_THRESHOLDS as T } from '../../data/demoData.js';
import { PageHeader } from '../../components/ui.jsx';

export default function Settings() {
  return (
    <>
      <PageHeader title="Settings" subtitle="Alert thresholds and timeouts. Saving arrives in Phase 5." />
      <div className="notice warn">
        Default values are <strong>examples only</strong>. Calibrate them for the intended aquarium and water type before relying on alerts.
      </div>
      <div className="card form-card">
        <label>Maximum TDS (ppm, example)<input className="input" type="number" defaultValue={T.tdsMax} /></label>
        <label>Minimum temperature (°C, example)<input className="input" type="number" defaultValue={T.tempMin} /></label>
        <label>Maximum temperature (°C, example)<input className="input" type="number" defaultValue={T.tempMax} /></label>
        <label>Mark device offline after (seconds)<input className="input" type="number" defaultValue={T.offlineAfterSeconds} /></label>
        <button className="btn" disabled title="Available in Phase 5">Save settings</button>
      </div>
    </>
  );
}
