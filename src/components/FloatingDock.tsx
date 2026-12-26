import { useLocation, useNavigate } from 'react-router-dom';
import { ReceiptText, Users, User, Plus } from 'lucide-react';

interface FloatingDockProps {
  mode: 'admin' | 'buyer';
}

export function FloatingDock({ mode }: FloatingDockProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const items =
    mode === 'admin'
      ? [
          { label: 'Feed', to: '/admin', icon: ReceiptText, active: pathname === '/admin' || pathname === '/' },
          { label: 'Buyers', to: '/admin/buyers', icon: Users, active: pathname.startsWith('/admin/buyers') },
          { label: 'Profile', to: '/profile', icon: User, active: pathname.startsWith('/profile') },
        ]
      : [
          { label: 'Feed', to: '/buyer', icon: ReceiptText, active: pathname === '/buyer' || pathname === '/' },
          { label: 'Profile', to: '/profile', icon: User, active: pathname.startsWith('/profile') },
        ];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex items-center justify-center gap-3 px-4 safe-bottom">
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto flex items-center gap-1 rounded-full bg-[#09090B] p-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.45)] ring-1 ring-white/15"
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.to}
              type="button"
              onClick={() => navigate(item.to)}
              className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition-all ${
                item.active
                  ? 'bg-white text-[#09090B] shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
              aria-current={item.active ? 'page' : undefined}
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {mode === 'admin' && (
        <button
          type="button"
          onClick={() => navigate('/admin/scan')}
          aria-label="Scan and dispatch receipt"
          className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#09090B] text-white shadow-[0_14px_40px_rgba(0,0,0,0.45)] ring-1 ring-white/20 transition-transform active:scale-95"
        >
          <Plus className="h-5 w-5" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}
