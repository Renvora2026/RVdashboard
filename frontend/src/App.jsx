import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import Attendance from './pages/Attendance';
import Leaves from './pages/Leaves';
import Tasks from './pages/Tasks';
import Projects from './pages/Projects';
import Payments from './pages/Payments';
import Expenses from './pages/Expenses';
import ProjectPayments from './pages/ProjectPayments';
import Messages from './pages/Messages';
import Settings from './pages/Settings';
import PromotionRecommendations from './pages/PromotionRecommendations';
import PerformanceTracking from './pages/PerformanceTracking';
import WorkFromHome from './pages/WorkFromHome';
import MyAttendance from './pages/MyAttendance';
import MyLeaves from './pages/MyLeaves';
import MyProjects from './pages/MyProjects';
import Login from './pages/Login';
import { Loader, Monitor, LogOut } from 'lucide-react';
import { useIsMobile } from './utils/device';

function MobileEmployeeBlockedView({ onLogout }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0a1326] via-renvora-deep to-renvora-cyan flex items-center justify-center p-5">
      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-7 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-xl bg-blue-50 text-renvora-blue flex items-center justify-center">
          <Monitor size={28} />
        </div>
        <h1 className="text-xl font-bold text-gray-900">Desktop Access Required</h1>
        <p className="text-sm text-gray-600 leading-relaxed">
          Mobile access is restricted to Administrators only. Please open Renvora Tech on a desktop
          or laptop browser to continue.
        </p>
        <button
          type="button"
          onClick={onLogout}
          className="w-full inline-flex items-center justify-center gap-2 bg-renvora-blue hover:bg-renvora-deep text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
        >
          <LogOut size={17} />
          Sign Out
        </button>
      </div>
    </div>
  );
}

function ProtectedLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, logout } = useAuth();
  const isMobile = useIsMobile();
  const isAdmin = user?.role === 'admin';

  if (!isAdmin && isMobile) {
    return <MobileEmployeeBlockedView onLogout={logout} />;
  }

  return (
    <div className="flex min-h-screen bg-renvora-surface dark:bg-slate-950 overflow-x-hidden">
      {/* Sidebar (Desktop fixed + Mobile slide-over drawer) */}
      <Sidebar
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
      />

      {/* Main Content */}
      <div
        className={`flex-1 flex flex-col min-w-0 ml-0 transition-all duration-300 ${
          sidebarOpen ? 'md:ml-64' : 'md:ml-20'
        }`}
      >
        {/* Navbar */}
        <Navbar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto bg-renvora-surface dark:bg-slate-950">
          {isAdmin ? (
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/employees" element={<Employees />} />
              <Route path="/attendance" element={<Attendance />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/payments" element={<Payments />} />
              <Route path="/expenses" element={<Expenses />} />
              <Route path="/project-payments" element={<ProjectPayments />} />
              <Route path="/leaves" element={<Leaves />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/promotion-recommendations" element={<PromotionRecommendations />} />
              <Route path="/performance-tracking" element={<PerformanceTracking />} />
              <Route path="/work-from-home" element={<WorkFromHome />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" />} />
            </Routes>
          ) : (
            <Routes>
              <Route path="/my-attendance" element={<MyAttendance />} />
              <Route path="/my-leaves" element={<MyLeaves />} />
              <Route path="/my-tasks" element={<Tasks />} />
              <Route path="/my-projects" element={<MyProjects />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="*" element={<Navigate to="/my-attendance" replace />} />
            </Routes>
          )}
        </main>
      </div>
    </div>
  );
}

function AppContent() {
  const { user, loading } = useAuth();

  useEffect(() => {
    const darkMode = localStorage.getItem('darkMode');
    if (darkMode === 'true') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gradient-to-br from-[#0a1326] via-renvora-deep to-renvora-cyan">
        <div className="text-center">
          <Loader size={48} className="animate-spin text-white mx-auto mb-4" />
          <p className="text-white text-lg font-semibold">Loading Renvora Tech...</p>
        </div>
      </div>
    );
  }

  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={user ? <ProtectedLayout /> : <Navigate to="/login" />} />
      </Routes>
    </Router>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
