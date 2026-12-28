import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Search, MapPin, ChevronRight, ReceiptText, RefreshCw, WifiOff, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ApkUpdateBanner } from '@/components/ApkUpdateBanner';
import { CoachTip, useCoachTour, type CoachStep } from '@/components/CoachTip';
import { FloatingDock } from '@/components/FloatingDock';
import { ObsidianArcs } from '@/components/ObsidianArcs';
import { useAuth } from '@/context/AuthContext';
import { usePullToRefresh, useSwipeTabs } from '@/hooks/useGestures';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { triggerFeedback } from '@/lib/feedback';
import { loadBuyerFeedCache, saveBuyerFeedCache } from '@/lib/offlineCache';
import { syncBuyerWidgetSnapshot } from '@/lib/widgetBridge';
import { createReceiptSignedUrls, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { formatRelativeTime, padTwo } from '@/lib/platform';
import {
  formatInr,
  parseNumericAmount,
  todayIsoDate,
  updateAppBadge,
  type BuyerReceiptItem,
  type BuyerReceiptStatus,
} from '@/types/billio';

type BuyerFilter = 'all' | 'pending' | 'confirmed' | 'issue';

export function BuyerHomePage() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const { state: pushState, errorMessage: pushError, registerPush } = usePushNotifications(
    user?.id,
    (url) => navigate(url)
  );
  const [receipts, setReceipts] = useState<BuyerReceiptItem[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<BuyerFilter>('all');
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);

  const loadFeed = useCallback(async () => {
    if (!isSupabaseConfigured || !user?.id) {
      setLoading(false);
      return;
    }

    try {
      const { data: rows, error } = await supabase
        .from('receipt_recipients')
        .select('id, read_at, buyer_status, confirmed_at, buyer_note, receipt:receipts(*)')
        .eq('user_id', user.id)
        .order('id', { ascending: false });

      if (error) {
        // Fallback if migration 0006 is not applied yet
        const { data: legacyRows, error: legacyErr } = await supabase
          .from('receipt_recipients')
          .select('id, read_at, receipt:receipts(*)')
          .eq('user_id', user.id)
          .order('id', { ascending: false });
        if (legacyErr) throw legacyErr;

        const validRows = (legacyRows ?? []).filter((r) => Boolean(r.receipt));
        const paths = validRows.map((r) => (r.receipt as unknown as BuyerReceiptItem).image_path);
        const signedMap = await createReceiptSignedUrls(paths, 1800);
        const mapped: BuyerReceiptItem[] = validRows.map((r) => {
          const rec = r.receipt as unknown as BuyerReceiptItem;
          return {
            ...rec,
            recipient_row_id: r.id,
            read_at: r.read_at,
            buyer_status: 'sent',
            confirmed_at: null,
            buyer_note: null,
            signed_url: signedMap.get(rec.image_path) ?? null,
          };
        });
        mapped.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        setReceipts(mapped);
        setOfflineMode(false);
        saveBuyerFeedCache(user.id, mapped);
        const nextUnread = mapped.filter((r) => !r.read_at).length;
        updateAppBadge(nextUnread);
        syncBuyerWidgetSnapshot({
          unreadCount: nextUnread,
          totalCount: mapped.length,
          latestOrder: mapped[0]?.order_no || undefined,
          latestSummary: mapped[0]?.summary_text || undefined,
          latestAmount:
            mapped[0]?.amount ||
            (mapped[0]?.amount_numeric != null ? formatInr(mapped[0].amount_numeric) : undefined),
          latestTimeAgo: mapped[0] ? formatRelativeTime(mapped[0].created_at) : undefined,
          latestThumbUrl: mapped[0]?.signed_url || undefined,
        });
        return;
      }

      const validRows = (rows ?? []).filter((r) => Boolean(r.receipt));
      const paths = validRows.map((r) => (r.receipt as unknown as BuyerReceiptItem).image_path);
      const signedMap = await createReceiptSignedUrls(paths, 1800);

      const mapped: BuyerReceiptItem[] = validRows.map((r) => {
        const rec = r.receipt as unknown as BuyerReceiptItem;
        return {
          ...rec,
          recipient_row_id: r.id,
          read_at: r.read_at,
          buyer_status: (r.buyer_status as BuyerReceiptStatus) || 'sent',
          confirmed_at: r.confirmed_at ?? null,
          buyer_note: r.buyer_note ?? null,
          signed_url: signedMap.get(rec.image_path) ?? null,
        };
      });

      mapped.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setReceipts(mapped);
      setOfflineMode(false);
      saveBuyerFeedCache(user.id, mapped);
      const nextPending = mapped.filter((r) => (r.buyer_status ?? 'sent') === 'sent').length;
      updateAppBadge(nextPending);
      const monthPrefix = todayIsoDate().slice(0, 7);
      const mTotal = mapped.reduce((acc, r) => {
        const d = r.receipt_date || r.created_at.slice(0, 10);
        if (!d.startsWith(monthPrefix)) return acc;
        return acc + (typeof r.amount_numeric === 'number' ? r.amount_numeric : parseNumericAmount(r.amount) ?? 0);
      }, 0);
      syncBuyerWidgetSnapshot({
        unreadCount: nextPending,
        totalCount: mapped.length,
        monthTotalFormatted: formatInr(mTotal, true),
        latestOrder: mapped[0]?.order_no || undefined,
        latestSummary: mapped[0]?.summary_text || undefined,
        latestAmount:
          mapped[0]?.amount ||
          (mapped[0]?.amount_numeric != null ? formatInr(mapped[0].amount_numeric) : undefined),
        latestTimeAgo: mapped[0] ? formatRelativeTime(mapped[0].created_at) : undefined,
        latestThumbUrl: mapped[0]?.signed_url || undefined,
      });
    } catch {
      const cached = loadBuyerFeedCache(user.id);
      if (cached.length > 0) {
        setReceipts(cached);
        setOfflineMode(true);
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const { pullY, refreshing, handlers } = usePullToRefresh(loadFeed);
  const { swipeStyle, swipeHandlers } = useSwipeTabs(undefined, () => navigate('/profile'));

  const { monthTotal, monthCount, pendingConfirmCount, confirmedCount, issueCount } = useMemo(() => {
    const monthPrefix = todayIsoDate().slice(0, 7);
    let mTotal = 0;
    let mCount = 0;
    let pendingC = 0;
    let confC = 0;
    let issC = 0;
    for (const r of receipts) {
      const st = r.buyer_status ?? 'sent';
      if (st === 'confirmed') confC++;
      else if (st === 'issue') issC++;
      else pendingC++;

      const d = r.receipt_date || r.created_at.slice(0, 10);
      if (d.startsWith(monthPrefix)) {
        mCount++;
        mTotal += typeof r.amount_numeric === 'number' ? r.amount_numeric : parseNumericAmount(r.amount) ?? 0;
      }
    }
    return {
      monthTotal: mTotal,
      monthCount: mCount,
      pendingConfirmCount: pendingC,
      confirmedCount: confC,
      issueCount: issC,
    };
  }, [receipts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return receipts.filter((r) => {
      const st = r.buyer_status ?? 'sent';
      if (filter === 'pending' && st !== 'sent') return false;
      if (filter === 'confirmed' && st !== 'confirmed') return false;
      if (filter === 'issue' && st !== 'issue') return false;
      if (!q) return true;
      return (
        r.order_no.toLowerCase().includes(q) ||
        r.amount.toLowerCase().includes(q) ||
        r.summary_text.toLowerCase().includes(q)
      );
    });
  }, [receipts, query, filter]);

  const unreadCount = receipts.filter((r) => !r.read_at).length;

  const buyerTourSteps = useMemo<CoachStep[]>(() => {
    const list: CoachStep[] = [];
    if (receipts.length > 0) {
      list.push(
        {
          id: 'summary',
          title: 'Your month at a glance',
          body: 'Track monthly spend, total bills, and how many dispatches need your confirmation.',
        },
        {
          id: 'confirm-filter',
          title: 'No more buried chats',
          body: 'Tap Needs Confirm to filter only receipts waiting for your check-in.',
        }
      );
    }
    if (pushState !== 'enabled' && pushState !== 'unsupported') {
      list.push({
        id: 'alerts',
        title: 'Never miss a bill',
        body: 'Tap the bell icon to get instant alerts when a new receipt is dispatched.',
      });
    }
    return list;
  }, [receipts.length, pushState]);

  const buyerTour = useCoachTour('buyer', loading ? [] : buyerTourSteps);

  return (
    <div
      {...handlers}
      {...swipeHandlers}
      style={swipeStyle}
      className="transition-dissolve flex min-h-screen flex-col bg-white text-[#111111] lg:mx-auto lg:my-6 lg:min-h-[820px] lg:max-w-lg lg:overflow-hidden lg:rounded-[40px] lg:shadow-2xl"
    >
      <ApkUpdateBanner />

      {/* Top Emerald-Obsidian Rounded Card (Figma U07 Match) */}
      <div className="px-2 pt-2 safe-top">
        <header className="obsidian-emerald-card obsidian-ring relative overflow-hidden rounded-[40px] px-6 pt-5 pb-6 text-white shadow-[0_20px_50px_rgba(0,0,0,0.24)]">
          <ObsidianArcs />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/25 bg-[#22C55E]/10 px-2.5 py-1 text-[11px] font-medium text-[#D1FADF]">
                  <MapPin className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  <span>{profile?.zone || 'General Zone'}</span>
                </span>
                <span className="tabular-mono inline-flex items-center gap-1 rounded-full border border-[#22C55E]/25 bg-[#141417]/80 px-2.5 py-1 text-[10px] font-semibold text-[#4ADE80]">
                  {offlineMode ? (
                    <>
                      <WifiOff className="h-3 w-3" strokeWidth={1.75} />
                      Offline copy
                    </>
                  ) : (
                    <>● Offline ready</>
                  )}
                </span>
              </div>
              <h1 className="mt-2.5 text-2xl font-semibold tracking-[-0.02em]">
                {profile?.shop_name || profile?.full_name || 'Your Bookstore'}
              </h1>
              <p className="tabular-mono mt-1 text-xs text-zinc-400">
                {padTwo(unreadCount)} unread · {padTwo(pendingConfirmCount)} to confirm
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                registerPush();
              }}
              aria-label="Enable notifications"
              className="frosted-btn relative flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Bell className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              {pushState === 'enabled' && (
                <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#22C55E] ring-2 ring-[#0B120F]" />
              )}
            </button>
          </div>

          {/* Buyer Monthly Spend Summary Pulse */}
          <div className="relative z-10 mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-3 text-center">
            <div>
              <p className="tabular-mono text-[10px] uppercase tracking-wider text-zinc-400">This Mo</p>
              <p className="tabular-mono mt-0.5 text-base font-semibold text-[#4ADE80]">
                {formatInr(monthTotal, true)}
              </p>
            </div>
            <div className="border-x border-white/10">
              <p className="tabular-mono text-[10px] uppercase tracking-wider text-zinc-400">Bills</p>
              <p className="tabular-mono mt-0.5 text-base font-semibold text-white">
                {padTwo(monthCount)}
              </p>
            </div>
            <div>
              <p className="tabular-mono text-[10px] uppercase tracking-wider text-zinc-400">Confirm</p>
              <p className={`tabular-mono mt-0.5 text-base font-semibold ${pendingConfirmCount > 0 ? 'text-[#FCD34D]' : 'text-[#4ADE80]'}`}>
                {padTwo(pendingConfirmCount)}
              </p>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative z-10 mt-5">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400" strokeWidth={1.5} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order #, ₹ amount, or books..."
              className="obsidian-ring w-full rounded-full bg-white/[0.06] py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-400 outline-none focus:border-white/35"
            />
          </div>

          {pushState !== 'enabled' && pushState !== 'unsupported' && (
            <button
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                registerPush();
              }}
              className="press-tactile relative z-10 mt-4 flex w-full items-center justify-between rounded-2xl border border-[#22C55E]/25 bg-[#22C55E]/10 px-4 py-2.5 text-left text-xs text-[#D1FADF]"
            >
              <span>
                {pushState === 'registering'
                  ? 'Enabling instant receipt alerts...'
                  : 'Turn on push alerts for instant receipts'}
              </span>
              <span className="font-semibold text-[#4ADE80]">Enable</span>
            </button>
          )}
          {pushError && (
            <p className="relative z-10 mt-2 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3 py-2 text-[11px] text-[#F59E0B]">
              {pushError}
            </p>
          )}
        </header>
      </div>

      {/* Subtle Drag Handle + Pull-to-Refresh Indicator */}
      <div className="flex flex-col items-center pt-3.5">
        <div className="h-1 w-10 rounded-full bg-[#111111]/60" />
        {(pullY > 12 || refreshing) && (
          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-zinc-600">
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={1.75} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : pullY >= 62 ? 'Release to refresh' : 'Pull to refresh'}</span>
          </div>
        )}
      </div>

      {/* Stark White Lower Receipt List */}
      <main
        style={{
          transform: pullY > 0 ? `translate3d(0, ${Math.min(40, pullY * 0.5)}px, 0)` : undefined,
          transition: pullY === 0 ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
        }}
        className="flex-1 bg-white px-5 pb-28 pt-4 text-[#111111]"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-[-0.02em]">Your Receipts</h2>
          <span className="tabular-mono text-xs text-zinc-600">
            {filtered.length} {filtered.length === 1 ? 'receipt' : 'receipts'}
          </span>
        </div>

        {/* Status Filter Chips */}
        <div className="mb-3.5 flex flex-wrap gap-1.5">
          {([
            { id: 'all', label: 'All' },
            { id: 'pending', label: `Needs Confirm (${pendingConfirmCount})` },
            { id: 'confirmed', label: `Confirmed (${confirmedCount})` },
            ...(issueCount > 0 ? [{ id: 'issue', label: `Issues (${issueCount})` }] : []),
          ] as Array<{ id: BuyerFilter; label: string }>).map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  triggerFeedback('tap');
                  setFilter(chip.id);
                }}
                className={`press-tactile rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${
                  active
                    ? chip.id === 'pending'
                      ? 'bg-[#F59E0B] text-[#09090B]'
                      : chip.id === 'issue'
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-[#09090B] text-white'
                    : chip.id === 'pending' && pendingConfirmCount > 0
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : chip.id === 'issue'
                        ? 'bg-[#FEE2E2] text-[#B91C1C]'
                        : 'bg-[#F4F4F5] text-zinc-700'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-[74px] animate-pulse rounded-3xl bg-[#F4F4F5]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl bg-[#F4F4F5] px-6 py-12 text-center">
            <ReceiptText className="mb-3 h-8 w-8 text-zinc-500" strokeWidth={1.5} aria-hidden="true" />
            <p className="text-sm font-medium text-[#111111]">
              {query || filter !== 'all' ? 'No matching receipts' : 'No receipts yet'}
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              {query || filter !== 'all'
                ? 'Try clearing your search or switching filters.'
                : 'New dispatches from your distributor will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((item) => {
              const unread = !item.read_at;
              const st = item.buyer_status ?? 'sent';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerFeedback('tap');
                    navigate(`/receipt/${item.id}`);
                  }}
                  className={`receipt-row-cv press-tactile flex w-full items-center gap-3.5 rounded-3xl p-3 text-left ${
                    unread ? 'bg-[#09090B] text-white shadow-[0_10px_28px_rgba(0,0,0,0.16)]' : 'bg-[#F4F4F5] text-[#111111]'
                  }`}
                >
                  {item.signed_url ? (
                    <img
                      src={item.signed_url}
                      alt={item.order_no || 'Receipt'}
                      loading="lazy"
                      decoding="async"
                      className="h-12 w-11 shrink-0 rounded-2xl bg-zinc-200 object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-12 w-11 shrink-0 items-center justify-center rounded-2xl ${
                        unread ? 'bg-white/10 text-white' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      <ReceiptText className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="tabular-mono flex items-center gap-2 truncate text-sm font-semibold">
                        {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-[#22C55E]" />}
                        {item.order_no ? `#${item.order_no}` : 'Receipt'}
                      </span>
                      <span
                        className={`tabular-mono shrink-0 text-sm font-semibold ${
                          unread ? 'text-[#4ADE80]' : 'text-[#111111]'
                        }`}
                      >
                        {item.amount || (item.amount_numeric != null ? formatInr(item.amount_numeric) : '—')}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 truncate text-xs ${
                        unread ? 'text-zinc-300' : 'text-zinc-600'
                      }`}
                    >
                      {item.summary_text || 'Tap to view receipt photo'}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                      <span className={unread ? 'text-zinc-400' : 'text-zinc-600'}>
                        {formatRelativeTime(item.created_at)}
                      </span>
                      {st === 'confirmed' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-semibold text-[#15803D]">
                          <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={2.2} />
                          Confirmed
                        </span>
                      ) : st === 'issue' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[10px] font-semibold text-[#B91C1C]">
                          <AlertTriangle className="h-2.5 w-2.5" strokeWidth={2.2} />
                          Issue
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            unread
                              ? 'bg-[#F59E0B]/20 text-[#FCD34D]'
                              : 'bg-[#FEF3C7] text-[#92400E]'
                          }`}
                        >
                          <Clock className="h-2.5 w-2.5" strokeWidth={2.2} />
                          Confirm
                        </span>
                      )}
                    </div>
                  </div>

                  <ChevronRight
                    className={`h-4 w-4 shrink-0 ${unread ? 'text-zinc-500' : 'text-zinc-400'}`}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        )}
      </main>

      <CoachTip
        step={buyerTour.currentStep}
        stepNumber={buyerTour.stepNumber}
        totalSteps={buyerTour.totalSteps}
        isLast={buyerTour.isLast}
        onNext={buyerTour.next}
        onSkip={buyerTour.skip}
      />

      <FloatingDock mode="buyer" />
    </div>
  );
}
