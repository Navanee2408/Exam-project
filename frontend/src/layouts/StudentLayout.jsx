import React, { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Award, LayoutDashboard, UserCheck } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';

export default function StudentLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { to: '/student', label: 'Student Dashboard', icon: LayoutDashboard, end: true },
    { to: '/student/results', label: 'Examination Results', icon: Award },
    { to: '/student/profile', label: 'My Profile', icon: UserCheck },
  ];

  const isResults = location.pathname.startsWith('/student/results');
  const isProfile = location.pathname.startsWith('/student/profile');

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const pageTitle = isResults
    ? 'Examination Results'
    : isProfile
    ? 'My Profile'
    : 'Student Dashboard';

  return (
    <div className="h-dvh w-full overflow-hidden flex bg-tce-surface">
      <Sidebar
        navItems={navItems}
        roleLabel="Student Examination Portal"
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0 h-dvh overflow-hidden">
        <Navbar
          pageTitle={pageTitle}
          pageSubtitle="Thiagarajar College of Engineering • Online Assessment Workspace"
          onOpenMobileSidebar={() => setMobileOpen(true)}
        />
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 lg:p-5">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
