import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  AlignJustify,
  UserCheck,
  CheckCheck,
  ChevronRight,
  ReceiptText,
  RefreshCw,
  Search,
  Download,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ApkUpdateBanner } from '@/components/ApkUpdateBanner';
import { FloatingDock } from '@/components/FloatingDock';
import { ObsidianArcs } from '@/components/ObsidianArcs';
import { useAuth } from '@/context/AuthContext';
import { usePullToRefresh } from '@/hooks/useGestures';
import { createReceiptSignedUrls, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { formatRelativeTime, padTwo, triggerHaptic } from '@/lib/platform';
import {
  exportReceiptsCsv,
  formatInr,
  parseNumericAmount,
  todayIsoDate,
  updateAppBadge,
  type AdminReceiptItem,
} from '@/types/billio';

const PAGE_SIZE = 25;

export function AdminHomePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [receipts, setReceipts] = useState<AdminReceiptItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [activeBuyers, setActiveBuyers] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadDashboard = useCallback(async (fetchLimit = PAGE_SIZE) => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    try {
      const [{ data: profiles }, { data: rawReceipts, count }] = await Promise.all([
        supabase.from('profiles').select('id, status, role, zone, shop_name, full_name'),
        supabase
          .from('receipts')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false })
          .limit(fetchLimit),
      ]);

      const buyers = (profiles ?? []).filter((p) => p.role === 'buyer');
      const approved = buyers.filter((b) => b.status === 'approved');
      const pending = buyers.filter((b) => b.status === 'pending');
      const zoneByUser = new Map<string, string>();
      const shopByUser = new Map<string, string>();
      for (const b of buyers) {
        if (b.zone) zoneByUser.set(b.id, b.zone);
        const label = b.shop_name || b.full_name;
        if (label) shopByUser.set(b.id, label);
      }

      setActiveBuyers(approved.length);
      setPendingCount(pending.length);
      setTotalCount(count ?? (rawReceipts ?? []).length);
      updateAppBadge(pending.length);

      const receiptRows = rawReceipts ?? [];
      const receiptIds = receiptRows.map((r) => r.id);
      const recipientsByReceipt = new Map<string, Array<{ user_id: string; read_at: string | null }>>();

      if (receiptIds.length > 0) {
        const { data: recs } = await supabase
          .from('receipt_recipients')
          .select('receipt_id, user_id, read_at')
          .in('receipt_id', receiptIds);

        for (const r of recs ?? []) {
          const list = recipientsByReceipt.get(r.receipt_id) ?? [];
          list.push({ user_id: r.user_id, read_at: r.read_at });
          recipientsByReceipt.set(r.receipt_id, list);
        }
      }

      // Single batch signed-URL call mapped safely by path
      const signedMap = await createReceiptSignedUrls(
        receiptRows.map((r) => r.image_path),
        1800
      );

      const enriched: AdminReceiptItem[] = receiptRows.map((r) => {
        const list = recipientsByReceipt.get(r.id) ?? [];
        const seen = list.filter((item) => Boolean(item.read_at)).length;
        const rZones = Array.from(
          new Set(list.map((item) => zoneByUser.get(item.user_id)).filter(Boolean) as string[])
        );
        const rShops = Array.from(
          new Set(list.map((item) => shopByUser.get(item.user_id)).filter(Boolean) as string[])
        );
        return {
          ...r,
          total_recipients: list.length,
          seen_count: seen,
          zones: rZones,
          shop_names: rShops,
          signed_url: signedMap.get(r.image_path) ?? null,
        };
      });

      setReceipts(enriched);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(limit);
  }, [loadDashboard, limit]);

  const handleRefresh = useCallback(async () => {
    await loadDashboard(limit);
  }, [loadDashboard, limit]);

  const { pullY, refreshing, handlers } = usePullToRefresh(handleRefresh);

  const availableZones = useMemo(() => {
    const set = new Set<string>();
    for (const r of receipts) {
      for (const z of r.zones) set.add(z);
    }
    return Array.from(set).sort();
  }, [receipts]);

  const unseenReceiptsCount = useMemo(
    () => receipts.filter((r) => r.total_recipients > 0 && r.seen_count < r.total_recipients).length,
    [receipts]
  );

  const { todayTotal, monthTotal } = useMemo(() => {
    const today = todayIsoDate();
    const monthPrefix = today.slice(0, 7);
    let tSum = 0;
    let mSum = 0;
    for (const r of receipts) {
      const dateStr = r.receipt_date || r.created_at.slice(0, 10);
      const val =
        typeof r.amount_numeric === 'number'
          ? r.amount_numeric
          : parseNumericAmount(r.amount) ?? 0;
      if (dateStr === today) tSum += val;
      if (dateStr.startsWith(monthPrefix)) mSum += val;
    }
    return { todayTotal: tSum, monthTotal: mSum };
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receipts.filter((r) => {
      if (zoneFilter === 'unseen') {
        if (!(r.total_recipients > 0 && r.seen_count < r.total_recipients)) return false;
      } else if (zoneFilter !== 'all') {
        if (!r.zones.includes(zoneFilter)) return false;
      }

      if (!q) return true;
      return (
        r.order_no.toLowerCase().includes(q) ||
        r.amount.toLowerCase().includes(q) ||
        r.summary_text.toLowerCase().includes(q) ||
        r.shop_names.some((s) => s.toLowerCase().includes(q)) ||
        r.zones.some((z) => z.toLowerCase().includes(q))
      );
    });
  }, [receipts, zoneFilter, searchQuery]);

  const hasMore = receipts.length < totalCount;
  const remainingCount = Math.max(0, totalCount - receipts.length);

  const initials = (profile?.shop_name || profile?.full_name || 'BA')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      {...handlers}
      className="transition-dissolve flex min-h-screen flex-col bg-white text-[#111111]"
    >
      <ApkUpdateBanner />

      {/* Top Emerald-Obsidian Rounded Card (Figma U01 Match) */}
      <div className="px-2 pt-2 safe-top">
        <header className="obsidian-emerald-card obsidian-ring relative overflow-hidden rounded-[40px] px-6 pt-5 pb-7 text-white shadow-[0_20px_50px_rgba(0,0,0,0.24)]">
          <ObsidianArcs />

          <div className="relative z-10 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                navigate('/profile');
              }}
              aria-label="Open profile"
              className="press-tactile flex h-11 w-11 items-center justify-center rounded-full bg-[#1C2F27] text-xs font-semibold tracking-wide text-[#D1FADF] ring-1 ring-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              {initials}
            </button>

            <h1 className="truncate px-3 text-base font-medium tracking-[-0.02em] text-zinc-100">
              {profile?.shop_name || 'Billio Admin'}
            </h1>

            <button
              type="button"
              disabled={filteredReceipts.length === 0}
              onClick={() => {
                triggerHaptic(8);
                exportReceiptsCsv(filteredReceipts);
              }}
              aria-label="Export dispatches CSV"
              className="frosted-btn inline-flex h-10 items-center gap-1.5 rounded-full border border-[#22C55E]/35 bg-[#141417]/80 px-3 text-[11px] font-semibold text-[#D1FADF] disabled:opacity-40"
            >
              <span className="tabular-mono">CSV</span>
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {/* Open Borderless Tabular KPIs (Sent | Today ₹ | Buyers) */}
          <div className="relative z-10 mt-6">
            <p className="tabular-mono text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400">
              Dispatch Overview · INR
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div>
                <p className="tabular-mono text-[34px] font-light leading-none tracking-[-0.03em] text-white">
                  {padTwo(totalCount || receipts.length)}
                </p>
                <p className="mt-2 text-xs text-zinc-400">Sent</p>
              </div>
              <div>
                <p className="tabular-mono text-[26px] font-light leading-tight tracking-[-0.03em] text-[#4ADE80]">
                  {formatInr(todayTotal, true)}
                </p>
                <p className="mt-1.5 text-xs text-zinc-400">Today</p>
              </div>
              <div>
                <p className="tabular-mono text-[34px] font-light leading-none tracking-[-0.03em] text-white">
                  {padTwo(activeBuyers)}
                </p>
                <p className="mt-2 text-xs text-zinc-400">Buyers</p>
              </div>
            </div>
            <div className="mt-6 h-px w-full bg-white/10" />
          </div>

          {/* Quick Action Cluster */}
          <div className="relative z-10 mt-5 flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                navigate('/admin/scan');
              }}
              className="press-tactile flex flex-col items-center gap-2 focus-visible:outline-none"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#D1FADF] text-[#09090B] shadow-[0_8px_24px_rgba(34,197,94,0.18)]">
                <Plus className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />
              </span>
              <span className="text-xs font-medium text-zinc-200">Scan</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                navigate('/admin/buyers?tab=zones');
              }}
              className="press-tactile flex flex-col items-center gap-2 focus-visible:outline-none"
            >
              <span className="frosted-btn flex h-16 w-16 items-center justify-center rounded-full text-zinc-100">
                <AlignJustify className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="text-xs font-medium text-zinc-300">Zones</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                navigate('/admin/buyers?tab=pending');
              }}
              className="press-tactile relative flex flex-col items-center gap-2 focus-visible:outline-none"
            >
              <span className="frosted-btn flex h-16 w-16 items-center justify-center rounded-full text-zinc-100">
                <UserCheck className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
              </span>
              {pendingCount > 0 && (
                <span className="tabular-mono absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F59E0B] px-1 text-[10px] font-bold text-[#09090B] ring-2 ring-[#0B120F]">
                  {pendingCount}
                </span>
              )}
              <span className="text-xs font-medium text-zinc-300">Requests</span>
            </button>
          </div>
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

      {/* Stark White Lower Receipt Sheet */}
      <main
        style={{
          transform: pullY > 0 ? `translate3d(0, ${Math.min(40, pullY * 0.5)}px, 0)` : undefined,
          transition: pullY === 0 ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
        }}
        className="flex-1 bg-white px-5 pb-28 pt-4 text-[#111111]"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-[-0.02em]">Recent Dispatches</h2>
          <span className="tabular-mono text-xs font-medium text-[#15803D]">
            {formatInr(monthTotal, true)} this mo
          </span>
        </div>

        {/* Search Input */}
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" strokeWidth={1.75} aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order #, ₹ amount, shop..."
            className="w-full rounded-full bg-[#F4F4F5] py-2.5 pl-10 pr-4 text-xs text-[#111111] placeholder-zinc-500 outline-none ring-1 ring-transparent focus:ring-[#09090B]/20"
          />
        </div>

        {/* Filter Chips */}
        <div className="mb-3.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setZoneFilter('all')}
            className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${
              zoneFilter === 'all' ? 'bg-[#09090B] text-white' : 'bg-[#F4F4F5] text-zinc-700'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setZoneFilter('unseen')}
            className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${
              zoneFilter === 'unseen'
                ? 'bg-[#F59E0B] text-[#09090B]'
                : 'bg-[#FEF3C7] text-[#92400E]'
            }`}
          >
            Unseen ({unseenReceiptsCount})
          </button>
          {availableZones.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZoneFilter(z)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${
                zoneFilter === z ? 'bg-[#09090B] text-white' : 'bg-[#F4F4F5] text-zinc-700'
              }`}
            >
              {z}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-[74px] animate-pulse rounded-3xl bg-[#F4F4F5]" />
            ))}
          </div>
        ) : filteredReceipts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl bg-[#F4F4F5] px-6 py-12 text-center">
            <ReceiptText className="mb-3 h-8 w-8 text-zinc-500" strokeWidth={1.5} aria-hidden="true" />
            <p className="text-sm font-medium text-[#111111]">
              {searchQuery || zoneFilter !== 'all' ? 'No matching dispatches' : 'No receipts dispatched yet'}
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              {searchQuery || zoneFilter !== 'all'
                ? 'Try clearing your search or switching zone filters.'
                : 'Tap Scan to snap a receipt, extract order details, and notify buyers.'}
            </p>
            {!searchQuery && zoneFilter === 'all' && (
              <button
                type="button"
                onClick={() => navigate('/admin/scan')}
                className="press-tactile mt-4 rounded-full bg-[#09090B] px-5 py-2.5 text-xs font-semibold text-white"
              >
                Scan First Receipt
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredReceipts.map((item, idx) => {
              const featured = idx === 0 && !searchQuery && zoneFilter === 'all';
              const allSeen = item.total_recipients > 0 && item.seen_count === item.total_recipients;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    navigate(`/receipt/${item.id}`);
                  }}
                  className={`receipt-row-cv press-tactile flex w-full items-center gap-3.5 rounded-3xl p-3 text-left ${
                    featured ? 'bg-[#09090B] text-white shadow-[0_10px_28px_rgba(0,0,0,0.16)]' : 'bg-[#F4F4F5] text-[#111111]'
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
                        featured ? 'bg-white/10 text-zinc-200' : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      <ReceiptText className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="tabular-mono truncate text-sm font-semibold">
                        {item.order_no ? `#${item.order_no}` : 'Receipt'}
                      </span>
                      <span
                        className={`tabular-mono shrink-0 text-sm font-semibold ${
                          featured ? 'text-[#4ADE80]' : 'text-[#111111]'
                        }`}
                      >
                        {item.amount || (item.amount_numeric != null ? formatInr(item.amount_numeric) : '—')}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 truncate text-xs ${
                        featured ? 'text-zinc-300' : 'text-zinc-600'
                      }`}
                    >
                      {item.summary_text || 'Book dispatch receipt'}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                      <span className={featured ? 'text-zinc-400' : 'text-zinc-600'}>
                        {item.zones.length > 0 ? item.zones.join(', ') : 'Direct'} · {formatRelativeTime(item.created_at)}
                      </span>
                      <span
                        className={`tabular-mono inline-flex shrink-0 items-center gap-1 font-medium ${
                          featured
                            ? allSeen
                              ? 'text-[#4ADE80]'
                              : 'text-zinc-300'
                            : allSeen
                              ? 'text-[#15803D]'
                              : 'text-[#B45309]'
                        }`}
                      >
                        <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        {item.seen_count}/{item.total_recipients} Seen
                      </span>
                    </div>
                  </div>

                  <ChevronRight
                    className={`h-4 w-4 shrink-0 ${featured ? 'text-zinc-500' : 'text-zinc-400'}`}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </button>
              );
            })}

            {hasMore && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => {
                  setLoadingMore(true);
                  setLimit((l) => l + PAGE_SIZE);
                }}
                className="press-tactile mt-2 flex w-full items-center justify-center rounded-full bg-[#F4F4F5] px-5 py-3 text-xs font-semibold text-[#111111] disabled:opacity-60"
              >
                {loadingMore ? 'Loading more...' : `Load more (${remainingCount} remaining)`}
              </button>
            )}
          </div>
        )}
      </main>

      <FloatingDock mode="admin" />
    </div>
  );
}
