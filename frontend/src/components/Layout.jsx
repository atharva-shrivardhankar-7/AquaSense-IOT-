import { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { useOnline } from '../lib/useApi.js';

const CUSTOMER_LINKS = [
  ['/app', 'Overview'],
  ['/app/devices', 'My Devices'],
  ['/app/live', 'Live Monitoring'],
  ['/app/water-quality', 'Water Quality'],
  ['/app/history', 'History'],
  ['/app/reports', 'Reports'],
  ['/app/alerts', 'Alerts'],
  ['/app/profile', 'Profile'],
];

const ADMIN_LINKS = [
  ['/admin', 'Overview'],
  ['/admin/users', 'Users'],
  ['/admin/devices', 'All Devices'],
  ['/admin/live', 'Live Monitoring'],
  ['/admin/sensor-data', 'Sensor Data'],
  ['/admin/alerts', 'Alerts'],
  ['/admin/reports', 'Reports'],
  ['/admin/manage', 'Device Management'],
  ['/admin/settings', 'Settings'],
  ['/admin/activity', 'Activity Logs'],
];

// Shared shell: sidebar + top bar + page content.
export default function Layout({ area }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const online = useOnline();
  const links = area === 'admin' ? ADMIN_LINKS : CUSTOMER_LINKS;
  const root = area === 'admin' ? '/admin' : '/app';

  async function handleLogout() {
    await logout();
    navigate(area === 'admin' ? '/admin/login' : '/login', { replace: true });
  }

  return (
    <div className="shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-dot" /> AquaSense
          <span className="brand-tag">{area === 'admin' ? 'Admin' : 'Customer'}</span>
        </div>
        <nav>
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === root} onClick={() => setMenuOpen(false)}>
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      {menuOpen && <div className="backdrop" onClick={() => setMenuOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="menu-btn" aria-label="Open menu" onClick={() => setMenuOpen(true)}>☰</button>
          <div className="topbar-title">AquaSense IoT</div>
          <div className="topbar-user">
            <span className="muted hide-sm">{user?.full_name || user?.email}</span>
            <button className="btn btn-light" onClick={handleLogout}>Log out</button>
          </div>
        </header>
        <main className="content">
          {!online && (
            <div className="notice warn" role="status">
              You are offline. Values on screen are not being updated.
            </div>
          )}
          {/* key resets page state when the URL changes */}
          <Outlet key={location.pathname} />
        </main>
      </div>
    </div>
  );
}
