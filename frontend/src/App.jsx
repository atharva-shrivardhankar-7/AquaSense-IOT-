import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import { LiveMonitoring, Alerts, Reports } from './pages/shared.jsx';

import Overview from './pages/customer/Overview.jsx';
import MyDevices from './pages/customer/MyDevices.jsx';
import WaterQuality from './pages/customer/WaterQuality.jsx';
import History from './pages/customer/History.jsx';
import Profile from './pages/customer/Profile.jsx';

import AdminOverview from './pages/admin/Overview.jsx';
import Users from './pages/admin/Users.jsx';
import AllDevices from './pages/admin/AllDevices.jsx';
import DeviceDetails from './pages/admin/DeviceDetails.jsx';
import SensorData from './pages/admin/SensorData.jsx';
import DeviceManagement from './pages/admin/DeviceManagement.jsx';
import Settings from './pages/admin/Settings.jsx';
import ActivityLogs from './pages/admin/ActivityLogs.jsx';

// Phase 1: routes are not protected yet. Phase 4 adds protected routes
// with Supabase Auth and a server-side role check.
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/admin/login" element={<Login admin />} />

        <Route path="/app" element={<Layout area="customer" />}>
          <Route index element={<Overview />} />
          <Route path="devices" element={<MyDevices />} />
          <Route path="live" element={<LiveMonitoring scope="customer" />} />
          <Route path="water-quality" element={<WaterQuality />} />
          <Route path="history" element={<History />} />
          <Route path="reports" element={<Reports scope="customer" />} />
          <Route path="alerts" element={<Alerts scope="customer" />} />
          <Route path="profile" element={<Profile />} />
        </Route>

        <Route path="/admin" element={<Layout area="admin" />}>
          <Route index element={<AdminOverview />} />
          <Route path="users" element={<Users />} />
          <Route path="devices" element={<AllDevices />} />
          <Route path="devices/:id" element={<DeviceDetails />} />
          <Route path="live" element={<LiveMonitoring scope="admin" />} />
          <Route path="sensor-data" element={<SensorData />} />
          <Route path="alerts" element={<Alerts scope="admin" />} />
          <Route path="reports" element={<Reports scope="admin" />} />
          <Route path="manage" element={<DeviceManagement />} />
          <Route path="settings" element={<Settings />} />
          <Route path="activity" element={<ActivityLogs />} />
        </Route>

        <Route path="*" element={<div className="login-page"><div className="card login-card"><h1>Page not found</h1><Link to="/login">Go to login</Link></div></div>} />
      </Routes>
    </BrowserRouter>
  );
}
