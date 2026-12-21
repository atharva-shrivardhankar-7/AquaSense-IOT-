import { useApi } from '../lib/useApi.js';
import { formatAgo, withLabels } from './format.js';

// Real-time waveform for one metric, drawn from REAL readings only.
// - New reading → the curve glides one step left (CSS transform, no page refresh).
// - Sensor errors (null values) are gaps, never zeros.
// - Offline device → frozen, dimmed curve with a clear "Offline" label. No fake data.

const W = 600;
const H = 150;
const PAD_Y = 18;

// Smooth curve through points (Catmull-Rom → cubic Bézier).
function smoothPath(pts) {
  if (pts.length === 1) return `M${pts[0][0]} ${pts[0][1]}h0.1`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

export default function LiveWaveform({ readings, metric, label, unit, online, lastSeen, tone = 'cyan', points = 30 }) {
  const rows = readings.slice(-points);
  const latest = rows[rows.length - 1];
  const latestKey = latest ? latest.id ?? latest.created_at : 'none';
  const step = W / Math.max(points - 1, 1);

  const geo = (() => {
    const vals = rows.map((r) => r[metric]).filter((v) => v !== null && v !== undefined);
    if (!vals.length) return null;
    const dataMin = Math.min(...vals);
    const dataMax = Math.max(...vals);
    let min = dataMin;
    let max = dataMax;
    if (max - min < 1e-6) { min -= 1; max += 1; }
    const pad = (max - min) * 0.15;
    min -= pad; max += pad;
    const offset = points - rows.length; // right-align so the newest is at the right edge
    const y = (v) => PAD_Y + (1 - (v - min) / (max - min)) * (H - PAD_Y * 2);
    // Split into segments at null values (gaps).
    const segments = [];
    let cur = [];
    rows.forEach((r, i) => {
      const v = r[metric];
      if (v === null || v === undefined) { if (cur.length) segments.push(cur); cur = []; return; }
      cur.push([(offset + i) * step, y(v)]);
    });
    if (cur.length) segments.push(cur);
    const last = segments.at(-1)?.at(-1);
    return { segments, last, min: dataMin, max: dataMax };
  })();

  const value = latest?.[metric];
  const live = online && geo;

  return (
    <div className={`waveform wf-${tone} ${online ? 'is-live' : 'is-offline'}`}>
      <div className="wf-head">
        <div>
          <div className="wf-label">{label}</div>
          <div className="wf-value">
            {value === null || value === undefined ? '—' : Number(value)}
            <span className="wf-unit"> {unit}</span>
          </div>
        </div>
        {online ? (
          <span className="wf-status live"><span className="wf-dot" /> Live</span>
        ) : (
          <span className="wf-status off">Offline</span>
        )}
      </div>

      <div className="wf-plot">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
          aria-label={geo ? `${label} waveform, latest ${value ?? 'invalid'} ${unit}${online ? '' : ', device offline'}` : `${label}: no readings`}>
          <defs>
            <linearGradient id={`wf-fill-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="wf-stop-a" />
              <stop offset="1" className="wf-stop-b" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} className="wf-grid" />)}
          {geo && (
            // Re-keyed on every new reading so the slide-in animation replays.
            <g key={latestKey} className={live ? 'wf-shift' : ''} style={{ '--wf-step': `${step}px` }}>
              {geo.segments.map((seg, i) => (
                <g key={i}>
                  <path d={`${smoothPath(seg)} L${seg.at(-1)[0]} ${H} L${seg[0][0]} ${H}Z`} fill={`url(#wf-fill-${metric})`} className="wf-area" />
                  <path d={smoothPath(seg)} className="wf-line" vectorEffect="non-scaling-stroke" />
                </g>
              ))}
            </g>
          )}
        </svg>
        {geo && live && (
          <span className="wf-head-dot" style={{ left: `${(geo.last[0] / W) * 100}%`, top: `${(geo.last[1] / H) * 100}%` }} />
        )}
        {!geo && <div className="wf-empty">No valid {label.toLowerCase()} readings yet</div>}
        {geo && !online && (
          <div className="wf-offline">
            <strong>Device offline</strong>
            <span>Last reading {formatAgo(lastSeen)}. Not live data.</span>
          </div>
        )}
      </div>
      {geo && (
        <div className="wf-foot">
          <span>min {geo.min.toFixed(1)} {unit}</span>
          <span>last {rows.length} readings</span>
          <span>max {geo.max.toFixed(1)} {unit}</span>
        </div>
      )}
    </div>
  );
}

// Fetches the latest readings for a device and shows Temperature + TDS waveforms.
// Polls the existing API every 2 s while the tab is visible.
export function LivePanel({ device, title = 'Live sensor waveform' }) {
  const recent = useApi(device ? `/api/devices/${device.id}/readings?limit=30` : null, { interval: 2000 });
  const rows = withLabels(recent.data?.readings || []);
  if (!device) return null;
  return (
    <div className="live-panel">
      <div className="live-panel-head">
        <div>
          <h3>{title}</h3>
          <div className="small live-panel-sub">{device.device_id} — {device.device_name}</div>
        </div>
        <span className="small live-panel-sub">{device.online ? 'Updates every 2 s from the device' : `Offline · last seen ${formatAgo(device.last_seen)}`}</span>
      </div>
      {recent.error && !recent.data && <div className="wf-empty static">Could not load readings: {recent.error.message}</div>}
      {recent.data && !rows.length && <div className="wf-empty static">No readings received yet. The waveform starts when the device sends data.</div>}
      {rows.length > 0 && (
        <div className="grid two live-panel-grid">
          <LiveWaveform readings={rows} metric="temperature" label="Temperature" unit="°C" tone="cyan" online={device.online} lastSeen={device.last_seen} />
          <LiveWaveform readings={rows} metric="tds" label="TDS" unit="ppm" tone="teal" online={device.online} lastSeen={device.last_seen} />
        </div>
      )}
    </div>
  );
}
