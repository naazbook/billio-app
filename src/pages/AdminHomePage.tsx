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
  ExternalLink,
  MessageCircle,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AdminDesktopShell } from '@/components/AdminDesktopShell';
import { ApkUpdateBanner } from '@/components/ApkUpdateBanner';
import { CoachTip, useCoachTour, type CoachStep } from '@/components/CoachTip';
import { FloatingDock } from '@/components/FloatingDock';
import { ObsidianArcs } from '@/components/ObsidianArcs';
import { useAuth } from '@/context/AuthContext';
import { usePullToRefresh, useSwipeTabs } from '@/hooks/useGestures';
import { triggerFeedback } from '@/lib/feedback';
import { createReceiptSignedUrls, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { syncAdminWidgetSnapshot } from '@/lib/widgetBridge';
import { formatRelativeTime, padTwo } from '@/lib/platform';
import {
  buildWhatsAppNudgeUrl,
  exportReceiptsCsv,
  formatInr,
  parseNumericAmount,
  todayIsoDate,
  updateAppBadge,
  type AdminReceiptItem,
  type ReceiptRecipientDetail,
} from '@/types/billio';

interface DashboardStatsRpc {
  total_sent: number;
  today_total: number;
  month_total: number;
  week_count: number;
  prev_week_count: number;
  week_total_recipients: number;
  week_seen_recipients: number;
  active_buyers: number;
  pending_count: number;
}

const PAGE_SIZE = 25;

function ReceiptThumb({
  url,
  alt,
  featured,
}: {
  url?: string | null;
  alt: string;
  featured: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (!url || failed) {
    return (
      <div
        className={`flex h-12 w-11 shrink-0 items-center justify-center rounded-2xl ${
          featured ? 'bg-white/10 text-zinc-200' : 'bg-zinc-200 text-zinc-600'
        }`}
      >
        <ReceiptText className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      className={`relative h-12 w-11 shrink-0 overflow-hidden rounded-2xl ${
        loaded ? '' : featured ? 'shimmer-dark' : 'shimmer-light'
      }`}
    >
      <img
        src={url}
        alt={alt}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}

export function AdminHomePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [receipts, setReceipts] = useState<AdminReceiptItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [activeBuyers, setActiveBuyers] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [dbTodayTotal, setDbTodayTotal] = useState<number | null>(null);
  const [dbMonthTotal, setDbMonthTotal] = useState<number | null>(null);
  const [weekPulse, setWeekPulse] = useState<{ deltaPct: number | null; openRate: number | null } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Desktop master-detail inspector selection
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorRecipients, setInspectorRecipients] = useState<ReceiptRecipientDetail[]>([]);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [buyersMap, setBuyersMap] = useState<
    Map<string, { shop_name: string | null; full_name: string; phone: string | null; zone: string | null }>
  >(new Map());

  const loadDashboard = useCallback(async (fetchLimit = PAGE_SIZE) => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    try {
      setLoadError(null);
      const [
        { data: profiles, error: profErr },
        { data: rawReceipts, count, error: recErr },
        { data: statsData },
      ] = await Promise.all([
        supabase.from('profiles').select('id, status, role, zone, shop_name, full_name, phone'),
        supabase
          .from('receipts')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false })
          .limit(fetchLimit),
        supabase.rpc('get_admin_dashboard_stats'),
      ]);

      if (profErr || recErr) {
        setLoadError(profErr?.message || recErr?.message || 'Failed to load dashboard data.');
      }

      const buyers = (profiles ?? []).filter((p) => p.role === 'buyer');
      const approved = buyers.filter((b) => b.status === 'approved');
      const pending = buyers.filter((b) => b.status === 'pending');
      const zoneByUser = new Map<string, string>();
      const shopByUser = new Map<string, string>();
      const bMap = new Map<
        string,
        { shop_name: string | null; full_name: string; phone: string | null; zone: string | null }
      >();
      for (const b of buyers) {
        if (b.zone) zoneByUser.set(b.id, b.zone);
        const label = b.shop_name || b.full_name;
        if (label) shopByUser.set(b.id, label);
        bMap.set(b.id, {
          shop_name: b.shop_name ?? null,
          full_name: b.full_name || 'Buyer',
          phone: b.phone ?? null,
          zone: b.zone ?? null,
        });
      }
      setBuyersMap(bMap);

      const stats = statsData as DashboardStatsRpc | null;
      if (stats && typeof stats.total_sent === 'number') {
        setActiveBuyers(stats.active_buyers);
        setPendingCount(stats.pending_count);
        setTotalCount(stats.total_sent);
        setDbTodayTotal(Number(stats.today_total ?? 0));
        setDbMonthTotal(Number(stats.month_total ?? 0));
        const deltaPct =
          stats.prev_week_count > 0
            ? Math.round(((stats.week_count - stats.prev_week_count) / stats.prev_week_count) * 100)
            : null;
        const openRate =
          stats.week_total_recipients > 0
            ? Math.round((stats.week_seen_recipients / stats.week_total_recipients) * 100)
            : null;
        setWeekPulse({ deltaPct, openRate });
        updateAppBadge(stats.pending_count);
        syncAdminWidgetSnapshot({
          totalSent: stats.total_sent,
          todayFormatted: formatInr(Number(stats.today_total ?? 0), true),
          pendingCount: stats.pending_count,
        });
      } else {
        setActiveBuyers(approved.length);
        setPendingCount(pending.length);
        setTotalCount(count ?? (rawReceipts ?? []).length);
        updateAppBadge(pending.length);
      }

      const receiptRows = rawReceipts ?? [];
      const receiptIds = receiptRows.map((r) => r.id);
      const recipientsByReceipt = new Map<
        string,
        Array<{ user_id: string; read_at: string | null; buyer_status?: string }>
      >();

      if (receiptIds.length > 0) {
        const { data: recs, error: recsErr } = await supabase
          .from('receipt_recipients')
          .select('receipt_id, user_id, read_at, buyer_status')
          .in('receipt_id', receiptIds);

        const sourceRows = recsErr
          ? (
              await supabase
                .from('receipt_recipients')
                .select('receipt_id, user_id, read_at')
                .in('receipt_id', receiptIds)
            ).data
          : recs;

        for (const r of sourceRows ?? []) {
          const list = recipientsByReceipt.get(r.receipt_id) ?? [];
          list.push({
            user_id: r.user_id,
            read_at: r.read_at,
            buyer_status: (r as { buyer_status?: string }).buyer_status ?? 'sent',
          });
          recipientsByReceipt.set(r.receipt_id, list);
        }
      }

      const signedMap = await createReceiptSignedUrls(
        receiptRows.map((r) => r.image_path),
        1800
      );

      const enriched: AdminReceiptItem[] = receiptRows.map((r) => {
        const list = recipientsByReceipt.get(r.id) ?? [];
        const seen = list.filter((item) => Boolean(item.read_at)).length;
        const confirmed = list.filter((item) => item.buyer_status === 'confirmed').length;
        const issues = list.filter((item) => item.buyer_status === 'issue').length;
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
          confirmed_count: confirmed,
          issue_count: issues,
          zones: rZones,
          shop_names: rShops,
          signed_url: signedMap.get(r.image_path) ?? null,
        };
      });

      setReceipts(enriched);
      setSelectedId((prev) => prev && enriched.some((x) => x.id === prev) ? prev : enriched[0]?.id ?? null);

      // Push rich latest receipt snapshot to Android home screen widget
      const latest = enriched[0];
      const tIso = todayIsoDate();
      const todaySumLocal = enriched.reduce((acc, r) => {
        const d = r.receipt_date || r.created_at.slice(0, 10);
        if (d !== tIso) return acc;
        return acc + (typeof r.amount_numeric === 'number' ? r.amount_numeric : parseNumericAmount(r.amount) ?? 0);
      }, 0);
      const todayCntLocal = enriched.filter((r) => (r.receipt_date || r.created_at.slice(0, 10)) === tIso).length;
      const effectiveToday = (stats && Number(stats.today_total ?? 0) > 0)
        ? Number(stats.today_total)
        : todaySumLocal;
      syncAdminWidgetSnapshot({
        totalSent: stats?.total_sent ?? enriched.length,
        todayCount: todayCntLocal,
        todayFormatted: formatInr(effectiveToday, true),
        pendingCount: stats?.pending_count ?? pending.length,
        latestOrder: latest?.order_no || undefined,
        latestShop: latest?.shop_names[0] || undefined,
        latestZone: latest?.zones[0] || undefined,
        latestAmount:
          latest?.amount ||
          (latest?.amount_numeric != null ? formatInr(latest.amount_numeric) : undefined),
        latestSeenRatio: latest ? `${latest.seen_count}/${latest.total_recipients} Seen` : undefined,
        latestTimeAgo: latest ? formatRelativeTime(latest.created_at) : undefined,
        latestThumbUrl: latest?.signed_url || undefined,
      });
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(limit);
  }, [loadDashboard, limit]);

  // Load recipient read-status for Desktop Inspector panel
  useEffect(() => {
    if (!selectedId || !isSupabaseConfigured) {
      setInspectorRecipients([]);
      return;
    }
    let cancelled = false;
    setInspectorLoading(true);
    void supabase
      .from('receipt_recipients')
      .select('id, receipt_id, user_id, read_at')
      .eq('receipt_id', selectedId)
      .then(({ data }) => {
        if (cancelled) return;
        const detailed: ReceiptRecipientDetail[] = (data ?? []).map((row) => {
          const b = buyersMap.get(row.user_id);
          return {
            ...row,
            shop_name: b?.shop_name ?? null,
            full_name: b?.full_name ?? 'Buyer',
            phone: b?.phone ?? null,
            zone: b?.zone ?? null,
          };
        });
        detailed.sort((a, b) => Number(Boolean(a.read_at)) - Number(Boolean(b.read_at)));
        setInspectorRecipients(detailed);
        setInspectorLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, buyersMap]);

  const handleRefresh = useCallback(async () => {
    await loadDashboard(limit);
  }, [loadDashboard, limit]);

  const { pullY, refreshing, handlers } = usePullToRefresh(handleRefresh);
  const { swipeStyle, swipeHandlers } = useSwipeTabs(undefined, () => navigate('/admin/buyers'));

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

  // Prefer server RPC totals when non-zero; fall back to client-parsed INR sums
  // so legacy receipts without amount_numeric never show ₹0 falsely.
  const displayTodayTotal = dbTodayTotal && dbTodayTotal > 0 ? dbTodayTotal : todayTotal;
  const displayMonthTotal = dbMonthTotal && dbMonthTotal > 0 ? dbMonthTotal : monthTotal;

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

  const selectedReceipt = useMemo(
    () => filteredReceipts.find((r) => r.id === selectedId) ?? filteredReceipts[0] ?? null,
    [filteredReceipts, selectedId]
  );

  const hasMore = receipts.length < totalCount;
  const remainingCount = Math.max(0, totalCount - receipts.length);

  const initials = (profile?.shop_name || profile?.full_name || 'BA')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const inspectorAllUnread = inspectorRecipients.some((r) => !r.read_at);

  const adminTourSteps: CoachStep[] = useMemo(
    () => [
      {
        id: 'scan',
        title: 'Dispatch in seconds',
        body: 'Tap Scan to snap a bill, paste with Ctrl+V, or link your phone via QR.',
      },
      {
        id: 'csv',
        title: 'Export INR totals anytime',
        body: 'Use the CSV button to download Excel-ready dispatch logs with ₹ amounts.',
      },
      {
        id: 'confirm-track',
        title: 'Buyer confirmations',
        body: 'Every row tracks Seen, Confirmed, or Issue reports straight from your buyers.',
      },
    ],
    []
  );
  const adminTour = useCoachTour('admin', loading ? [] : adminTourSteps);

  return (
    <AdminDesktopShell pendingCount={pendingCount}>
      <div
        {...handlers}
        {...swipeHandlers}
        style={swipeStyle}
        className="transition-dissolve flex min-h-screen flex-col bg-white text-[#111111] lg:bg-[#F4F4F5]"
      >
        <ApkUpdateBanner />

        {/* ========== MOBILE HEADER (100% unchanged visual style, KPI baseline fixed) ========== */}
        <div className="px-2 pt-2 safe-top lg:hidden">
          <header className="obsidian-emerald-card obsidian-ring relative overflow-hidden rounded-[40px] px-6 pt-5 pb-7 text-white shadow-[0_20px_50px_rgba(0,0,0,0.24)]">
            <ObsidianArcs />

            <div className="relative z-10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  triggerFeedback('tap');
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
                  triggerFeedback('tap');
                  exportReceiptsCsv(filteredReceipts);
                }}
                aria-label="Export dispatches CSV"
                className="frosted-btn inline-flex h-10 items-center gap-1.5 rounded-full border border-[#22C55E]/35 bg-[#141417]/80 px-3 text-[11px] font-semibold text-[#D1FADF] disabled:border-white/20 disabled:text-zinc-300 disabled:opacity-70"
              >
                <span className="tabular-mono">CSV</span>
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {/* Aligned 3-Column KPI Grid matching action row below */}
            <div className="relative z-10 mt-6">
              <p className="tabular-mono text-center text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                Dispatch Overview · INR
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="flex flex-col items-center">
                  <div className="flex h-10 items-end justify-center">
                    <p className="tabular-mono text-[32px] font-light leading-none tracking-[-0.03em] text-white">
                      {padTwo(totalCount || receipts.length)}
                    </p>
                  </div>
                  <p className="mt-2 text-xs text-zinc-400">Sent</p>
                </div>
                <div className="flex flex-col items-center">
                  <div className="flex h-10 items-end justify-center">
                    <p className="tabular-mono text-[26px] font-light leading-none tracking-[-0.03em] text-[#4ADE80]">
                      {formatInr(displayTodayTotal, true)}
                    </p>
                  </div>
                  <p className="mt-2 text-xs text-zinc-400">Today</p>
                </div>
                <div className="flex flex-col items-center">
                  <div className="flex h-10 items-end justify-center">
                    <p className="tabular-mono text-[32px] font-light leading-none tracking-[-0.03em] text-white">
                      {padTwo(activeBuyers)}
                    </p>
                  </div>
                  <p className="mt-2 text-xs text-zinc-400">Buyers</p>
                </div>
              </div>
              <div className="mt-6 h-px w-full bg-white/10" />
            </div>

            {/* Centered 3-Column Action Row matching KPIs */}
            <div className="relative z-10 mt-5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerFeedback('tap');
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
                  triggerFeedback('tap');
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
                  triggerFeedback('tap');
                  navigate('/admin/buyers?tab=pending');
                }}
                aria-label={pendingCount > 0 ? `Requests, ${pendingCount} pending` : 'Requests'}
                className="press-tactile relative flex flex-col items-center gap-2 focus-visible:outline-none"
              >
                <span className="frosted-btn relative flex h-16 w-16 items-center justify-center rounded-full text-zinc-100">
                  <UserCheck className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
                  {pendingCount > 0 && (
                    <span className="tabular-mono absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F59E0B] px-1 text-[10px] font-bold text-[#09090B] ring-2 ring-[#0B120F]">
                      {pendingCount}
                    </span>
                  )}
                </span>
                <span className="text-xs font-medium text-zinc-300">Requests</span>
              </button>
            </div>
          </header>
        </div>

        {/* Mobile Pull-to-Refresh Indicator (no orphan drag bar on desktop) */}
        <div className="flex flex-col items-center pt-3 lg:hidden">
          {(pullY > 12 || refreshing) && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-600">
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={1.75} aria-hidden="true" />
              <span>{refreshing ? 'Refreshing...' : pullY >= 62 ? 'Release to refresh' : 'Pull to refresh'}</span>
            </div>
          )}
        </div>

        {/* ========== DESKTOP HEADER & KPI STRIP (lg: only) ========== */}
        <div className="hidden lg:block lg:px-8 lg:pt-7">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#111111]">
                Recent Dispatches
              </h1>
              <p className="mt-0.5 text-xs text-zinc-500">
                {profile?.shop_name || 'Billio Admin'} · Real-time receipt tracking &amp; INR totals
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="press-tactile inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-medium text-[#111111] ring-1 ring-zinc-200 hover:bg-zinc-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                disabled={filteredReceipts.length === 0}
                onClick={() => {
                  triggerFeedback('tap');
                  exportReceiptsCsv(filteredReceipts);
                }}
                className="press-tactile inline-flex h-10 items-center gap-1.5 rounded-full bg-[#09090B] px-4 text-xs font-semibold text-[#D1FADF] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-4 gap-4">
            <div className="obsidian-emerald-card rounded-3xl p-5 text-white">
              <p className="tabular-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                Dispatched Today
              </p>
              <p className="tabular-mono mt-2 text-3xl font-light text-[#4ADE80]">
                {formatInr(displayTodayTotal, true)}
              </p>
            </div>
            <div className="rounded-3xl bg-white p-5 ring-1 ring-zinc-200">
              <p className="tabular-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                This Month
              </p>
              <p className="tabular-mono mt-2 text-3xl font-light text-[#111111]">
                {formatInr(displayMonthTotal, true)}
              </p>
            </div>
            <div className="rounded-3xl bg-white p-5 ring-1 ring-zinc-200">
              <p className="tabular-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Total Sent
              </p>
              <p className="tabular-mono mt-2 text-3xl font-light text-[#111111]">
                {padTwo(totalCount || receipts.length)}
              </p>
            </div>
            <div className="rounded-3xl bg-white p-5 ring-1 ring-zinc-200">
              <p className="tabular-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Active Buyers
              </p>
              <div className="mt-2 flex items-baseline justify-between">
                <p className="tabular-mono text-3xl font-light text-[#111111]">
                  {padTwo(activeBuyers)}
                </p>
                {pendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('/admin/buyers?tab=pending')}
                    className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]"
                  >
                    {pendingCount} pending
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ========== MAIN CONTENT: Mobile List / Desktop Master-Detail ========== */}
        <main
          style={{
            transform: pullY > 0 ? `translate3d(0, ${Math.min(40, pullY * 0.5)}px, 0)` : undefined,
            transition: pullY === 0 ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
          }}
          className="flex-1 bg-white px-5 pb-28 pt-4 text-[#111111] lg:bg-transparent lg:px-8 lg:pb-10 lg:pt-6"
        >
          <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
            {/* Left Column: Feed / Search / Filter */}
            <div className="lg:col-span-7 lg:rounded-3xl lg:bg-white lg:p-5 lg:ring-1 lg:ring-zinc-200">
              <div className="mb-3 flex items-center justify-between lg:hidden">
                <h2 className="text-base font-semibold tracking-[-0.02em]">Recent Dispatches</h2>
                <span className="tabular-mono text-xs font-medium text-[#15803D]">
                  {formatInr(displayMonthTotal, true)} this mo
                </span>
              </div>

              {weekPulse && (weekPulse.deltaPct !== null || weekPulse.openRate !== null) && (
                <div className="mb-3 flex items-center justify-between rounded-2xl bg-[#ECFDF5] px-3.5 py-2 text-[11px] font-medium text-[#065F46]">
                  <span>Weekly Pulse</span>
                  <span className="tabular-mono">
                    {weekPulse.deltaPct !== null
                      ? `${weekPulse.deltaPct >= 0 ? '↑' : '↓'} ${Math.abs(weekPulse.deltaPct)}% vs last wk`
                      : 'Active week'}
                    {weekPulse.openRate !== null ? ` · ${weekPulse.openRate}% opened` : ''}
                  </span>
                </div>
              )}

              {loadError && (
                <p className="mb-3 rounded-xl bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                  {loadError}
                </p>
              )}

              {/* Search Input */}
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" strokeWidth={1.75} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search dispatches by order number, amount, or shop"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search order #, ₹ amount, shop..."
                  className="w-full rounded-full bg-[#F4F4F5] py-2.5 pl-10 pr-4 text-xs text-[#111111] placeholder-zinc-500 outline-none ring-1 ring-transparent focus:ring-[#09090B]/25"
                />
              </div>

              {/* Filter Chips */}
              <div className="mb-3.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoneFilter('all')}
                  className={`press-tactile rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${
                    zoneFilter === 'all' ? 'bg-[#09090B] text-white' : 'bg-[#F4F4F5] text-zinc-700'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setZoneFilter('unseen')}
                  className={`press-tactile rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${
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
                    className={`press-tactile rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${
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
                    <div key={i} className="shimmer-light h-[74px] rounded-3xl" />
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
                    const isSelectedDesktop = selectedReceipt?.id === item.id;
                    const featuredMobile = idx === 0 && !searchQuery && zoneFilter === 'all';
                    const allSeen = item.total_recipients > 0 && item.seen_count === item.total_recipients;
                    const displayAmt =
                      item.amount || (item.amount_numeric != null ? formatInr(item.amount_numeric) : '');
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          triggerFeedback('tap');
                          if (window.innerWidth >= 1024) {
                            setSelectedId(item.id);
                          } else {
                            navigate(`/receipt/${item.id}`);
                          }
                        }}
                        className={`receipt-row-cv press-tactile ${idx < 6 ? 'transition-row-in' : ''} flex w-full items-center gap-3.5 rounded-3xl p-3 text-left transition-colors ${
                          featuredMobile
                            ? 'bg-[#09090B] text-white shadow-[0_10px_28px_rgba(0,0,0,0.16)] lg:bg-[#F4F4F5] lg:text-[#111111] lg:shadow-none'
                            : 'bg-[#F4F4F5] text-[#111111]'
                        } ${
                          isSelectedDesktop
                            ? 'lg:!bg-[#09090B] lg:!text-white lg:shadow-[0_10px_28px_rgba(0,0,0,0.14)]'
                            : 'lg:hover:bg-zinc-200/80'
                        }`}
                        style={idx < 6 ? { animationDelay: `${idx * 30}ms` } : undefined}
                      >
                        <ReceiptThumb
                          url={item.signed_url}
                          alt={item.order_no || 'Receipt'}
                          featured={featuredMobile || isSelectedDesktop}
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="tabular-mono truncate text-sm font-semibold">
                              {item.order_no ? `#${item.order_no}` : 'Receipt'}
                            </span>
                            {displayAmt ? (
                              <span
                                className={`tabular-mono shrink-0 text-sm font-semibold ${
                                  featuredMobile ? 'text-[#4ADE80] lg:text-[#111111]' : 'text-[#111111]'
                                } ${isSelectedDesktop ? 'lg:!text-[#4ADE80]' : ''}`}
                              >
                                {displayAmt}
                              </span>
                            ) : (
                              <span
                                className={`shrink-0 text-[11px] ${
                                  featuredMobile ? 'text-zinc-400' : 'text-zinc-500'
                                }`}
                              >
                                No total
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-0.5 truncate text-xs ${
                              featuredMobile ? 'text-zinc-300 lg:text-zinc-600' : 'text-zinc-600'
                            } ${isSelectedDesktop ? 'lg:!text-zinc-300' : ''}`}
                          >
                            {item.summary_text || 'Book dispatch receipt'}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className={`${
                                featuredMobile ? 'text-zinc-400 lg:text-zinc-600' : 'text-zinc-600'
                              } ${isSelectedDesktop ? 'lg:!text-zinc-400' : ''}`}
                            >
                              {item.zones.length > 0 ? item.zones.join(', ') : 'Direct'} · {formatRelativeTime(item.created_at)}
                            </span>
                            <span
                              className={`tabular-mono inline-flex shrink-0 items-center gap-1 font-medium ${
                                item.issue_count > 0
                                  ? featuredMobile
                                    ? 'text-[#FCA5A5] lg:text-[#B91C1C]'
                                    : 'text-[#B91C1C]'
                                  : allSeen
                                    ? featuredMobile
                                      ? 'text-[#4ADE80] lg:text-[#15803D]'
                                      : 'text-[#15803D]'
                                    : featuredMobile
                                      ? 'text-zinc-300 lg:text-[#B45309]'
                                      : 'text-[#B45309]'
                              } ${isSelectedDesktop && item.issue_count > 0 ? 'lg:!text-[#FCA5A5]' : ''} ${
                                isSelectedDesktop && item.issue_count === 0 && allSeen ? 'lg:!text-[#4ADE80]' : ''
                              } ${isSelectedDesktop && item.issue_count === 0 && !allSeen ? 'lg:!text-[#FCD34D]' : ''}`}
                            >
                              <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              {item.issue_count > 0
                                ? `${item.issue_count} Issue`
                                : item.confirmed_count > 0
                                  ? `${item.confirmed_count}/${item.total_recipients} Confirmed`
                                  : `${item.seen_count}/${item.total_recipients} Seen`}
                            </span>
                          </div>
                        </div>

                        <ChevronRight
                          className={`h-4 w-4 shrink-0 ${featuredMobile ? 'text-zinc-500' : 'text-zinc-400'}`}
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
            </div>

            {/* Right Column: Sticky Desktop Receipt Inspector (lg: only) */}
            <aside className="hidden lg:sticky lg:top-6 lg:col-span-5 lg:block">
              <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-zinc-200">
                {!selectedReceipt ? (
                  <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
                    <ReceiptText className="mb-3 h-8 w-8 text-zinc-400" strokeWidth={1.5} />
                    <p className="text-sm font-medium text-zinc-700">Select a dispatch to inspect</p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Preview photo, read receipts, and WhatsApp nudges right here.
                    </p>
                  </div>
                ) : (
                  <div>
                    <div className="obsidian-emerald-card relative flex h-64 items-center justify-center overflow-hidden p-4">
                      {selectedReceipt.signed_url ? (
                        <img
                          src={selectedReceipt.signed_url}
                          alt={selectedReceipt.order_no || 'Receipt'}
                          className="h-full w-full rounded-2xl object-contain"
                        />
                      ) : (
                        <div className="shimmer-dark flex h-full w-full items-center justify-center rounded-2xl text-xs text-zinc-400">
                          No image preview
                        </div>
                      )}
                    </div>

                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="tabular-mono text-[10px] uppercase tracking-wider text-zinc-500">
                            {selectedReceipt.receipt_date || selectedReceipt.created_at.slice(0, 10)}
                          </p>
                          <h3 className="tabular-mono text-lg font-semibold text-[#111111]">
                            {selectedReceipt.order_no ? `#${selectedReceipt.order_no}` : 'Receipt'}
                          </h3>
                        </div>
                        <p className="tabular-mono text-lg font-semibold text-[#15803D]">
                          {selectedReceipt.amount ||
                            (selectedReceipt.amount_numeric != null
                              ? formatInr(selectedReceipt.amount_numeric)
                              : '—')}
                        </p>
                      </div>

                      {selectedReceipt.summary_text && (
                        <p className="mt-3 rounded-2xl bg-[#F4F4F5] p-3 text-xs text-zinc-700">
                          {selectedReceipt.summary_text}
                        </p>
                      )}

                      <div className="mt-4">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-xs font-semibold text-[#111111]">
                            Recipients ({selectedReceipt.seen_count}/{selectedReceipt.total_recipients} Seen)
                          </p>
                          {inspectorAllUnread && (
                            <span className="tabular-mono text-[10px] text-zinc-500">
                              Nudge uses +91
                            </span>
                          )}
                        </div>

                        {inspectorLoading ? (
                          <div className="space-y-1.5">
                            <div className="shimmer-light h-11 rounded-2xl" />
                            <div className="shimmer-light h-11 rounded-2xl" />
                          </div>
                        ) : (
                          <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                            {inspectorRecipients.map((rec) => {
                              const waUrl = buildWhatsAppNudgeUrl(
                                rec.phone,
                                selectedReceipt.order_no,
                                selectedReceipt.amount
                              );
                              return (
                                <div
                                  key={rec.id}
                                  className="flex items-center justify-between gap-2 rounded-2xl bg-[#F4F4F5] px-3 py-2"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold text-[#111111]">
                                      {rec.shop_name || rec.full_name}
                                    </p>
                                    <p
                                      className={`text-[10px] ${
                                        rec.read_at ? 'text-[#15803D]' : 'text-[#B45309]'
                                      }`}
                                    >
                                      {rec.zone || 'Direct'} ·{' '}
                                      {rec.read_at
                                        ? `Seen ${formatRelativeTime(rec.read_at)}`
                                        : 'Not seen'}
                                    </p>
                                  </div>
                                  {rec.read_at ? (
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-semibold text-[#15803D]">
                                      <CheckCheck className="h-3 w-3" />
                                      Seen
                                    </span>
                                  ) : waUrl ? (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#09090B] px-2.5 py-1 text-[10px] font-semibold text-[#D1FADF]"
                                    >
                                      <MessageCircle className="h-3 w-3" />
                                      WhatsApp
                                    </a>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate(`/receipt/${selectedReceipt.id}`)}
                        className="press-tactile mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#09090B] px-4 py-3 text-xs font-semibold text-[#D1FADF]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Full View &amp; Edit
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </main>

        {/* Mobile Floating Dock only (hidden on lg: where sidebar lives) */}
        <div className="lg:hidden">
          <CoachTip
          step={adminTour.currentStep}
          stepNumber={adminTour.stepNumber}
          totalSteps={adminTour.totalSteps}
          isLast={adminTour.isLast}
          onNext={adminTour.next}
          onSkip={adminTour.skip}
        />

        <FloatingDock mode="admin" pendingCount={pendingCount} />
        </div>
      </div>
    </AdminDesktopShell>
  );
}
