import { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { useOnline } from '../lib/useApi.js';
import Icon from './icons.jsx';
import logo from '../assets/logo.svg';
import WaterWaves from './WaterWaves.jsx';

const CUSTOMER_LINKS = [
  ['/app', 'Overview', 'home'],
  ['/app/devices', 'My Devices', 'device'],
  ['/app/live', 'Live Monitoring', 'live'],
  ['/app/water-quality', 'Water Quality', 'drop'],
  ['/app/history', 'History', 'history'],
  ['/app/reports', 'Reports', 'report'],
  ['/app/alerts', 'Alerts', 'bell'],
  ['/app/profile', 'Profile', 'user'],
];

const ADMIN_LINKS = [
  ['/admin', 'Overview', 'home'],
  ['/admin/users', 'Users', 'users'],
  ['/admin/devices', 'All Devices', 'device'],
  ['/admin/live', 'Live Monitoring', 'live'],
  ['/admin/sensor-data', 'Sensor Data', 'data'],
  ['/admin/alerts', 'Alerts', 'bell'],
  ['/admin/reports', 'Reports', 'report'],
  ['/admin/manage', 'Device Management', 'tool'],
  ['/admin/settings', 'Settings', 'settings'],
  ['/admin/activity', 'Activity Logs', 'activity'],
  ['/admin/profile', 'Profile', 'user'],
];

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

// Shared shell: sidebar + top bar + page content.
export default function Layout({ area }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const online = useOnline();
  const links = area === 'admin' ? ADMIN_LINKS : CUSTOMER_LINKS;
  const root = area === 'admin' ? '/admin' : '/app';
  const current = links.find(([to]) => to !== root && location.pathname.startsWith(to)) || links[0];
  const name = user?.full_name || user?.email || '';
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('') || 'A';
  const isHome = location.pathname === root;

  async function handleLogout() {
    await logout();
    navigate(area === 'admin' ? '/admin/login' : '/login', { replace: true });
  }

  return (
    <div className="shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <img src={logo} alt="" className="brand-logo" />
          <div className="brand-text">
            <span>AquaSense</span>
            <span className="brand-tag">{area === 'admin' ? 'Admin console' : 'Customer portal'}</span>
          </div>
        </div>
        <div className="nav-label">Menu</div>
        <nav>
          {links.map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === root} onClick={() => setMenuOpen(false)}>
              <Icon name={icon} /> <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className={`conn-pill ${online ? 'on' : 'off'}`}>
            <span className="pulse" /> {online ? 'Connected' : 'Offline'}
          </div>
          <div className="muted small">Smart water monitoring</div>
        </div>
      </aside>
      {menuOpen && <div className="backdrop" onClick={() => setMenuOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="menu-btn" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Icon name="menu" /></button>
          <div className="topbar-title">
            <span className="crumb hide-sm">AquaSense IoT /</span> {current[1]}
          </div>
          <div className="topbar-user">
            <div className="user-chip">
              <span className="avatar">{initials}</span>
              <span className="hide-sm user-name">{name}</span>
            </div>
            <button className="btn btn-light" onClick={handleLogout} aria-label="Log out">
              <Icon name="logout" size={16} /> <span className="hide-sm">Log out</span>
            </button>
          </div>
        </header>
        <main className="content">
          {isHome && (
            <div className="welcome-banner">
              <WaterWaves />
              <div className="welcome-text">
                <div className="welcome-kicker">{greeting()}</div>
                <div className="welcome-title">{user?.full_name || 'Welcome back'}</div>
                <div className="welcome-sub">
                  {area === 'admin' ? 'Keep an eye on every device and customer from one place.' : 'Here is how your water is doing today.'}
                </div>
              </div>
            </div>
          )}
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
