import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bot,
  Coins,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Plug,
  Rocket,
  Search,
  Settings,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { VeloraLogo } from './BrandVisuals';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/find-leads', label: 'Find Leads', icon: Search },
  { to: '/dashboard/ai-research', label: 'AI Research', icon: Sparkles },
  { to: '/dashboard/leads', label: 'My Leads (CRM)', icon: Users },
  { to: '/dashboard/campaigns', label: 'Campaigns', icon: Rocket },
  { to: '/dashboard/email-outreach', label: 'Email Outreach', icon: Mail },
  { to: '/dashboard/whatsapp-outreach', label: 'WhatsApp Outreach', icon: MessageCircle },
  { to: '/dashboard/ai-assistant', label: 'AI Assistant', icon: Bot },
  { to: '/dashboard/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/dashboard/billing', label: 'Credits & Billing', icon: Coins },
  { to: '/dashboard/integrations', label: 'Integrations', icon: Plug },
  { to: '/dashboard/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="flex min-h-screen bg-[#f6f5f3] text-[#0b0b0b]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-black/[0.08] bg-white transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-black/[0.06] px-5">
          <Link to="/">
            <VeloraLogo size={22} />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 hover:bg-black/[0.05] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Credit Pill */}
        <div className="mx-3 mt-4 rounded-xl bg-[#f6f5f3] p-3 border border-black/[0.06]">
          <div className="flex items-center justify-between text-xs text-[#808080]">
            <span>Credits Balance</span>
            <span className="uppercase font-mono text-[10px] text-[#059669] font-semibold">
              {user?.plan_tier?.replace('_', ' ')}
            </span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="tabular-nums text-xl font-semibold text-[#0b0b0b]">
              {user?.credits_balance ?? 0}
            </span>
            <Link to="/dashboard/billing" className="text-xs font-medium text-[#059669] hover:underline">
              Top up →
            </Link>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium transition ${
                  isActive
                    ? 'bg-[#161616] text-white'
                    : 'text-[#0b0b0b]/75 hover:bg-black/[0.04] hover:text-[#0b0b0b]'
                }`
              }
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          ))}

          {user?.role === 'admin' && (
            <Link
              to="/admin"
              className="mt-3 flex items-center gap-2.5 rounded-xl border border-[#059669]/25 bg-[#059669]/10 px-3 py-2 text-[13.5px] font-semibold text-[#047857] hover:bg-[#059669]/15 transition"
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span>Admin Panel</span>
            </Link>
          )}
        </nav>

        {/* User Footer */}
        <div className="border-t border-black/[0.06] p-3">
          <div className="flex items-center justify-between gap-2 px-2 py-1">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{user?.full_name}</div>
              <div className="truncate text-xs text-[#808080]">{user?.email}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="rounded-lg p-2 text-[#808080] hover:bg-black/[0.05] hover:text-[#0b0b0b] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-black/[0.06] bg-[#f6f5f3]/85 px-5 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 hover:bg-black/[0.05] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-[#808080]">
              {user?.company_name || 'Velora Workspace'}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard/find-leads"
              className="rounded-xl bg-[#161616] px-3.5 py-2 text-xs font-medium text-white hover:bg-black transition"
            >
              + Find Leads
            </Link>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-8 max-w-[1320px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
