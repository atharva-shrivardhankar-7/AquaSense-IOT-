import { useState } from 'react';
import { demoDevices, demoUsers } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, StatusBadge, Loading, EmptyState } from '../../components/ui.jsx';

export default function DeviceManagement() {
  const { loading, data } = useDemoData(() => demoDevices);
  const [form, setForm] = useState({ device_id: '', device_name: '', location: '', user_id: '' });
  const [msg, setMsg] = useState('');
  if (loading) return <Loading />;

  const customers = demoUsers.filter((u) => u.role === 'customer');

  function submit(e) {
    e.preventDefault();
    if (!form.device_id || !form.device_name) {
      setMsg('Device ID and name are required.');
      return;
    }
    // Phase 3/4: POST to the API, which creates the device and returns a one-time token.
    setMsg('Demo only: nothing was saved. Registration will work once the API is connected (Phase 3/4).');
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Device Management" subtitle="Register devices and assign them to customers." />
      <div className="grid two">
        <form className="card form-card" onSubmit={submit}>
          <h3>Register a device</h3>
          <label>Device ID<input className="input" placeholder="AQ-005" value={form.device_id} onChange={set('device_id')} /></label>
          <label>Device name<input className="input" placeholder="Kitchen tank" value={form.device_name} onChange={set('device_name')} /></label>
          <label>Location<input className="input" value={form.location} onChange={set('location')} /></label>
          <label>Assign to customer
            <select className="input" value={form.user_id} onChange={set('user_id')}>
              <option value="">Leave unassigned</option>
              {customers.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
          </label>
          {msg && <div className="notice info small">{msg}</div>}
          <button className="btn" type="submit">Register device</button>
          <p className="muted small">The device token will be shown once and stored only as a hash.</p>
        </form>
        <div className="card">
          <h3>Registered devices</h3>
          {!data.length ? <EmptyState title="No devices yet" /> : data.map((d) => (
            <div key={d.id} className="list-item">
              <div><strong>{d.device_id}</strong> · {d.device_name}<div className="muted small">{d.owner || 'Unassigned'}</div></div>
              <div className="btn-row">
                <StatusBadge status={d.is_active ? 'Active' : 'Inactive'} />
                <button className="btn btn-light small" disabled title="Available in Phase 4">Edit</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
