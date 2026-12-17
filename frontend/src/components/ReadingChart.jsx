import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

// One simple line chart for a single metric (temperature, tds or ec).
export default function ReadingChart({ data, dataKey, unit, color = '#0f766e', height = 240 }) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="#e5e7eb" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} minTickGap={40} />
          <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} domain={['auto', 'auto']} unit={unit} width={60} />
          <Tooltip formatter={(v) => [`${v} ${unit}`, dataKey.toUpperCase()]} />
          <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
