import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Plus, AlignJustify, UserCheck, CheckCheck, ChevronRight, ReceiptText, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ApkUpdateBanner } from '@/components/ApkUpdateBanner';
import { FloatingDock } from '@/components/FloatingDock';
import { ObsidianArcs } from '@/components/ObsidianArcs';
import { useAuth } from '@/context/AuthContext';
import { usePullToRefresh } from '@/hooks/useGestures';
import { createReceiptSignedUrl, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { formatRelativeTime, padTwo, triggerHaptic } from '@/lib/platform';
import type { AdminReceiptItem } from '@/types/billio';

export function AdminHomePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [receipts, setReceipts] = useState<AdminReceiptItem[]>([]);
  const [activeBuyers, setActiveBuyers] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [zoneCount, setZoneCount] = useState(0);
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    try {
      const [{ data: profiles }, { data: rawReceipts }] = await Promise.all([
        supabase.from('profiles').select('id, status, role, zone'),
        supabase.from('receipts').select('*').order('created_at', { ascending: false }).limit(50),
      ]);

      const buyers = (profiles ?? []).filter((p) => p.role === 'buyer');
      const approved = buyers.filter((b) => b.status === 'approved');
      const pending = buyers.filter((b) => b.status === 'pending');
      const zones = new Set(approved.map((b) => b.zone).filter(Boolean));
      const zoneByUser = new Map<string, string>();
      for (const b of buyers) {
        if (b.zone) zoneByUser.set(b.id, b.zone);
      }

      setActiveBuyers(approved.length);
      setPendingCount(pending.length);
      setZoneCount(zones.size);

      const receiptIds = (rawReceipts ?? []).map((r) => r.id);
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

      const enriched: AdminReceiptItem[] = await Promise.all(
        (rawReceipts ?? []).map(async (r) => {
          const list = recipientsByReceipt.get(r.id) ?? [];
          const seen = list.filter((item) => Boolean(item.read_at)).length;
          const rZones = Array.from(
            new Set(list.map((item) => zoneByUser.get(item.user_id)).filter(Boolean) as string[])
          );
          const signedUrl = await createReceiptSignedUrl(r.image_path, 1800);
          return {
            ...r,
            total_recipients: list.length,
            seen_count: seen,
            zones: rZones,
            signed_url: signedUrl,
          };
        })
      );

      setReceipts(enriched);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const { pullY, refreshing, handlers } = usePullToRefresh(loadDashboard);

  const availableZones = useMemo(() => {
    const set = new Set<string>();
    for (const r of receipts) {
      for (const z of r.zones) set.add(z);
    }
    return Array.from(set).sort();
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    if (zoneFilter === 'all') return receipts;
    return receipts.filter((r) => r.zones.includes(zoneFilter));
  }, [receipts, zoneFilter]);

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

      {/* Top Emerald-Obsidian Rounded Card inside Crisp White Frame (Figma Exact Match) */}
      <div className="px-2 pt-2 safe-top">
        <header className="obsidian-emerald-card obsidian-ring relative overflow-hidden rounded-[40px] px-6 pt-5 pb-7 text-white shadow-[0_20px_50px_rgba(0,0,0,0.24)]">
          <ObsidianArcs />

          {/* Centered Header Row */}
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
              onClick={() => {
                triggerHaptic(8);
                navigate('/admin/buyers?tab=pending');
              }}
              aria-label="Pending requests"
              className="frosted-btn relative flex h-11 w-11 items-center justify-center rounded-full text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Bell className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span
                className={`absolute right-2.5 top-2.5 h-2 w-2 rounded-full ring-2 ring-[#0B120F] ${
                  pendingCount > 0 ? 'bg-[#F59E0B]' : 'bg-[#22C55E]'
                }`}
              />
            </button>
          </div>

          {/* Open Borderless Tabular KPIs (Figma Exact Match) */}
          <div className="relative z-10 mt-7">
            <p className="tabular-mono text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400">
              Dispatch Overview
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div>
                <p className="tabular-mono text-[38px] font-light leading-none tracking-[-0.03em] text-white">
                  {padTwo(receipts.length)}
                </p>
                <p className="mt-2 text-xs text-zinc-400">Sent</p>
              </div>
              <div>
                <p className="tabular-mono text-[38px] font-light leading-none tracking-[-0.03em] text-white">
                  {padTwo(activeBuyers)}
                </p>
                <p className="mt-2 text-xs text-zinc-400">Buyers</p>
              </div>
              <div>
                <p className="tabular-mono text-[38px] font-light leading-none tracking-[-0.03em] text-white">
                  {padTwo(zoneCount)}
                </p>
                <p className="mt-2 text-xs text-zinc-400">Zones</p>
              </div>
            </div>
            <div className="mt-6 h-px w-full bg-white/10" />
          </div>

          {/* Centered Quick Action Cluster (Soft Mint Primary Scan Circle) */}
          <div className="relative z-10 mt-6 flex items-center justify-center gap-6">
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
                navigate('/admin/buyers?tab=approved');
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

      {/* Stark White Lower Receipt Sheet (GPU translated on pull) */}
      <main
        style={{
          transform: pullY > 0 ? `translate3d(0, ${Math.min(40, pullY * 0.5)}px, 0)` : undefined,
          transition: pullY === 0 ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
        }}
        className="flex-1 bg-white px-5 pb-28 pt-4 text-[#111111]"
      >
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-[-0.02em]">Recent Dispatches</h2>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setShowFilters((s) => !s);
            }}
            className="min-h-[36px] rounded-full px-3 text-xs font-medium text-zinc-600 underline-offset-4 hover:text-[#111111] hover:underline"
          >
            {zoneFilter === 'all' ? 'Filter' : zoneFilter}
          </button>
        </div>

        {showFilters && availableZones.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setZoneFilter('all');
                setShowFilters(false);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                zoneFilter === 'all' ? 'bg-[#09090B] text-white' : 'bg-[#F4F4F5] text-zinc-700'
              }`}
            >
              All Zones
            </button>
            {availableZones.map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => {
                  setZoneFilter(z);
                  setShowFilters(false);
                }}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                  zoneFilter === z ? 'bg-[#09090B] text-white' : 'bg-[#F4F4F5] text-zinc-700'
                }`}
              >
                {z}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-[74px] animate-pulse rounded-3xl bg-[#F4F4F5]" />
            ))}
          </div>
        ) : filteredReceipts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl bg-[#F4F4F5] px-6 py-12 text-center">
            <ReceiptText className="mb-3 h-8 w-8 text-zinc-500" strokeWidth={1.5} aria-hidden="true" />
            <p className="text-sm font-medium text-[#111111]">No receipts dispatched yet</p>
            <p className="mt-1 text-xs text-zinc-600">
              Tap Scan to snap a receipt, extract order details, and notify buyers.
            </p>
            <button
              type="button"
              onClick={() => navigate('/admin/scan')}
              className="press-tactile mt-4 rounded-full bg-[#09090B] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Scan First Receipt
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredReceipts.map((item, idx) => {
              const featured = idx === 0;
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
                        {item.amount || '—'}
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
                              : 'text-zinc-600'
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
          </div>
        )}
      </main>

      <FloatingDock mode="admin" />
    </div>
  );
}
