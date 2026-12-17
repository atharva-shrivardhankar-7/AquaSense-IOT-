import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

// One line chart for a single metric. `data` items need a `label` and the
// metric key. Null values (sensor errors) appear as GAPS, never as zero.
export default function ReadingChart({ data, dataKey, unit, color = '#0f766e', height = 240 }) {
  const hasValues = data.some((d) => d[dataKey] !== null && d[dataKey] !== undefined);
  if (!hasValues) {
    return <div className="state-box empty" style={{ height }}><strong>No valid {dataKey.toUpperCase()} values in this period</strong></div>;
  }
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="#e5e7eb" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} minTickGap={40} />
          <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} domain={['auto', 'auto']} unit={unit} width={64} />
          <Tooltip formatter={(v) => [v === null ? 'invalid' : `${v} ${unit}`, dataKey.toUpperCase()]} />
          <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={data.length < 30} isAnimationActive={false} connectNulls={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
