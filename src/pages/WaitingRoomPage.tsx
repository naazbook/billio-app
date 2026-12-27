import { useEffect, useState } from 'react';
import { Clock, MessageCircle, RefreshCw, LogOut, ShieldAlert, ArrowLeft } from 'lucide-react';
import { BillioLogo } from '@/components/BillioLogo';
import { useAuth } from '@/context/AuthContext';
import { WHATSAPP_NUMBER } from '@/types/billio';

interface WaitingRoomPageProps {
  onEditProfile?: () => void;
}

const WAITING_TIPS = [
  'Tip: Enable push alerts once approved to hear new dispatches instantly.',
  'Tip: Receipts stay cached for offline viewing even in weak signal areas.',
  'Tip: You can share any receipt directly to WhatsApp or your accountant.',
];

export function WaitingRoomPage({ onEditProfile }: WaitingRoomPageProps) {
  const { profile, refreshProfile, signOut } = useAuth();
  const [checking, setChecking] = useState(false);
  const [tipIdx, setTipIdx] = useState(0);
  const [statusNote, setStatusNote] = useState<{ text: string; tone: 'neutral' | 'ok' | 'error' } | null>(null);
  const isBlocked = profile?.status === 'blocked';

  useEffect(() => {
    if (isBlocked) return;
    const timer = setInterval(() => {
      setTipIdx((i) => (i + 1) % WAITING_TIPS.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isBlocked]);

  const handleCheckStatus = async () => {
    setChecking(true);
    setStatusNote(null);
    const { profile: latest, error } = await refreshProfile();
    setChecking(false);

    if (error) {
      setStatusNote({ text: `Could not check status: ${error}`, tone: 'error' });
    } else if (latest?.role === 'admin') {
      setStatusNote({ text: 'Admin role detected! Redirecting...', tone: 'ok' });
    } else if (latest?.status === 'approved') {
      setStatusNote({ text: 'Approved! Opening Billio...', tone: 'ok' });
    } else if (latest?.status === 'blocked') {
      setStatusNote({ text: 'Your account is currently blocked.', tone: 'error' });
    } else {
      setStatusNote({ text: 'Still pending approval. Please check again shortly.', tone: 'neutral' });
    }
  };

  const message = encodeURIComponent(
    `Hi! I just signed up on Billio.\nName: ${profile?.full_name || '-'}\nShop: ${profile?.shop_name || '-'}\nZone: ${profile?.zone || '-'}\nPlease approve my account.`
  );
  const whatsappUrl = WHATSAPP_NUMBER
    ? `https://wa.me/${WHATSAPP_NUMBER.replace(/[^\d]/g, '')}?text=${message}`
    : `https://wa.me/?text=${message}`;

  return (
    <div className="obsidian-canvas transition-dissolve flex min-h-screen flex-col justify-between text-white">
      <div className="px-5 pt-4 safe-top">
        {onEditProfile && (
          <button
            type="button"
            onClick={onEditProfile}
            className="frosted-btn inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-white"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            Edit Shop Details
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <BillioLogo size={68} className="mb-6" />

        <div
          className={`mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium ${
            isBlocked
              ? 'bg-[#EF4444]/15 text-[#EF4444] ring-1 ring-[#EF4444]/30'
              : 'bg-[#F59E0B]/15 text-[#F59E0B] ring-1 ring-[#F59E0B]/30'
          }`}
        >
          {isBlocked ? (
            <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />
          ) : (
            <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
          )}
          <span>{isBlocked ? 'Account Blocked' : 'Pending Approval'}</span>
        </div>

        <h1 className="text-2xl font-semibold tracking-[-0.02em]">
          {isBlocked ? 'Access Restricted' : 'Almost there'}
        </h1>
        <p className="mt-2 max-w-xs text-sm text-zinc-400">
          {isBlocked
            ? 'Your account has been paused by the distributor. Reach out on WhatsApp if this is a mistake.'
            : 'The distributor will approve your bookstore shortly. As soon as approved, receipts will unlock automatically.'}
        </p>

        <div className="obsidian-ring mt-6 w-full max-w-xs rounded-2xl bg-[#141417]/80 p-4 text-left text-xs">
          <div className="flex justify-between py-1">
            <span className="text-zinc-500">Shop</span>
            <span className="font-medium text-white">{profile?.shop_name || '—'}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-zinc-500">Zone</span>
            <span className="tabular-mono text-zinc-200">{profile?.zone || '—'}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-zinc-400">Email</span>
            <span className="truncate pl-4 text-zinc-200">{profile?.email || '—'}</span>
          </div>
        </div>

        {!isBlocked && (
          <p className="transition-dissolve mt-4 max-w-xs text-[11px] text-[#D1FADF]/80" key={tipIdx}>
            {WAITING_TIPS[tipIdx]}
          </p>
        )}
      </div>

      <div className="rounded-t-[32px] bg-white px-6 pb-8 pt-6 text-[#111111] safe-bottom">
        <div className="mx-auto max-w-sm space-y-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#09090B] px-5 py-4 text-sm font-semibold text-white transition-transform active:scale-[0.98]"
          >
            <MessageCircle className="h-4 w-4 text-[#22C55E]" strokeWidth={1.75} />
            Message Distributor on WhatsApp
          </a>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={checking}
              onClick={handleCheckStatus}
              className="flex items-center justify-center gap-2 rounded-2xl bg-[#F4F4F5] px-4 py-3 text-xs font-medium text-[#111111] hover:bg-zinc-200 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              {checking ? 'Checking...' : 'Check Status'}
            </button>
            <button
              type="button"
              onClick={() => signOut()}
              className="flex items-center justify-center gap-2 rounded-2xl bg-[#F4F4F5] px-4 py-3 text-xs font-medium text-zinc-600 hover:bg-zinc-200"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
              Sign Out
            </button>
          </div>
          {statusNote && (
            <p
              className={`rounded-xl px-3 py-2 text-center text-xs font-medium ${
                statusNote.tone === 'ok'
                  ? 'bg-[#22C55E]/15 text-[#15803D]'
                  : statusNote.tone === 'error'
                    ? 'bg-[#EF4444]/10 text-[#DC2626]'
                    : 'bg-[#F4F4F5] text-zinc-600'
              }`}
            >
              {statusNote.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
