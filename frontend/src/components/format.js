// Date/time helpers used across pages.

export function formatTime(iso, seconds = false) {
  if (!iso) return 'Never';
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: seconds ? 'medium' : 'short' });
}

export function formatAgo(iso) {
  if (!iso) return 'Never';
  const sec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.round(sec / 60)} min ago`;
  if (sec < 86400) return `${Math.round(sec / 3600)} h ago`;
  return `${Math.round(sec / 86400)} d ago`;
}

export function formatDuration(sec) {
  if (sec < 60) return `${sec} s`;
  if (sec < 3600) return `${Math.floor(sec / 60)} min`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} h ${Math.floor((sec % 3600) / 60)} min`;
  return `${Math.floor(sec / 86400)} d ${Math.floor((sec % 86400) / 3600)} h`;
}

// Usual rule of thumb for Wi-Fi signal strength.
export function signalLabel(dbm) {
  if (dbm >= -60) return 'strong';
  if (dbm >= -70) return 'ok';
  return 'weak';
}

// Adds a short time label to readings or history points for the X axis.
export function withLabels(rows, timeKey = 'created_at', long = false) {
  return rows.map((r) => {
    const t = new Date(r[timeKey]);
    return {
      ...r,
      temperature: r.temperature === null ? null : Number(r.temperature),
      tds: r.tds === null ? null : Number(r.tds),
      ec: r.ec === null ? null : Number(r.ec),
      label: long
        ? t.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        : t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
  });
}

export function fmt(value, unit) {
  return value === null || value === undefined ? '—' : `${Number(value)}${unit ? ` ${unit}` : ''}`;
}

const PRESETS = { day: 1, week: 7, month: 30 };

// Turns a preset or custom dates into fixed ISO strings.
export function makeRange(preset, customFrom, customTo) {
  if (preset === 'custom') {
    const from = customFrom ? new Date(`${customFrom}T00:00:00`) : null;
    const to = customTo ? new Date(`${customTo}T23:59:59`) : null;
    if (!from || !to || Number.isNaN(from) || Number.isNaN(to) || from > to) return null;
    return { from: from.toISOString(), to: to.toISOString() };
  }
  const to = new Date();
  const from = new Date(to.getTime() - PRESETS[preset] * 86400 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}
