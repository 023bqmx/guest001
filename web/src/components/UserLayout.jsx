import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { useSession } from '../session.jsx';
import { IconHome, IconDeposit, IconTransfer, IconHistory } from './Icons.jsx';
import { Spinner } from './ui.jsx';

const tabs = [
  { to: '/', label: 'หน้าหลัก', Icon: IconHome, end: true },
  { to: '/deposit', label: 'ฝากเงิน', Icon: IconDeposit },
  { to: '/transfer', label: 'โอนเงิน', Icon: IconTransfer },
  { to: '/history', label: 'ประวัติ', Icon: IconHistory },
];

export function UserLayout() {
  const { user, loading } = useSession();
  if (loading) return <div className="center-screen"><Spinner /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePin) return <Navigate to="/change-pin" replace />;
  return (
    <div className="app-shell">
      <main className="app-main"><Outlet /></main>
      <nav className="bottom-nav" aria-label="เมนูหลัก">
        {tabs.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Icon size={26} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
