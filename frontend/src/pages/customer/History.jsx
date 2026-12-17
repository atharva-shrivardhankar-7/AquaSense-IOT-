import { useState } from 'react';
import { useApi } from '../../lib/useApi.js';
import { PageHeader, EmptyState, DataState } from '../../components/ui.jsx';
import RangePicker from '../../components/RangePicker.jsx';
import { makeRange } from '../../components/format.js';
import { DeviceSelect, HistoryCharts, ReadingsTable } from '../shared.jsx';

export default function History() {
  const res = useApi('/api/devices');
  const [selected, setSelected] = useState(null);
  const [range, setRange] = useState(() => makeRange('day'));
  const devices = res.data?.devices || [];
  const device = devices.find((d) => d.id === selected) || devices[0];
  const recent = useApi(device ? `/api/devices/${device.id}/readings?${new URLSearchParams({ ...range, limit: '20' })}` : null);

  return (
    <>
      <PageHeader title="History" subtitle="TDS, EC and temperature over time." actions={devices.length > 1 && device && <DeviceSelect devices={devices} value={device.id} onChange={setSelected} />} />
      <DataState {...res} onRetry={res.reload} isEmpty={!devices.length} empty={<EmptyState title="No history yet" text="Readings appear once your device starts sending data." />}>
        {device && (
          <>
            <div className="card"><RangePicker onChange={setRange} /></div>
            <HistoryCharts deviceId={device.id} range={range} />
            <div className="card">
              <h3>Latest 20 readings in this period</h3>
              <DataState {...recent} isEmpty={!recent.data?.readings.length} empty={<EmptyState title="No readings in this period" />}>
                <ReadingsTable rows={[...(recent.data?.readings || [])].reverse()} />
              </DataState>
            </div>
          </>
        )}
      </DataState>
    </>
  );
}
