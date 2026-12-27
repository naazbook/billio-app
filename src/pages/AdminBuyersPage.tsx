import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, X, Users, Plus, Archive, Copy } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminDesktopShell } from '@/components/AdminDesktopShell';
import { FloatingDock } from '@/components/FloatingDock';
import { useSwipeTabs } from '@/hooks/useGestures';
import { triggerFeedback } from '@/lib/feedback';
import { fetchZonesConfig, isSupabaseConfigured, saveZonesConfig, supabase } from '@/lib/supabase';
import { type Profile, type UserStatus } from '@/types/billio';

type BuyersTab = 'pending' | 'approved' | 'zones';

export function AdminBuyersPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { swipeStyle, swipeHandlers } = useSwipeTabs(
    () => navigate('/admin'),
    () => navigate('/profile')
  );
  const rawTab = searchParams.get('tab');
  const initialTab: BuyersTab =
    rawTab === 'approved' ? 'approved' : rawTab === 'zones' ? 'zones' : 'pending';

  const [tab, setTab] = useState<BuyersTab>(initialTab);
  const [buyers, setBuyers] = useState<Profile[]>([]);
  const [zones, setZones] = useState<string[]>([]);
  const [newZone, setNewZone] = useState('');
  const [zoneStatus, setZoneStatus] = useState<string | null>(null);
  const [copiedJoin, setCopiedJoin] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'approved' || t === 'zones' || t === 'pending') {
      setTab(t);
    }
  }, [searchParams]);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    const [{ data, error }, loadedZones] = await Promise.all([
      supabase.from('profiles').select('*').eq('role', 'buyer').order('created_at', { ascending: false }),
      fetchZonesConfig(),
    ]);
    if (error) setErrorMsg(error.message);
    if (data) setBuyers(data as Profile[]);
    setZones(loadedZones);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateStatus = async (id: string, status: UserStatus) => {
    setUpdatingId(id);
    setErrorMsg(null);
    const { error } = await supabase.from('profiles').update({ status }).eq('id', id);
    if (error) {
      setErrorMsg(error.message);
    } else {
      triggerFeedback(status === 'approved' ? 'success' : 'warning');
      setBuyers((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
      if (status === 'approved') {
        const { data: sess } = await supabase.auth.getSession();
        void supabase.functions.invoke('notify-buyer-approved', {
          body: { buyer_id: id },
          headers: sess.session?.access_token
            ? { Authorization: `Bearer ${sess.session.access_token}` }
            : undefined,
        });
      }
    }
    setUpdatingId(null);
  };

  const updateZone = async (id: string, zone: string) => {
    setUpdatingId(id);
    setErrorMsg(null);
    const { error } = await supabase.from('profiles').update({ zone }).eq('id', id);
    if (error) setErrorMsg(error.message);
    else {
      triggerFeedback('tap');
      setBuyers((prev) => prev.map((b) => (b.id === id ? { ...b, zone } : b)));
    }
    setUpdatingId(null);
  };

  const handleAddZone = async () => {
    const trimmed = newZone.trim();
    if (!trimmed) return;
    if (zones.some((z) => z.toLowerCase() === trimmed.toLowerCase())) {
      setZoneStatus('Zone already exists');
      return;
    }
    const next = [...zones, trimmed];
    const { error } = await saveZonesConfig(next);
    if (error) {
      setZoneStatus(error);
      return;
    }
    triggerFeedback('tap');
    setZones(next);
    setNewZone('');
    setZoneStatus('Zone added');
    setTimeout(() => setZoneStatus(null), 2000);
  };

  const handleArchiveZone = async (zoneName: string) => {
    if (zones.length <= 1) {
      setZoneStatus('Keep at least one active zone');
      return;
    }
    const next = zones.filter((z) => z !== zoneName);
    const { error } = await saveZonesConfig(next);
    if (error) {
      setZoneStatus(error);
      return;
    }
    triggerFeedback('warning');
    setZones(next);
    setZoneStatus('Zone archived (existing buyers keep label)');
    setTimeout(() => setZoneStatus(null), 2500);
  };

  const handleCopyJoin = async () => {
    triggerFeedback('tap');
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/join`);
      setCopiedJoin(true);
      setTimeout(() => setCopiedJoin(false), 2000);
    } catch {
      navigate('/join');
    }
  };

  const buyerCountByZone = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of buyers) {
      if (b.zone) map.set(b.zone, (map.get(b.zone) ?? 0) + 1);
    }
    return map;
  }, [buyers]);

  const archivedZones = useMemo(() => {
    const activeSet = new Set(zones);
    return Array.from(buyerCountByZone.keys()).filter((z) => !activeSet.has(z));
  }, [zones, buyerCountByZone]);

  const filtered = buyers.filter((b) =>
    tab === 'pending' ? b.status === 'pending' || b.status === 'blocked' : b.status === 'approved'
  );
  const pendingCount = buyers.filter((b) => b.status === 'pending').length;
  const approvedCount = buyers.filter((b) => b.status === 'approved').length;

  const formatShopCount = (n: number) => `${n} ${n === 1 ? 'shop' : 'shops'}`;

  const zonesManagerPanel = (
    <div className="space-y-3">
      <p className="text-xs text-zinc-400 lg:text-zinc-600">
        Group bookstores by route, market, or delivery day (e.g. Daryaganj, Monday Route).
      </p>

      <div className="flex gap-2">
        <input
          type="text"
          aria-label="New zone name"
          value={newZone}
          onChange={(e) => setNewZone(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleAddZone();
          }}
          placeholder="e.g. Friday Route..."
          className="obsidian-ring h-11 flex-1 rounded-full bg-[#141417] px-4 text-sm text-white placeholder-zinc-400/70 outline-none focus:border-white/40 lg:border-zinc-200 lg:bg-[#F4F4F5] lg:text-[#111111] lg:placeholder-zinc-500"
        />
        <button
          type="button"
          onClick={handleAddZone}
          className="press-tactile inline-flex h-11 items-center gap-1 rounded-full bg-[#D1FADF] px-4 text-xs font-semibold text-[#09090B]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          Add
        </button>
      </div>

      {zoneStatus && (
        <p className="transition-fade-scale rounded-xl bg-[#22C55E]/15 px-3 py-2 text-xs text-[#4ADE80] lg:text-[#15803D]">
          {zoneStatus}
        </p>
      )}

      <div className="space-y-2">
        {zones.map((z) => {
          const count = buyerCountByZone.get(z) ?? 0;
          return (
            <div
              key={z}
              className="obsidian-ring flex items-center justify-between rounded-2xl bg-[#141417] px-4 py-3.5 lg:border-zinc-200 lg:bg-[#F4F4F5]"
            >
              <div>
                <p className="text-sm font-semibold text-white lg:text-[#111111]">{z}</p>
                <p className="tabular-mono text-[11px] text-zinc-400 lg:text-zinc-600">
                  {formatShopCount(count)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleArchiveZone(z)}
                aria-label={`Archive ${z}`}
                title={`Archive ${z}`}
                className="press-tactile flex h-9 w-9 items-center justify-center rounded-full bg-[#09090B] text-zinc-300 hover:text-[#F59E0B] lg:bg-white lg:text-zinc-600 lg:ring-1 lg:ring-zinc-200"
              >
                <Archive className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </div>
          );
        })}

        {archivedZones.map((az) => {
          const count = buyerCountByZone.get(az) ?? 0;
          return (
            <div
              key={az}
              className="flex items-center justify-between rounded-2xl border border-[#F59E0B]/35 bg-[#141417]/70 px-4 py-3.5 lg:bg-[#FFFBEB]"
            >
              <div>
                <p className="text-sm font-semibold text-[#F59E0B] lg:text-[#92400E]">{az}</p>
                <p className="tabular-mono text-[11px] text-zinc-400 lg:text-[#B45309]">
                  {formatShopCount(count)} · archived
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('approved')}
                className="press-tactile rounded-full bg-[#09090B] px-3 py-1.5 text-[11px] font-medium text-[#F59E0B] lg:text-[#D1FADF]"
              >
                Reassign
              </button>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-[#22C55E]/25 bg-[#1C2F27]/70 p-3.5 text-xs lg:bg-[#ECFDF5]">
        <p className="tabular-mono text-[10px] font-bold uppercase tracking-wider text-[#4ADE80] lg:text-[#15803D]">
          Zero-Breakage Guarantee
        </p>
        <p className="mt-1 text-[#D1FADF] lg:text-[#065F46]">
          Archiving a zone never breaks existing buyer profiles. Old zone labels remain visible until reassigned.
        </p>
      </div>
    </div>
  );

  return (
    <AdminDesktopShell pendingCount={pendingCount}>
      <div
        {...swipeHandlers}
        style={swipeStyle}
        className="obsidian-canvas transition-dissolve min-h-screen px-5 pb-36 pt-6 text-white safe-top lg:bg-[#F4F4F5] lg:bg-none lg:px-8 lg:pb-10 lg:pt-7 lg:text-[#111111]"
      >
        <div className="mx-auto max-w-md lg:max-w-none">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em]">Buyers &amp; Zones</h1>
              <p className="mt-1 text-xs text-zinc-400 lg:text-zinc-500">
                Approve bookstore accounts and manage delivery zones.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyJoin}
              className="press-tactile hidden items-center gap-1.5 rounded-full bg-[#09090B] px-4 py-2.5 text-xs font-semibold text-[#D1FADF] lg:inline-flex"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedJoin ? 'Copied /join link!' : 'Copy Invite Link'}
            </button>
          </div>

          {/* Mobile 3-tab segmented toggle | Desktop 2-tab toggle (Zones sits in right panel!) */}
          <div className="obsidian-ring mt-5 grid grid-cols-3 rounded-full bg-[#141417] p-1 lg:max-w-xs lg:grid-cols-2 lg:border-zinc-200 lg:bg-white">
            <button
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                setTab('pending');
              }}
              className={`press-tactile rounded-full py-2.5 text-xs font-semibold transition-colors ${
                tab === 'pending'
                  ? 'bg-white text-[#09090B] lg:bg-[#09090B] lg:text-white'
                  : 'text-zinc-300 hover:text-white lg:text-zinc-600 lg:hover:text-[#111111]'
              }`}
            >
              Pending <span className="tabular-mono ml-0.5 opacity-80">{pendingCount}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                setTab('approved');
              }}
              className={`press-tactile rounded-full py-2.5 text-xs font-semibold transition-colors ${
                tab === 'approved'
                  ? 'bg-white text-[#09090B] lg:bg-[#09090B] lg:text-white'
                  : 'text-zinc-300 hover:text-white lg:text-zinc-600 lg:hover:text-[#111111]'
              }`}
            >
              Approved <span className="tabular-mono ml-0.5 opacity-80">{approvedCount}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                setTab('zones');
              }}
              className={`press-tactile rounded-full py-2.5 text-xs font-semibold transition-colors lg:hidden ${
                tab === 'zones' ? 'bg-white text-[#09090B]' : 'text-zinc-300 hover:text-white'
              }`}
            >
              Zones <span className="tabular-mono ml-0.5 opacity-80">{zones.length}</span>
            </button>
          </div>

          {errorMsg && (
            <p className="mt-4 rounded-xl bg-[#EF4444]/15 px-3.5 py-2.5 text-xs text-[#FCA5A5] lg:bg-[#FEE2E2] lg:text-[#B91C1C]">
              {errorMsg}
            </p>
          )}

          <div className="mt-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
            {/* Left Column: Buyers List (hidden on mobile when Zones tab is active) */}
            <div className={`${tab === 'zones' ? 'hidden lg:block' : 'block'} lg:col-span-7`}>
              <div className="space-y-3">
                {loading ? (
                  [1, 2].map((i) => (
                    <div key={i} className="shimmer-dark h-28 rounded-2xl lg:bg-white" />
                  ))
                ) : filtered.length === 0 ? (
                  <div className="obsidian-ring flex flex-col items-center rounded-3xl bg-[#141417] px-6 py-12 text-center lg:border-zinc-200 lg:bg-white">
                    <Users className="mb-3 h-7 w-7 text-zinc-400" strokeWidth={1.5} />
                    <p className="text-sm font-medium text-zinc-200 lg:text-[#111111]">
                      {tab === 'pending' ? 'No pending requests' : 'No approved buyers yet'}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400 lg:text-zinc-500">
                      Invite bookstores using your shareable join page.
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyJoin}
                      className="press-tactile mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#D1FADF] px-4 py-2 text-xs font-semibold text-[#09090B]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedJoin ? 'Copied /join link!' : 'Copy /join Link'}
                    </button>
                  </div>
                ) : (
                  filtered.map((buyer) => {
                    const currentZone = buyer.zone || zones[0] || 'General';
                    const isArchivedZone = Boolean(buyer.zone && !zones.includes(buyer.zone));
                    return (
                      <div
                        key={buyer.id}
                        className="obsidian-ring rounded-2xl bg-[#141417] p-4 lg:border-zinc-200 lg:bg-white"
                      >
                        <div className="flex items-start gap-3">
                          {buyer.avatar_url ? (
                            <img
                              src={buyer.avatar_url}
                              alt={buyer.full_name}
                              className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-white/15 lg:ring-zinc-200"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-[#D1FADF] lg:bg-[#1C2F27]">
                              {(buyer.shop_name || buyer.full_name || buyer.email || 'B')
                                .split(/\s+/)
                                .map((w) => w[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h2 className="truncate text-sm font-semibold text-white lg:text-[#111111]">
                                {buyer.shop_name || 'Unnamed Shop'}
                              </h2>
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  buyer.status === 'approved'
                                    ? 'bg-[#22C55E]'
                                    : buyer.status === 'blocked'
                                      ? 'bg-[#EF4444]'
                                      : 'bg-[#F59E0B]'
                                }`}
                                title={buyer.status}
                              />
                            </div>
                            <p className="truncate text-xs text-zinc-400 lg:text-zinc-600">
                              {buyer.full_name || buyer.email}
                            </p>
                            {buyer.phone && (
                              <p className="tabular-mono mt-0.5 text-[11px] text-zinc-400 lg:text-zinc-500">
                                {buyer.phone}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-2">
                          <select
                            aria-label={`Zone for ${buyer.shop_name || buyer.full_name}`}
                            value={currentZone}
                            disabled={updatingId === buyer.id}
                            onChange={(e) => updateZone(buyer.id, e.target.value)}
                            className={`obsidian-ring rounded-full bg-[#09090B] px-3 py-2 text-xs outline-none lg:border-zinc-200 lg:bg-[#F4F4F5] ${
                              isArchivedZone ? 'text-[#F59E0B] lg:text-[#92400E]' : 'text-zinc-200 lg:text-[#111111]'
                            }`}
                          >
                            {isArchivedZone && (
                              <option value={buyer.zone!}>{buyer.zone} (archived)</option>
                            )}
                            {zones.map((z) => (
                              <option key={z} value={z}>
                                {z}
                              </option>
                            ))}
                          </select>

                          <div className="flex items-center gap-2">
                            {buyer.status !== 'blocked' && (
                              <button
                                type="button"
                                disabled={updatingId === buyer.id}
                                onClick={() => updateStatus(buyer.id, 'blocked')}
                                className="press-tactile flex items-center gap-1 rounded-full border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-xs font-medium text-[#FCA5A5] disabled:opacity-50 lg:bg-[#FEE2E2] lg:text-[#B91C1C]"
                              >
                                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                                Block
                              </button>
                            )}
                            {buyer.status !== 'approved' && (
                              <button
                                type="button"
                                disabled={updatingId === buyer.id}
                                onClick={() => updateStatus(buyer.id, 'approved')}
                                className="press-tactile flex items-center gap-1 rounded-full bg-[#22C55E] px-3.5 py-2 text-xs font-semibold text-[#09090B] disabled:opacity-50"
                              >
                                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                                Approve
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Mobile Zones Tab content */}
            {tab === 'zones' && <div className="lg:hidden">{zonesManagerPanel}</div>}

            {/* Desktop Persistent Right Panel: Zones Manager */}
            <aside className="hidden lg:sticky lg:top-6 lg:col-span-5 lg:block">
              <div className="rounded-3xl bg-white p-5 ring-1 ring-zinc-200">
                <h2 className="mb-3 text-base font-semibold tracking-[-0.02em] text-[#111111]">
                  Delivery Zones ({zones.length})
                </h2>
                {zonesManagerPanel}
              </div>
            </aside>
          </div>
        </div>

        <div className="lg:hidden">
          <FloatingDock mode="admin" pendingCount={pendingCount} />
        </div>
      </div>
    </AdminDesktopShell>
  );
}
