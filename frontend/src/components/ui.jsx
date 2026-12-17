// Small reusable UI pieces used across pages.

export function DemoBanner() {
  return (
    <div className="demo-banner" role="note">
      <strong>Demo data</strong> — sample values for UI development only. These are not live sensor readings.
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, unit, note }) {
  return (
    <div className="card stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value ?? '—'}
        {value != null && unit && <span className="stat-unit"> {unit}</span>}
      </div>
      {note && <div className="stat-note muted">{note}</div>}
    </div>
  );
}

const STATUS_CLASS = {
  Online: 'ok',
  Offline: 'off',
  Normal: 'ok',
  'Check water': 'warn',
  'Sensor error': 'bad',
  Active: 'ok',
  Inactive: 'off',
  high: 'bad',
  medium: 'warn',
  low: 'info',
};

export function StatusBadge({ status }) {
  return <span className={`badge badge-${STATUS_CLASS[status] || 'off'}`}>{status}</span>;
}

export function Loading({ text = 'Loading…' }) {
  return (
    <div className="state-box" aria-busy="true">
      <span className="spinner" /> {text}
    </div>
  );
}

export function EmptyState({ title = 'Nothing here yet', text }) {
  return (
    <div className="state-box empty">
      <strong>{title}</strong>
      {text && <p className="muted">{text}</p>}
    </div>
  );
}
