import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Search, MapPin, ChevronRight, ReceiptText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ApkUpdateBanner } from '@/components/ApkUpdateBanner';
import { FloatingDock } from '@/components/FloatingDock';
import { useAuth } from '@/context/AuthContext';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { createReceiptSignedUrl, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { formatRelativeTime } from '@/lib/platform';
import type { BuyerReceiptItem } from '@/types/billio';

export function BuyerHomePage() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const { state: pushState, registerPush } = usePushNotifications(user?.id, (url) => navigate(url));
  const [receipts, setReceipts] = useState<BuyerReceiptItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const loadFeed = useCallback(async () => {
    if (!isSupabaseConfigured || !user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data: rows } = await supabase
        .from('receipt_recipients')
        .select('id, read_at, receipt:receipts(*)')
        .eq('user_id', user.id)
        .order('id', { ascending: false });

      const mapped = await Promise.all(
        (rows ?? [])
          .filter((r) => Boolean(r.receipt))
          .map(async (r) => {
            const rec = r.receipt as unknown as BuyerReceiptItem;
            const signedUrl = await createReceiptSignedUrl(rec.image_path, 1800);
            return {
              ...rec,
              recipient_row_id: r.id,
              read_at: r.read_at,
              signed_url: signedUrl,
            } satisfies BuyerReceiptItem;
          })
      );

      mapped.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setReceipts(mapped);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return receipts;
    return receipts.filter(
      (r) =>
        r.order_no.toLowerCase().includes(q) ||
        r.amount.toLowerCase().includes(q) ||
        r.summary_text.toLowerCase().includes(q)
    );
  }, [receipts, query]);

  const unreadCount = receipts.filter((r) => !r.read_at).length;

  return (
    <div className="transition-dissolve flex min-h-screen flex-col bg-white text-[#111111]">
      <ApkUpdateBanner />

      {/* Top Dark Obsidian Rounded Card inside Crisp White Frame */}
      <div className="px-2 pt-2 safe-top">
        <header className="obsidian-canvas obsidian-ring rounded-[40px] px-5 pt-5 pb-6 text-white shadow-[0_18px_45px_rgba(0,0,0,0.22)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                <MapPin className="h-3 w-3" strokeWidth={1.5} />
                <span>{profile?.zone || 'General Zone'}</span>
              </div>
              <h1 className="mt-2.5 text-2xl font-semibold tracking-[-0.02em]">
                {profile?.shop_name || profile?.full_name || 'Your Bookstore'}
              </h1>
              <p className="tabular-mono mt-0.5 text-xs text-zinc-400">
                {unreadCount} unread · {receipts.length} total
              </p>
            </div>

            <button
              type="button"
              onClick={() => registerPush()}
              aria-label="Enable notifications"
              className="frosted-btn relative flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Bell className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              {pushState === 'enabled' && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#22C55E] ring-2 ring-[#09090B]" />
              )}
            </button>
          </div>

          {/* Search Input */}
          <div className="relative mt-5">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-500" strokeWidth={1.5} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order #, amount, or books..."
              className="obsidian-ring w-full rounded-full bg-white/[0.06] py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-500 outline-none focus:border-white/35"
            />
          </div>

          {pushState !== 'enabled' && pushState !== 'unsupported' && (
            <button
              type="button"
              onClick={() => registerPush()}
              className="mt-4 flex w-full items-center justify-between rounded-2xl border border-[#22C55E]/25 bg-[#22C55E]/10 px-4 py-2.5 text-left text-xs text-[#22C55E]"
            >
              <span>
                {pushState === 'registering'
                  ? 'Enabling instant receipt alerts...'
                  : 'Turn on push alerts for instant receipts'}
              </span>
              <span className="font-semibold">Enable</span>
            </button>
          )}
        </header>
      </div>

      {/* Subtle Drag Handle Pill below Obsidian Card */}
      <div className="mx-auto mt-3.5 h-1 w-10 rounded-full bg-[#111111]/60" />

      {/* Stark White Lower Receipt List */}
      <main className="flex-1 bg-white px-5 pb-28 pt-5 text-[#111111]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-[-0.02em]">Receipts</h2>
          <span className="tabular-mono text-xs text-zinc-600">
            {filtered.length} {filtered.length === 1 ? 'receipt' : 'receipts'}
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-[#F4F4F5]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl bg-[#F4F4F5] px-6 py-12 text-center">
            <ReceiptText className="mb-3 h-8 w-8 text-zinc-400" strokeWidth={1.5} />
            <p className="text-sm font-medium text-[#111111]">
              {query ? 'No matching receipts' : 'No receipts yet'}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {query ? 'Try another order number or keyword.' : 'New dispatches from your distributor will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((item) => {
              const unread = !item.read_at;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(`/receipt/${item.id}`)}
                  className={`flex w-full items-center gap-3.5 rounded-2xl p-3 text-left transition-transform active:scale-[0.99] ${
                    unread ? 'bg-[#09090B] text-white' : 'bg-[#F4F4F5] text-[#111111]'
                  }`}
                >
                  {item.signed_url ? (
                    <img
                      src={item.signed_url}
                      alt={item.order_no || 'Receipt'}
                      className="h-14 w-12 shrink-0 rounded-xl bg-zinc-200 object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-14 w-12 shrink-0 items-center justify-center rounded-xl ${
                        unread ? 'bg-white/10 text-white' : 'bg-zinc-200 text-zinc-500'
                      }`}
                    >
                      <ReceiptText className="h-5 w-5" strokeWidth={1.5} />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="tabular-mono flex items-center gap-2 truncate text-sm font-semibold">
                        {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-[#22C55E]" />}
                        {item.order_no ? `#${item.order_no}` : 'Receipt'}
                      </span>
                      <span className="tabular-mono shrink-0 text-sm font-semibold">
                        {item.amount || '—'}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 truncate text-xs ${
                        unread ? 'text-zinc-400' : 'text-zinc-500'
                      }`}
                    >
                      {item.summary_text || 'Tap to view receipt photo'}
                    </p>
                    <p
                      className={`mt-1 text-[11px] ${
                        unread ? 'text-zinc-500' : 'text-zinc-400'
                      }`}
                    >
                      {formatRelativeTime(item.created_at)}
                    </p>
                  </div>

                  <ChevronRight
                    className={`h-4 w-4 shrink-0 ${unread ? 'text-zinc-500' : 'text-zinc-400'}`}
                    strokeWidth={1.5}
                  />
                </button>
              );
            })}
          </div>
        )}
      </main>

      <FloatingDock mode="buyer" />
    </div>
  );
}
