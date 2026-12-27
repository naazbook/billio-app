import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, X, Users, Plus, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { FloatingDock } from '@/components/FloatingDock';
import { fetchZonesConfig, isSupabaseConfigured, saveZonesConfig, supabase } from '@/lib/supabase';
import { type Profile, type UserStatus } from '@/types/billio';

type BuyersTab = 'pending' | 'approved' | 'zones';

export function AdminBuyersPage() {
  const [searchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const initialTab: BuyersTab =
    rawTab === 'approved' ? 'approved' : rawTab === 'zones' ? 'zones' : 'pending';

  const [tab, setTab] = useState<BuyersTab>(initialTab);
  const [buyers, setBuyers] = useState<Profile[]>([]);
  const [zones, setZones] = useState<string[]>([]);
  const [newZone, setNewZone] = useState('');
  const [zoneStatus, setZoneStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [{ data }, loadedZones] = await Promise.all([
      supabase.from('profiles').select('*').eq('role', 'buyer').order('created_at', { ascending: false }),
      fetchZonesConfig(),
    ]);
    if (data) setBuyers(data as Profile[]);
    setZones(loadedZones);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateStatus = async (id: string, status: UserStatus) => {
    setUpdatingId(id);
    const { error } = await supabase.from('profiles').update({ status }).eq('id', id);
    if (!error) {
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
    const { error } = await supabase.from('profiles').update({ zone }).eq('id', id);
    if (!error) {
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
    setZones(next);
    setNewZone('');
    setZoneStatus('Zone added');
    setTimeout(() => setZoneStatus(null), 2000);
  };

  const handleRemoveZone = async (zoneName: string) => {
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
    setZones(next);
    setZoneStatus('Zone archived (existing buyers keep label)');
    setTimeout(() => setZoneStatus(null), 2500);
  };

  const buyerCountByZone = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of buyers) {
      if (b.zone) map.set(b.zone, (map.get(b.zone) ?? 0) + 1);
    }
    return map;
  }, [buyers]);

  // Any zone still used by buyers that is no longer in app_config.zones
  const archivedZones = useMemo(() => {
    const activeSet = new Set(zones);
    return Array.from(buyerCountByZone.keys()).filter((z) => !activeSet.has(z));
  }, [zones, buyerCountByZone]);

  const filtered = buyers.filter((b) =>
    tab === 'pending' ? b.status === 'pending' || b.status === 'blocked' : b.status === 'approved'
  );
  const pendingCount = buyers.filter((b) => b.status === 'pending').length;
  const approvedCount = buyers.filter((b) => b.status === 'approved').length;

  return (
    <div className="obsidian-canvas transition-dissolve min-h-screen px-5 pb-28 pt-6 text-white safe-top">
      <div className="mx-auto max-w-md">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Buyers</h1>
        <p className="mt-1 text-xs text-zinc-400">Approve bookstore accounts and manage delivery zones.</p>

        {/* Segmented Toggle (Pending | Approved | Zones) */}
        <div className="obsidian-ring mt-5 grid grid-cols-3 rounded-full bg-[#141417] p-1">
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={`rounded-full py-2.5 text-xs font-semibold transition-colors ${
              tab === 'pending' ? 'bg-white text-[#09090B]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Pending <span className="tabular-mono ml-0.5 opacity-70">{pendingCount}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('approved')}
            className={`rounded-full py-2.5 text-xs font-semibold transition-colors ${
              tab === 'approved' ? 'bg-white text-[#09090B]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Approved <span className="tabular-mono ml-0.5 opacity-70">{approvedCount}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('zones')}
            className={`rounded-full py-2.5 text-xs font-semibold transition-colors ${
              tab === 'zones' ? 'bg-white text-[#09090B]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Zones <span className="tabular-mono ml-0.5 opacity-70">{zones.length}</span>
          </button>
        </div>

        {/* Zones Manager Tab (Figma U04) */}
        {tab === 'zones' ? (
          <div className="mt-5 space-y-3">
            <p className="text-xs text-zinc-400">
              Group bookstores by route, market, or delivery day (e.g. Daryaganj, Monday Route).
            </p>

            <div className="flex gap-2">
              <input
                type="text"
                value={newZone}
                onChange={(e) => setNewZone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAddZone();
                }}
                placeholder="e.g. Friday Route..."
                className="obsidian-ring flex-1 rounded-full bg-[#141417] px-4 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-white/40"
              />
              <button
                type="button"
                onClick={handleAddZone}
                className="inline-flex items-center gap-1 rounded-full bg-[#D1FADF] px-4 py-2.5 text-xs font-semibold text-[#09090B]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Add
              </button>
            </div>

            {zoneStatus && (
              <p className="rounded-xl bg-[#22C55E]/15 px-3 py-2 text-xs text-[#4ADE80]">
                {zoneStatus}
              </p>
            )}

            <div className="space-y-2">
              {zones.map((z) => (
                <div
                  key={z}
                  className="obsidian-ring flex items-center justify-between rounded-2xl bg-[#141417] px-4 py-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{z}</p>
                    <p className="tabular-mono text-[11px] text-zinc-400">
                      {buyerCountByZone.get(z) ?? 0} {(buyerCountByZone.get(z) ?? 0) === 1 ? 'shop' : 'shops'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveZone(z)}
                    aria-label={`Archive ${z}`}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#09090B] text-zinc-400 hover:text-[#EF4444]"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.6} />
                  </button>
                </div>
              ))}

              {archivedZones.map((az) => (
                <div
                  key={az}
                  className="flex items-center justify-between rounded-2xl border border-[#F59E0B]/35 bg-[#141417]/70 px-4 py-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#F59E0B]">{az}</p>
                    <p className="tabular-mono text-[11px] text-zinc-400">
                      {buyerCountByZone.get(az) ?? 0} shops · archived
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('approved')}
                    className="rounded-full bg-[#09090B] px-3 py-1.5 text-[11px] font-medium text-[#F59E0B]"
                  >
                    Reassign
                  </button>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-[#22C55E]/25 bg-[#1C2F27]/70 p-3.5 text-xs">
              <p className="tabular-mono text-[10px] font-bold uppercase tracking-wider text-[#4ADE80]">
                Zero-Breakage Guarantee
              </p>
              <p className="mt-1 text-[#D1FADF]">
                Archiving a zone never breaks existing buyer profiles. Old zone labels remain visible until reassigned.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {loading ? (
              [1, 2].map((i) => (
                <div key={i} className="h-32 animate-pulse rounded-2xl bg-[#141417]" />
              ))
            ) : filtered.length === 0 ? (
              <div className="obsidian-ring flex flex-col items-center rounded-3xl bg-[#141417] px-6 py-12 text-center">
                <Users className="mb-3 h-7 w-7 text-zinc-500" strokeWidth={1.5} />
                <p className="text-sm font-medium text-zinc-200">
                  {tab === 'pending' ? 'No pending requests' : 'No approved buyers yet'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Share your <span className="tabular-mono text-zinc-300">/join</span> link to onboard bookstores.
                </p>
              </div>
            ) : (
              filtered.map((buyer) => {
                const currentZone = buyer.zone || zones[0] || 'General';
                const isArchivedZone = Boolean(buyer.zone && !zones.includes(buyer.zone));
                return (
                  <div
                    key={buyer.id}
                    className="obsidian-ring rounded-2xl bg-[#141417] p-4"
                  >
                    <div className="flex items-start gap-3">
                      {buyer.avatar_url ? (
                        <img
                          src={buyer.avatar_url}
                          alt={buyer.full_name}
                          className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold">
                          {(buyer.full_name || buyer.email || 'B').charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="truncate text-sm font-semibold text-white">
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
                        <p className="truncate text-xs text-zinc-400">{buyer.full_name || buyer.email}</p>
                        {buyer.phone && (
                          <p className="tabular-mono mt-0.5 text-[11px] text-zinc-500">{buyer.phone}</p>
                        )}
                      </div>
                    </div>

                    {/* Editable Zone (preserves archived zone visibly) + Actions */}
                    <div className="mt-4 flex items-center justify-between gap-2">
                      <select
                        aria-label={`Zone for ${buyer.shop_name || buyer.full_name}`}
                        value={currentZone}
                        disabled={updatingId === buyer.id}
                        onChange={(e) => updateZone(buyer.id, e.target.value)}
                        className={`obsidian-ring rounded-full bg-[#09090B] px-3 py-2 text-xs outline-none ${
                          isArchivedZone ? 'text-[#F59E0B]' : 'text-zinc-200'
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
                            className="flex items-center gap-1 rounded-full border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-xs font-medium text-[#EF4444] transition-transform active:scale-95 disabled:opacity-50"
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
                            className="flex items-center gap-1 rounded-full bg-[#22C55E] px-3.5 py-2 text-xs font-semibold text-[#09090B] transition-transform active:scale-95 disabled:opacity-50"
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
        )}
      </div>

      <FloatingDock mode="admin" />
    </div>
  );
}
