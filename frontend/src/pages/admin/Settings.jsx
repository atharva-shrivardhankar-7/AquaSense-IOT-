import { useState } from 'react';
import { useApi } from '../../lib/useApi.js';
import { api } from '../../lib/api.js';
import { PageHeader, DataState } from '../../components/ui.jsx';
import { useAction, ActionButton, FormError } from '../../components/feedback.jsx';
import { formatTime } from '../../components/format.js';

function SettingsForm({ initial, onSaved }) {
  const [form, setForm] = useState({
    tds_max: String(Number(initial.tds_max)),
    temp_min: String(Number(initial.temp_min)),
    temp_max: String(Number(initial.temp_max)),
    offline_after_seconds: String(initial.offline_after_seconds),
  });
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const action = useAction(async () => {
    setMsg('');
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)]));
    await api('/api/admin/settings', { method: 'PUT', body });
    setMsg('Settings saved. New readings use these thresholds.');
    onSaved();
    return 'Settings saved.';
  });

  return (
    <form className="card form-card" onSubmit={action.submit}>
      <label>Maximum TDS (ppm)<input className="input" type="number" step="any" value={form.tds_max} onChange={set('tds_max')} /></label>
      <label>Minimum temperature (°C)<input className="input" type="number" step="any" value={form.temp_min} onChange={set('temp_min')} /></label>
      <label>Maximum temperature (°C)<input className="input" type="number" step="any" value={form.temp_max} onChange={set('temp_max')} /></label>
      <label>Mark device offline after (seconds)<input className="input" type="number" value={form.offline_after_seconds} onChange={set('offline_after_seconds')} /></label>
      {msg && <div className="notice info small" role="status">{msg}</div>}
      <FormError action={action} />
      <ActionButton action={action}>Save settings</ActionButton>
      <p className="muted small">Last changed {formatTime(initial.updated_at)}.</p>
    </form>
  );
}

export default function Settings() {
  const res = useApi('/api/settings');
  return (
    <>
      <PageHeader title="Settings" subtitle="Alert thresholds and offline timeout." />
      <div className="notice warn">
        The default values (TDS ≤ 500 ppm, 22–30 °C, 60 s) are <strong>examples only</strong>. They are not validated for any fish, shrimp or plant.
        Calibrate the sensor and set limits for your aquarium and water type before relying on alerts.
      </div>
      <DataState {...res} onRetry={res.reload}>
        {res.data && <SettingsForm key={res.data.settings.updated_at} initial={res.data.settings} onSaved={res.reload} />}
      </DataState>
    </>
  );
}
