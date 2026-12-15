import React, { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  BookOpen,
  FilePlus2,
  LayoutDashboard,
  ListChecks,
  UserCog,
  Users,
} from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useExamPortal } from '../context/ExamPortalContext';

const ADMIN_ROUTE_META = [
  { path: '/admin', title: 'Administrator Dashboard', subtitle: 'Examination Control Summary' },
  {
    path: '/admin/create-exam',
    title: 'Create Examination',
    subtitle: 'Configure details, exam password, and attach or build MCQ questions',
  },
  {
    path: '/admin/exams',
    title: 'Manage Examinations',
    subtitle: 'Publish, Start, End, Cancel, and review examination papers',
  },
  {
    path: '/admin/questions',
    title: 'Question Bank',
    subtitle: 'Manage reusable MCQ items and answer keys',
  },
  {
    path: '/admin/monitoring',
    title: 'Live Exam Monitoring',
    subtitle: 'Active candidates, terminated attempts, and reattempt approvals',
  },
  {
    path: '/admin/results',
    title: 'Student Results',
    subtitle: 'Individual & complete exam-wise PDF result reports',
  },
  {
    path: '/admin/students',
    title: 'Registered Students',
    subtitle: 'Google-verified TCE student accounts and status control',
  },
  {
    path: '/admin/profile',
    title: 'My Profile',
    subtitle: 'Single administrator display settings and password security',
  },
];

export default function AdminLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { logout } = useAuth();
  const { attempts, adminAlerts, markAllAlertsRead } = useExamPortal();
  const location = useLocation();
  const navigate = useNavigate();

  const terminatedPendingCount = attempts.filter(
    (a) => a.status === 'Terminated' && a.reattemptStatus === 'Pending'
  ).length;

  const navItems = [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/create-exam', label: 'Create Examination', icon: FilePlus2 },
    { to: '/admin/exams', label: 'Manage Examinations', icon: ListChecks },
    { to: '/admin/questions', label: 'Question Bank', icon: BookOpen },
    {
      to: '/admin/monitoring',
      label: 'Live Exam Monitoring',
      icon: Activity,
      badge: terminatedPendingCount,
    },
    { to: '/admin/students', label: 'Students', icon: Users },
    { to: '/admin/results', label: 'Student Results', icon: Award },
    { to: '/admin/profile', label: 'My Profile', icon: UserCog },
  ];

  const meta =
    ADMIN_ROUTE_META.find((r) => location.pathname === r.path) ||
    (location.pathname.startsWith('/admin/monitoring/')
      ? {
          title: 'Student Attempt & Monitoring Details',
          subtitle: 'Event timeline, saved answers, and reattempt control',
        }
      : ADMIN_ROUTE_META[0]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="h-dvh w-full overflow-hidden flex bg-tce-surface">
      <Sidebar
        navItems={navItems}
        roleLabel="Controller / Admin Portal"
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0 h-dvh overflow-hidden">
        <Navbar
          pageTitle={meta.title}
          pageSubtitle={meta.subtitle}
          onOpenMobileSidebar={() => setMobileOpen(true)}
          alerts={adminAlerts}
          onMarkAllRead={markAllAlertsRead}
        />
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 lg:p-5">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
