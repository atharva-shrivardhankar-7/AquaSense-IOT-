// Small reusable UI pieces used across pages.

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
  'No data': 'off',
  Normal: 'ok',
  'Check water': 'warn',
  'Sensor error': 'bad',
  Active: 'ok',
  Inactive: 'off',
  Open: 'warn',
  Resolved: 'off',
  high: 'bad',
  medium: 'warn',
  low: 'info',
  admin: 'info',
  customer: 'off',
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

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="notice bad-box" role="alert">
      {error.message || String(error)}
      {onRetry && <button className="btn btn-light small" onClick={onRetry}>Retry</button>}
    </div>
  );
}

// Standard wrapper: shows loading / error / empty, else the content.
export function DataState({ loading, error, data, isEmpty, empty, onRetry, children }) {
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={onRetry} />;
  if (!data) return null;
  return (
    <>
      {error && <ErrorBox error={new Error(`Could not refresh: ${error.message}. Showing last loaded data.`)} onRetry={onRetry} />}
      {isEmpty ? empty : children}
    </>
  );
}

// Connection badge for a device from the API (`online` is computed server-side).
export function ConnectionBadge({ device }) {
  if (!device.is_active) return <StatusBadge status="Inactive" />;
  if (!device.last_seen) return <StatusBadge status="No data" />;
  return <StatusBadge status={device.online ? 'Online' : 'Offline'} />;
}

// Water status badge; an offline device's status is shown as "not live".
export function WaterBadge({ device }) {
  if (!device.latest) return <StatusBadge status="No data" />;
  return <StatusBadge status={device.latest.water_status} />;
}
