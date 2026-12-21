import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { AuthProvider } from './auth/AuthContext.jsx';
import { ToastProvider } from './components/feedback.jsx';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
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

// Routes. Dashboards are wrapped in ProtectedRoute (login + role).
// Real permissions are enforced by the API and database RLS.
export default function App() {
  return (
    <ToastProvider>
    <AuthProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/admin/login" element={<Login admin />} />

        <Route element={<ProtectedRoute role="customer" />}>
        <Route path="/app" element={<Layout area="customer" />}>
          <Route index element={<Overview />} />
          <Route path="devices" element={<MyDevices />} />
          <Route path="live" element={<LiveMonitoring />} />
          <Route path="water-quality" element={<WaterQuality />} />
          <Route path="history" element={<History />} />
          <Route path="reports" element={<Reports />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        </Route>

        <Route element={<ProtectedRoute role="admin" />}>
        <Route path="/admin" element={<Layout area="admin" />}>
          <Route index element={<AdminOverview />} />
          <Route path="users" element={<Users />} />
          <Route path="devices" element={<AllDevices />} />
          <Route path="devices/:id" element={<DeviceDetails />} />
          <Route path="live" element={<LiveMonitoring />} />
          <Route path="sensor-data" element={<SensorData />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="reports" element={<Reports />} />
          <Route path="manage" element={<DeviceManagement />} />
          <Route path="settings" element={<Settings />} />
          <Route path="activity" element={<ActivityLogs />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        </Route>

        <Route path="*" element={<div className="notfound-page"><div className="card notfound-card"><h1>Page not found</h1><p className="muted">This page does not exist.</p><Link className="btn" to="/login">Go to login</Link></div></div>} />
      </Routes>
    </BrowserRouter>
    </AuthProvider>
    </ToastProvider>
  );
}
