import { useState } from 'react';
import { makeDemoHistory, devicesFor } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, Loading, EmptyState } from '../../components/ui.jsx';
import ReadingChart from '../../components/ReadingChart.jsx';
import { DeviceSelect, ReadingsTable } from '../shared.jsx';

// Range -> [number of points, minutes between points] for demo data.
const RANGES = { day: [48, 30], week: [84, 120], month: [60, 720] };

export default function History() {
  const { loading, data } = useDemoData(() => devicesFor('customer'));
  const [deviceId, setDeviceId] = useState(null);
  const [range, setRange] = useState('day');

  if (loading) return <Loading />;
  if (!data.length) return (<><PageHeader title="History" /><EmptyState title="No history yet" text="Readings will appear once your device starts sending data." /></>);

  const device = data.find((d) => d.id === deviceId) || data[0];
  const rows = makeDemoHistory(device.device_id, ...RANGES[range]);

  return (
    <>
      <PageHeader
        title="History"
        subtitle="Custom date range filter arrives in Phase 5."
        actions={
          <>
            <DeviceSelect devices={data} value={device.id} onChange={setDeviceId} />
            <select className="input" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Range">
              <option value="day">Last 24 hours</option>
              <option value="week">Last 7 days</option>
              <option value="month">Last 30 days</option>
            </select>
          </>
        }
      />
      <div className="grid three">
        <div className="card"><h3>Temperature</h3><ReadingChart data={rows} dataKey="temperature" unit="°C" color="#2563eb" height={200} /></div>
        <div className="card"><h3>TDS</h3><ReadingChart data={rows} dataKey="tds" unit="ppm" height={200} /></div>
        <div className="card"><h3>EC</h3><ReadingChart data={rows} dataKey="ec" unit="µS" color="#0891b2" height={200} /></div>
      </div>
      <div className="card">
        <h3>Readings</h3>
        <ReadingsTable rows={rows.slice(-15).reverse()} />
      </div>
    </>
  );
}
