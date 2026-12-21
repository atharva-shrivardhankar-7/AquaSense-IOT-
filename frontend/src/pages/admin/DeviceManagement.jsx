import { useState } from 'react';
import { useApi } from '../../lib/useApi.js';
import { api } from '../../lib/api.js';
import { PageHeader, EmptyState, DataState, StatusBadge, ErrorBox } from '../../components/ui.jsx';
import { useAction, ActionButton, FormError } from '../../components/feedback.jsx';

// Shows a newly issued device token ONCE.
function TokenBox({ info, onClose }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="notice token-box" role="alert">
      <strong>Device token for {info.device_id}</strong> — copy it now into <code>firmware/include/secrets.h</code>. It will not be shown again.
      <code className="token">{info.token}</code>
      <div className="btn-row">
        <button className="btn small" onClick={() => navigator.clipboard?.writeText(info.token).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy token'}</button>
        <button className="btn btn-light small" onClick={onClose}>I have saved it</button>
      </div>
    </div>
  );
}

function EditRow({ device, customers, onSaved, onToken }) {
  const [form, setForm] = useState({ device_name: device.device_name, location: device.location || '', user_id: device.user_id || '', is_active: device.is_active });
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: k === 'is_active' ? e.target.checked : e.target.value });

  const saveAction = useAction(async () => {
    setErr(null);
    await api(`/api/admin/devices/${device.id}`, { method: 'PATCH', body: { ...form, user_id: form.user_id || null } });
    onSaved();
    return `${device.device_id} saved.`;
  });

  async function rotate() {
    if (!window.confirm(`Issue a new token for ${device.device_id}? The old token stops working immediately and the device must be re-flashed.`)) return;
    try {
      const r = await api(`/api/admin/devices/${device.id}/token`, { method: 'POST' });
      onToken({ device_id: device.device_id, token: r.device_token });
    } catch (e) {
      setErr(e);
    }
  }

  return (
    <div className="card edit-row">
      <div className="card-head">
        <strong>{device.device_id}</strong>
        <StatusBadge status={device.is_active ? 'Active' : 'Inactive'} />
      </div>
      <div className="edit-grid">
        <label>Name<input className="input" value={form.device_name} onChange={set('device_name')} /></label>
        <label>Location<input className="input" value={form.location} onChange={set('location')} /></label>
        <label>Customer
          <select className="input" value={form.user_id} onChange={set('user_id')}>
            <option value="">Unassigned</option>
            {customers.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={form.is_active} onChange={set('is_active')} /> Active (accepts readings)</label>
      </div>
      <ErrorBox error={err} />
      <FormError action={saveAction} />
      <div className="btn-row">
        <ActionButton action={saveAction} className="btn small" type="button" onClick={() => saveAction.run()}>Save</ActionButton>
        <button className="btn btn-light small" onClick={rotate}>New token</button>
      </div>
    </div>
  );
}

export default function DeviceManagement() {
  const devices = useApi('/api/admin/devices');
  const users = useApi('/api/admin/users');
  const [form, setForm] = useState({ device_id: '', device_name: '', location: '', user_id: '' });
  const [err, setErr] = useState(null);
  const [token, setToken] = useState(null);
  const customers = (users.data?.users || []).filter((u) => u.role === 'customer');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const registerAction = useAction(async () => {
    setErr(null);
    const r = await api('/api/admin/devices', { method: 'POST', body: { ...form, user_id: form.user_id || null } });
    setToken({ device_id: r.device.device_id, token: r.device_token });
    setForm({ device_id: '', device_name: '', location: '', user_id: '' });
    devices.reload();
    return `Device ${r.device.device_id} registered. Copy its token now.`;
  });

  return (
    <>
      <PageHeader title="Device Management" subtitle="Register devices, assign them to customers, activate/deactivate, issue new tokens." />
      {token && <TokenBox info={token} onClose={() => setToken(null)} />}
      <div className="grid one-two">
        <form className="card form-card" onSubmit={registerAction.submit}>
          <h3>Register a device</h3>
          <label>Device ID<input className="input" placeholder="AQ-001" value={form.device_id} onChange={set('device_id')} required pattern="[A-Za-z0-9_\-]{3,40}" title="3–40 letters, numbers, - or _" /></label>
          <label>Device name<input className="input" placeholder="Living room tank" value={form.device_name} onChange={set('device_name')} required /></label>
          <label>Location<input className="input" value={form.location} onChange={set('location')} /></label>
          <label>Assign to customer
            <select className="input" value={form.user_id} onChange={set('user_id')}>
              <option value="">Leave unassigned</option>
              {customers.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
            </select>
          </label>
          <ErrorBox error={err} />
          <FormError action={registerAction} />
          <ActionButton action={registerAction} busyText="Registering…" doneText="Registered">Register device</ActionButton>
          <p className="muted small">The device token is shown once and stored only as a hash.</p>
        </form>
        <div>
          <DataState {...devices} onRetry={devices.reload} isEmpty={!devices.data?.devices.length} empty={<EmptyState title="No devices yet" />}>
            {devices.data?.devices.map((d) => (
              <EditRow key={d.id + d.user_id + d.is_active} device={d} customers={customers} onSaved={devices.reload} onToken={setToken} />
            ))}
          </DataState>
        </div>
      </div>
    </>
  );
}
