import { demoUsers, DEMO_CUSTOMER_ID } from '../../data/demoData.js';
import { useDemoData } from '../../components/useDemoData.js';
import { PageHeader, Loading, EmptyState } from '../../components/ui.jsx';
import { formatTime } from '../../components/format.js';

export default function Profile() {
  const { loading, data } = useDemoData(() => demoUsers.find((u) => u.id === DEMO_CUSTOMER_ID));
  if (loading) return <Loading />;
  if (!data) return (<><PageHeader title="Profile" /><EmptyState title="Profile not found" /></>);

  return (
    <>
      <PageHeader title="Profile" subtitle="Editing and password change arrive with real login (Phase 4)." />
      <div className="card form-card">
        <label>Full name<input className="input" value={data.full_name} readOnly /></label>
        <label>Email<input className="input" value={data.email} readOnly /></label>
        <label>Role<input className="input" value={data.role} readOnly /></label>
        <label>Member since<input className="input" value={formatTime(data.created_at)} readOnly /></label>
        <button className="btn" disabled title="Available in Phase 4">Save changes</button>
      </div>
    </>
  );
}
