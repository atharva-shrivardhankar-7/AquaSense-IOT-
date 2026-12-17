import { useState } from 'react';
import { useApi } from '../../lib/useApi.js';
import { PageHeader, EmptyState, DataState } from '../../components/ui.jsx';
import RangePicker from '../../components/RangePicker.jsx';
import { makeRange } from '../../components/format.js';
import { ReadingsTable } from '../shared.jsx';

export default function SensorData() {
  const devices = useApi('/api/admin/devices');
  const [device, setDevice] = useState('');
  const [range, setRange] = useState(() => makeRange('day'));
  const q = new URLSearchParams({ ...range, limit: '200', ...(device ? { device } : {}) });
  const res = useApi(`/api/admin/readings?${q}`);
  const rows = res.data?.readings || [];

  return (
    <>
      <PageHeader
        title="Sensor Data"
        subtitle="Raw readings from all devices (newest 200 in the period)."
        actions={
          <>
            <select className="input" value={device} onChange={(e) => setDevice(e.target.value)} aria-label="Device filter">
              <option value="">All devices</option>
              {(devices.data?.devices || []).map((d) => <option key={d.id} value={d.id}>{d.device_id}</option>)}
            </select>
            <button className="btn btn-light" onClick={res.reload}>Refresh</button>
          </>
        }
      />
      <div className="card"><RangePicker onChange={setRange} /></div>
      <DataState {...res} onRetry={res.reload} isEmpty={!rows.length} empty={<EmptyState title="No readings in this period" />}>
        <div className="card"><ReadingsTable rows={rows} showDevice /></div>
      </DataState>
    </>
  );
}
