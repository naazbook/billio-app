import { useLocation, useNavigate } from 'react-router-dom';
import { ReceiptText, Users, User, Plus } from 'lucide-react';
import { triggerFeedback } from '@/lib/feedback';

interface FloatingDockProps {
  mode: 'admin' | 'buyer';
  pendingCount?: number;
  className?: string;
}

export function FloatingDock({ mode, pendingCount = 0, className = '' }: FloatingDockProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const items =
    mode === 'admin'
      ? [
          { label: 'Feed', to: '/admin', icon: ReceiptText, active: pathname === '/admin' || pathname === '/', badge: 0 },
          { label: 'Buyers', to: '/admin/buyers', icon: Users, active: pathname.startsWith('/admin/buyers'), badge: pendingCount },
          { label: 'Me', to: '/profile', icon: User, active: pathname.startsWith('/profile'), badge: 0 },
        ]
      : [
          { label: 'Receipts', to: '/buyer', icon: ReceiptText, active: pathname === '/buyer' || pathname === '/', badge: 0 },
          { label: 'Me', to: '/profile', icon: User, active: pathname.startsWith('/profile'), badge: 0 },
        ];

  return (
    <div className={`pointer-events-none fixed inset-x-0 bottom-4 z-40 flex items-center justify-center gap-3 px-4 safe-bottom ${className}`}>
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#09090B] p-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.42)] ring-1 ring-white/15"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const showDot = item.badge > 0;
          return (
            <button
              key={item.to}
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                navigate(item.to);
              }}
              aria-label={showDot ? `${item.label}, ${item.badge} pending` : item.label}
              data-nav-active={item.active ? 'true' : undefined}
              className={`press-tactile relative flex min-h-[40px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                item.active
                  ? 'bg-white text-[#09090B] shadow-sm'
                  : 'text-zinc-300 hover:text-white'
              }`}
              aria-current={item.active ? 'page' : undefined}
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>{item.label}</span>
              {showDot && (
                <span
                  className="absolute right-2 top-2 h-2 w-2 animate-pulse rounded-full bg-[#F59E0B] ring-2 ring-[#09090B]"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </nav>

      {mode === 'admin' && (
        <button
          type="button"
          onClick={() => {
            triggerFeedback('tap');
            navigate('/admin/scan');
          }}
          aria-label="Scan and dispatch receipt"
          className="press-tactile pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#09090B] text-[#D1FADF] shadow-[0_14px_40px_rgba(0,0,0,0.42)] ring-1 ring-[#22C55E]/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <Plus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
