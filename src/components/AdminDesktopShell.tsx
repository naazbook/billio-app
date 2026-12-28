import React from 'react';
import { ReceiptText, Users, User, Plus, ScanLine } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BillioLogo } from '@/components/BillioLogo';
import { useAuth } from '@/context/AuthContext';
import { triggerFeedback } from '@/lib/feedback';

interface AdminDesktopShellProps {
  children: React.ReactNode;
  pendingCount?: number;
}

/**
 * Dedicated Admin-only Desktop layout shell (lg: 1024px+ only).
 * Mobile layout stays 100% unchanged and renders children directly.
 */
export function AdminDesktopShell({ children, pendingCount = 0 }: AdminDesktopShellProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { profile } = useAuth();

  const initials = (profile?.shop_name || profile?.full_name || 'BA')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navItems = [
    { label: 'Dispatches', to: '/admin', icon: ReceiptText, active: pathname === '/admin' || pathname.startsWith('/receipt/') },
    { label: 'Scan & Dispatch', to: '/admin/scan', icon: ScanLine, active: pathname.startsWith('/admin/scan') },
    { label: 'Buyers & Zones', to: '/admin/buyers', icon: Users, active: pathname.startsWith('/admin/buyers'), badge: pendingCount },
    { label: 'Settings', to: '/profile', icon: User, active: pathname.startsWith('/profile') },
  ];

  return (
    <div className="lg:flex lg:min-h-screen lg:bg-[#F4F4F5]">
      {/* Persistent Desktop Admin Sidebar (hidden below lg:) */}
      <aside
        aria-label="Admin sidebar navigation"
        className="obsidian-emerald-card hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[248px] lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-white/10 lg:px-4 lg:py-5 lg:text-white"
      >
        <div>
          <button
            type="button"
            onClick={() => {
              triggerFeedback('tap');
              navigate('/admin');
            }}
            className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-white/5"
          >
            <BillioLogo size={34} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-[-0.02em] text-white">
                Billio
              </p>
              <p className="tabular-mono text-[10px] uppercase tracking-[0.14em] text-[#4ADE80]">
                Admin Desk
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerFeedback('tap');
              navigate('/admin/scan');
            }}
            className="press-tactile mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D1FADF] px-4 py-3 text-xs font-semibold text-[#09090B] shadow-[0_8px_24px_rgba(34,197,94,0.18)]"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            New Dispatch
          </button>

          <nav className="mt-6 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => {
                    triggerFeedback('tap');
                    navigate(item.to);
                  }}
                  aria-current={item.active ? 'page' : undefined}
                  data-nav-active={item.active ? 'true' : undefined}
                  className={`press-tactile flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                    item.active
                      ? 'bg-white text-[#09090B] shadow-sm'
                      : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
                    {item.label}
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="tabular-mono flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F59E0B] px-1.5 text-[10px] font-bold text-[#09090B]">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              triggerFeedback('tap');
              navigate('/profile');
            }}
            className="obsidian-ring flex w-full items-center gap-3 rounded-2xl bg-white/[0.04] p-2.5 text-left transition-colors hover:bg-white/[0.09]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1C2F27] text-xs font-semibold text-[#D1FADF] ring-1 ring-white/15">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {profile?.shop_name || profile?.full_name || 'Admin'}
              </p>
              <p className="truncate text-[10px] text-zinc-400">{profile?.email}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerFeedback('tap');
              navigate('/about');
            }}
            className="w-full px-2 py-1 text-center text-[11px] text-zinc-400 transition-colors hover:text-[#D1FADF]"
          >
            Built by Arif · Updates
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
