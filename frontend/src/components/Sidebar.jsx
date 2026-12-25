import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Clock,
  FileText,
  Settings,
  Menu,
  X,
  Target,
  Activity,
  Home,
  CheckSquare,
  FolderKanban,
  Wallet,
  Receipt,
  IndianRupee,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Sidebar({
  isOpen = true,
  onToggle,
  mobileOpen = false,
  onMobileClose,
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const adminNavItems = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/employees', label: 'Employees', icon: Users },
    { path: '/attendance', label: 'Attendance', icon: Clock },
    { path: '/projects', label: 'Projects', icon: FolderKanban },
    { path: '/tasks', label: 'Tasks', icon: CheckSquare },
    { path: '/payments', label: 'Payments', icon: Wallet },
    { path: '/expenses', label: 'Expenses', icon: Receipt },
    { path: '/project-payments', label: 'Project Payments', icon: IndianRupee },
    { path: '/leaves', label: 'Leaves', icon: FileText },
    { path: '/messages', label: 'Messages', icon: MessageSquare },
    { path: '/promotion-recommendations', label: 'Promotions', icon: Target },
    { path: '/performance-tracking', label: 'Performance', icon: Activity },
    { path: '/work-from-home', label: 'Work From Home', icon: Home },
    { path: '/settings', label: 'Settings', icon: Settings },
  ];

  const employeeNavItems = [
    { path: '/my-attendance', label: 'Attendance', icon: Clock },
    { path: '/my-leaves', label: 'Leave Request', icon: FileText },
    { path: '/my-tasks', label: 'Tasks', icon: CheckSquare },
    { path: '/my-projects', label: 'Projects', icon: FolderKanban },
  ];

  const navItems = isAdmin ? adminNavItems : employeeNavItems;
  const showLabels = isOpen || mobileOpen;

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onMobileClose}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      <aside
        className={`fixed left-0 top-0 h-screen bg-gradient-to-b from-[#0a1326] via-[#0f172a] to-[#081020] text-white border-r border-slate-800/80 transition-all duration-300 z-50 flex flex-col w-64 ${
          isOpen ? 'md:w-64' : 'md:w-20'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800/80 h-16">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-white rounded-xl p-1 shadow-md flex items-center justify-center shrink-0">
              <img
                src="/renvora-logo.png"
                alt="Renvora Tech"
                className="w-full h-full object-contain"
              />
            </div>
            {showLabels && (
              <div className="min-w-0">
                <h1 className="text-base font-bold tracking-wide text-white truncate">
                  RENVORA <span className="text-renvora-cyan">TECH</span>
                </h1>
                <p className="text-[10px] uppercase tracking-wider text-slate-400 truncate">
                  {isAdmin ? 'Admin Portal' : 'Employee Portal'}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onMobileClose}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0 md:hidden"
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>

          <button
            type="button"
            onClick={onToggle}
            className="hidden md:inline-flex p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            {isOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="mt-4 md:mt-6 space-y-1.5 px-3 flex-1 overflow-y-auto pb-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                onClick={() => {
                  if (mobileOpen && onMobileClose) onMobileClose();
                }}
                className={({ isActive }) =>
                  `flex items-center gap-3.5 px-3.5 py-3 rounded-xl transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-renvora-blue to-renvora-cyan text-white shadow-md shadow-renvora-blue/25'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  } ${!showLabels ? 'md:justify-center' : ''}`
                }
                title={!showLabels ? item.label : undefined}
              >
                <Icon size={20} className="shrink-0" />
                {showLabels && <span className="text-sm font-medium truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* Brand Footer */}
        {showLabels && (
          <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400">
            <p className="font-medium text-slate-300">Renvora Tech</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Innovate. Build. Scale.</p>
          </div>
        )}
      </aside>
    </>
  );
}
