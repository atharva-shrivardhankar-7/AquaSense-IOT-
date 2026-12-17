import { useState } from 'react';
import { demoDevices, makeDemoHistory } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, Loading, EmptyState } from '../../components/ui.jsx';
import { ReadingsTable } from '../shared.jsx';

export default function SensorData() {
  const { loading, data } = useDemoData(() => demoDevices.filter((d) => d.latest));
  const [filter, setFilter] = useState('all');
  if (loading) return <Loading text="Loading readings…" />;

  const devices = filter === 'all' ? data : data.filter((d) => d.device_id === filter);
  const rows = devices
    .flatMap((d) => makeDemoHistory(d.device_id, 10, 30).map((r) => ({ ...r, device_id: d.device_id })))
    .sort((a, b) => b.time.localeCompare(a.time));

  return (
    <>
      <PageHeader
        title="Sensor Data"
        subtitle="Raw readings from all devices (demo)."
        actions={
          <select className="input" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Device filter">
            <option value="all">All devices</option>
            {data.map((d) => <option key={d.id} value={d.device_id}>{d.device_id}</option>)}
          </select>
        }
      />
      {!rows.length ? <EmptyState title="No readings yet" /> : <div className="card"><ReadingsTable rows={rows} showDevice /></div>}
    </>
  );
}
