import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutGrid,
  FileText,
  FolderOpen,
  Sparkles,
  ClipboardCheck,
  IndianRupee,
  Building2,
  BarChart3,
  Bell,
  Settings,
  LogOut,
  Search,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  CheckCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export const SIDEBAR_MODULES = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid },
  { to: '/tenders', label: 'Tender Management', icon: FileText },
  { to: '/bids', label: 'Bid Document Management', icon: FolderOpen },
  { to: '/ai-verification', label: 'AI Compliance Verification', icon: Sparkles },
  { to: '/technical-evaluation', label: 'Technical Evaluation', icon: ClipboardCheck },
  { to: '/financial-evaluation', label: 'Financial Evaluation', icon: IndianRupee },
  { to: '/vendors', label: 'Vendor Management', icon: Building2 },
  { to: '/reports', label: 'Compliance Reports', icon: BarChart3 },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const loadNotifications = async () => {
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/admin/notifications');
      setNotifications(res.notifications);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [location.pathname]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllRead = async () => {
    await apiFetch('/api/admin/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const activeModule =
    SIDEBAR_MODULES.find((m) => (m.to === '/' ? location.pathname === '/' : location.pathname.startsWith(m.to))) ||
    SIDEBAR_MODULES[0];

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/tenders?search=${encodeURIComponent(q)}`);
  };

  return (
    <div className="min-h-screen flex bg-[#F3F5F3] text-[#202124]">
      {/* Pure White Sidebar (#FFFFFF) with Soft Mint (#D5EAE5) Active Pill */}
      <motion.aside
        animate={{ width: collapsed ? 84 : 264 }}
        transition={{ duration: 0.2, ease: 'easeInOut' }}
        className="hidden lg:flex flex-col shrink-0 bg-[#FFFFFF] border-r border-[#E5E7EB] sticky top-0 h-screen z-30"
      >
        {/* Logo & Platform Name */}
        <div className="h-18 px-5 flex items-center justify-between border-b border-[#E5E7EB]">
          <Link to="/" className="flex items-center gap-3 overflow-hidden">
            <div className="w-10 h-10 rounded-full bg-[#D5EAE5] text-[#202124] flex items-center justify-center font-display font-extrabold text-sm shrink-0 border border-[#C6DFD9]">
              G.
            </div>
            {!collapsed && (
              <div className="leading-tight whitespace-nowrap">
                <p className="font-display font-bold text-sm tracking-tight text-[#202124]">
                  GeMVerify
                </p>
                <p className="text-[11px] text-[#777777]">Procurement AI</p>
              </div>
            )}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="w-7 h-7 rounded-full bg-[#F3F5F3] border border-[#E5E7EB] flex items-center justify-center text-[#202124] hover:bg-[#D5EAE5] transition shrink-0"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Navigation Links — Dark Charcoal Icons & Text, Soft Mint (#D5EAE5) Active */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {SIDEBAR_MODULES.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                title={item.label}
                className={({ isActive }) =>
                  collapsed
                    ? `w-11 h-11 mx-auto rounded-2xl flex items-center justify-center transition-all ${
                        isActive
                          ? 'bg-[#D5EAE5] text-[#202124] font-semibold'
                          : 'text-[#202124] hover:bg-[#F3F5F3]'
                      }`
                    : `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[13px] font-medium transition-all ${
                        isActive
                          ? 'bg-[#D5EAE5] text-[#202124] font-semibold'
                          : 'text-[#202124] hover:bg-[#F3F5F3]'
                      }`
                }
              >
                <Icon className="w-[18px] h-[18px] text-[#202124] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="p-3 border-t border-[#E5E7EB]">
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className={
              collapsed
                ? 'w-11 h-11 mx-auto rounded-2xl flex items-center justify-center text-[#202124] hover:bg-[#F5C3C8] transition'
                : 'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[13px] font-semibold text-[#202124] hover:bg-[#F5C3C8]/70 transition'
            }
            title="Logout"
          >
            <LogOut className="w-[18px] h-[18px] text-[#202124] shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </motion.aside>

      {/* Mobile White Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#202124]/25 backdrop-blur-xs lg:hidden flex"
            onClick={() => setMobileOpen(false)}
          >
            <motion.div
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              onClick={(e) => e.stopPropagation()}
              className="w-72 bg-[#FFFFFF] border-r border-[#E5E7EB] h-full p-4 flex flex-col"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="font-display font-bold text-base text-[#202124]">GeMVerify</span>
                <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-full hover:bg-[#F3F5F3]">
                  <X className="w-5 h-5 text-[#202124]" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto space-y-1">
                {SIDEBAR_MODULES.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium ${
                          isActive ? 'bg-[#D5EAE5] text-[#202124] font-semibold' : 'text-[#202124] hover:bg-[#F3F5F3]'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 text-[#202124]" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Column: White Top Header (#FFFFFF) + Light Grey Content Canvas (#F3F5F3) */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F3F5F3]">
        {/* Pure White Header (#FFFFFF) */}
        <header className="h-18 px-5 lg:px-8 flex items-center justify-between gap-4 border-b border-[#E5E7EB] bg-[#FFFFFF] sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden w-10 h-10 rounded-full bg-[#F3F5F3] border border-[#E5E7EB] flex items-center justify-center"
            >
              <Menu className="w-5 h-5 text-[#202124]" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[#777777]">
                <span>GeMVerify</span>
                <span>/</span>
                <span className="truncate">{activeModule.label}</span>
              </div>
              <p className="font-display font-bold text-sm sm:text-base text-[#202124] truncate">
                {activeModule.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Search bar with light grey background (#F3F5F3) */}
            <form onSubmit={handleGlobalSearch} className="relative hidden md:block">
              <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#777777]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search something..."
                className="w-56 lg:w-64 pl-10 pr-4 py-2 text-xs rounded-full bg-[#F3F5F3] border border-[#E5E7EB] text-[#202124] placeholder:text-[#777777] focus:border-[#D5EAE5] focus:bg-white outline-none transition"
              />
            </form>

            {/* Light Notification Button */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative w-10 h-10 rounded-full bg-[#F3F5F3] border border-[#E5E7EB] flex items-center justify-center text-[#202124] hover:bg-[#D5EAE5] transition"
                title="Notifications"
              >
                <Bell className="w-4 h-4 text-[#202124]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#F5C3C8] text-[#202124] text-[10px] font-bold flex items-center justify-center border border-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E5E7EB] shadow-xl rounded-3xl p-4 z-40">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-bold text-[#202124]">Notifications</span>
                    <button
                      onClick={markAllRead}
                      className="text-[11px] font-semibold text-[#202124] hover:underline inline-flex items-center gap-1"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                    </button>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-[#777777] py-4 text-center">No notifications</p>
                    ) : (
                      notifications.slice(0, 5).map((n) => (
                        <div
                          key={n.id}
                          className={`p-3 rounded-2xl text-xs ${
                            n.isRead ? 'bg-[#F3F5F3] text-[#777777]' : 'bg-[#D5EAE5] text-[#202124]'
                          }`}
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="text-[11px] opacity-80 mt-0.5">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <Link
                    to="/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="block text-center mt-3 text-xs font-semibold text-[#202124] hover:underline"
                  >
                    View all notifications →
                  </Link>
                </div>
              )}
            </div>

            {/* Light Profile Section */}
            <Link
              to="/settings"
              className="flex items-center gap-2.5 pl-1 pr-3 py-1 rounded-full bg-[#F3F5F3] border border-[#E5E7EB] hover:bg-[#D5EAE5] transition"
            >
              <div className="w-8 h-8 rounded-full bg-[#DCCFEB] text-[#202124] text-xs font-bold flex items-center justify-center">
                {user?.fullName?.slice(0, 2).toUpperCase() || 'GV'}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-[#202124] truncate max-w-[110px]">{user?.fullName}</p>
                <p className="text-[10px] text-[#777777]">{user?.roleDisplayName}</p>
              </div>
            </Link>
          </div>
        </header>

        {/* Main Content Canvas (#F3F5F3) */}
        <main className="flex-1 p-5 lg:p-8 max-w-[1520px] w-full mx-auto bg-[#F3F5F3]">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
