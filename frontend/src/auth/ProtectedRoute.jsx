import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { Loading } from '../components/ui.jsx';

// Only shows its child routes to a logged-in user with the right role.
// This is for a good user experience only: the API and database enforce
// the real permissions, so hiding a page here is not the security.
export default function ProtectedRoute({ role }) {
  const { loading, user } = useAuth();
  if (loading) return <Loading text="Checking your session…" />;
  if (!user) return <Navigate to={role === 'admin' ? '/admin/login' : '/login'} replace />;
  if (role === 'admin' && user.role !== 'admin') return <Navigate to="/app" replace />;
  if (role === 'customer' && user.role === 'admin') return <Navigate to="/admin" replace />;
  return <Outlet />;
}
