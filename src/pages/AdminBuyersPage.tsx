import { useCallback, useEffect, useState } from 'react';
import { Check, X, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { FloatingDock } from '@/components/FloatingDock';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { DEFAULT_ZONES, type Profile, type UserStatus } from '@/types/billio';

export function AdminBuyersPage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'approved' ? 'approved' : 'pending';
  const [tab, setTab] = useState<'pending' | 'approved'>(initialTab);
  const [buyers, setBuyers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadBuyers = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'buyer')
      .order('created_at', { ascending: false });
    if (data) setBuyers(data as Profile[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadBuyers();
  }, [loadBuyers]);

  const updateStatus = async (id: string, status: UserStatus) => {
    setUpdatingId(id);
    const { error } = await supabase.from('profiles').update({ status }).eq('id', id);
    if (!error) {
      setBuyers((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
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

  const filtered = buyers.filter((b) =>
    tab === 'pending' ? b.status === 'pending' || b.status === 'blocked' : b.status === 'approved'
  );
  const pendingCount = buyers.filter((b) => b.status === 'pending').length;
  const approvedCount = buyers.filter((b) => b.status === 'approved').length;

  return (
    <div className="obsidian-canvas transition-dissolve min-h-screen px-5 pb-28 pt-6 text-white safe-top">
      <div className="mx-auto max-w-md">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Buyers</h1>
        <p className="mt-1 text-xs text-zinc-400">Approve bookstore accounts and manage zones.</p>

        {/* Segmented Toggle */}
        <div className="obsidian-ring mt-5 grid grid-cols-2 rounded-full bg-[#141417] p-1">
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={`rounded-full py-2.5 text-xs font-semibold transition-colors ${
              tab === 'pending' ? 'bg-white text-[#09090B]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Pending <span className="tabular-mono ml-1 opacity-70">{pendingCount}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('approved')}
            className={`rounded-full py-2.5 text-xs font-semibold transition-colors ${
              tab === 'approved' ? 'bg-white text-[#09090B]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Approved <span className="tabular-mono ml-1 opacity-70">{approvedCount}</span>
          </button>
        </div>

        {/* Buyer Cards */}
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
            filtered.map((buyer) => (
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

                {/* Editable Zone + Actions */}
                <div className="mt-4 flex items-center justify-between gap-2">
                  <select
                    aria-label={`Zone for ${buyer.shop_name || buyer.full_name}`}
                    value={buyer.zone || DEFAULT_ZONES[0]}
                    disabled={updatingId === buyer.id}
                    onChange={(e) => updateZone(buyer.id, e.target.value)}
                    className="obsidian-ring rounded-full bg-[#09090B] px-3 py-2 text-xs text-zinc-200 outline-none"
                  >
                    {DEFAULT_ZONES.map((z) => (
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
            ))
          )}
        </div>
      </div>

      <FloatingDock mode="admin" />
    </div>
  );
}
