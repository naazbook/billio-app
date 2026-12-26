import { useCallback, useEffect, useState } from 'react';
import { Bell, Plus, MapPin, UserCheck, CheckCheck, ChevronRight, ReceiptText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ApkUpdateBanner } from '@/components/ApkUpdateBanner';
import { FloatingDock } from '@/components/FloatingDock';
import { useAuth } from '@/context/AuthContext';
import { createReceiptSignedUrl, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { formatRelativeTime } from '@/lib/platform';
import type { AdminReceiptItem } from '@/types/billio';

export function AdminHomePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [receipts, setReceipts] = useState<AdminReceiptItem[]>([]);
  const [activeBuyers, setActiveBuyers] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [zoneCount, setZoneCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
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

  return (
    <div className="transition-dissolve flex min-h-screen flex-col bg-white text-[#111111]">
      <ApkUpdateBanner />

      {/* Top Dark Obsidian Rounded Card inside Crisp White Frame (Ref Image Geometry) */}
      <div className="px-2 pt-2 safe-top">
        <header className="obsidian-canvas obsidian-ring rounded-[40px] px-5 pt-5 pb-7 text-white shadow-[0_18px_45px_rgba(0,0,0,0.22)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name || 'Admin'}
                  className="obsidian-ring h-10 w-10 rounded-full object-cover"
                />
              ) : (
                <div className="obsidian-ring flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-sm font-semibold">
                  {(profile?.full_name || 'A').charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">Distributor</p>
                <h1 className="text-base font-semibold tracking-[-0.02em]">
                  {profile?.shop_name || profile?.full_name || 'Billio Admin'}
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/admin/buyers')}
              aria-label="Pending requests"
              className="frosted-btn relative flex h-11 w-11 items-center justify-center rounded-full text-white transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Bell className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              {pendingCount > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#F59E0B] ring-2 ring-[#09090B]" />
              )}
            </button>
          </div>

          {/* Crisp Tabular Mono Counters */}
          <div className="obsidian-ring mt-6 grid grid-cols-3 divide-x divide-white/10 rounded-3xl bg-white/[0.03] py-4 text-center">
            <div>
              <p className="tabular-mono text-2xl font-medium text-white">{receipts.length}</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">Total Sent</p>
            </div>
            <div>
              <p className="tabular-mono text-2xl font-medium text-white">{activeBuyers}</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">Active Buyers</p>
            </div>
            <div>
              <p className="tabular-mono text-2xl font-medium text-white">{zoneCount}</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">Zones</p>
            </div>
          </div>

          {/* Circular Frosted Quick Actions */}
          <div className="mt-6 grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => navigate('/admin/scan')}
              className="flex flex-col items-center gap-1.5"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#09090B] transition-transform active:scale-95">
                <Plus className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="text-xs font-medium text-zinc-200">+ Scan</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin/buyers?tab=approved')}
              className="flex flex-col items-center gap-1.5"
            >
              <span className="frosted-btn flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform">
                <MapPin className="h-5 w-5" strokeWidth={1.5} />
              </span>
              <span className="text-xs font-medium text-zinc-300">Zones</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin/buyers?tab=pending')}
              className="relative flex flex-col items-center gap-1.5"
            >
              <span className="frosted-btn flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform">
                <UserCheck className="h-5 w-5" strokeWidth={1.5} />
              </span>
              {pendingCount > 0 && (
                <span className="tabular-mono absolute right-5 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F59E0B] px-1 text-[10px] font-bold text-[#09090B]">
                  {pendingCount}
                </span>
              )}
              <span className="text-xs font-medium text-zinc-300">Requests</span>
            </button>
          </div>
        </header>
      </div>

      {/* Subtle Drag Handle Pill below Obsidian Card (Ref Image Signature) */}
      <div className="mx-auto mt-3.5 h-1 w-10 rounded-full bg-[#111111]/60" />

      {/* Stark White Lower Receipt List */}
      <main className="flex-1 bg-white px-5 pb-28 pt-5 text-[#111111]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-[-0.02em]">Sent Receipts</h2>
          <span className="tabular-mono text-xs text-zinc-600">
            {receipts.length} {receipts.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-[#F4F4F5]" />
            ))}
          </div>
        ) : receipts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl bg-[#F4F4F5] px-6 py-12 text-center">
            <ReceiptText className="mb-3 h-8 w-8 text-zinc-400" strokeWidth={1.5} />
            <p className="text-sm font-medium text-[#111111]">No receipts dispatched yet</p>
            <p className="mt-1 text-xs text-zinc-500">
              Tap + Scan to snap a receipt, extract order details, and notify buyers.
            </p>
            <button
              type="button"
              onClick={() => navigate('/admin/scan')}
              className="mt-4 rounded-full bg-[#09090B] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Scan First Receipt
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {receipts.map((item) => {
              const allSeen = item.total_recipients > 0 && item.seen_count === item.total_recipients;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(`/receipt/${item.id}`)}
                  className="flex w-full items-center gap-3.5 rounded-2xl bg-[#F4F4F5] p-3 text-left transition-transform active:scale-[0.99]"
                >
                  {item.signed_url ? (
                    <img
                      src={item.signed_url}
                      alt={item.order_no || 'Receipt'}
                      className="h-14 w-12 shrink-0 rounded-xl bg-zinc-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-12 shrink-0 items-center justify-center rounded-xl bg-zinc-200 text-zinc-500">
                      <ReceiptText className="h-5 w-5" strokeWidth={1.5} />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="tabular-mono truncate text-sm font-semibold text-[#111111]">
                        {item.order_no ? `#${item.order_no}` : 'Receipt'}
                      </span>
                      <span className="tabular-mono shrink-0 text-sm font-semibold text-[#111111]">
                        {item.amount || '—'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">
                      {item.summary_text || 'Book dispatch receipt'}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="rounded-full bg-white px-2 py-0.5 font-medium text-zinc-600">
                          {item.zones.length > 0 ? item.zones.join(', ') : 'Direct'}
                        </span>
                        <span className="text-zinc-400">{formatRelativeTime(item.created_at)}</span>
                      </div>
                      <span
                        className={`tabular-mono inline-flex shrink-0 items-center gap-1 font-medium ${
                          allSeen ? 'text-[#15803D]' : 'text-zinc-600'
                        }`}
                      >
                        <CheckCheck className={`h-3.5 w-3.5 ${allSeen ? 'text-[#22C55E]' : 'text-zinc-400'}`} strokeWidth={1.75} />
                        {item.seen_count}/{item.total_recipients}
                      </span>
                    </div>
                  </div>

                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.5} />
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
