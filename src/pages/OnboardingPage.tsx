import { FormEvent, useEffect, useState } from 'react';
import { Store, MapPin, Phone, ArrowRight } from 'lucide-react';
import { BillioLogo } from '@/components/BillioLogo';
import { useAuth } from '@/context/AuthContext';
import { fetchZonesConfig } from '@/lib/supabase';
import { DEFAULT_ZONES } from '@/types/billio';

export function OnboardingPage() {
  const { profile, updateOnboarding } = useAuth();
  const [zones, setZones] = useState<string[]>([...DEFAULT_ZONES]);
  const [shopName, setShopName] = useState(profile?.shop_name ?? '');
  const [zone, setZone] = useState(profile?.zone ?? DEFAULT_ZONES[0]);
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchZonesConfig().then((loaded) => {
      if (loaded.length > 0) {
        setZones(loaded);
        if (!profile?.zone) setZone(loaded[0]);
      }
    });
  }, [profile?.zone]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) {
      setError('Please enter your bookstore or shop name.');
      return;
    }
    setSaving(true);
    setError(null);
    const res = await updateOnboarding({ shop_name: shopName, zone, phone });
    if (res.error) setError(res.error);
    setSaving(false);
  };

  return (
    <div className="obsidian-canvas transition-push-left flex min-h-screen flex-col justify-between text-white">
      <div className="px-6 pt-12 pb-6 safe-top">
        <div className="flex items-center gap-3">
          <BillioLogo size={44} />
          <div>
            <p className="text-xs uppercase tracking-widest text-zinc-500">Step 1 of 1</p>
            <h1 className="text-2xl font-semibold tracking-[-0.02em]">Shop Details</h1>
          </div>
        </div>
        <p className="mt-4 max-w-xs text-sm text-zinc-400">
          Tell your distributor which bookstore and zone you belong to so receipts reach you accurately.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-t-[32px] bg-white px-6 pb-8 pt-7 text-[#111111] safe-bottom"
      >
        <div className="mx-auto max-w-sm space-y-4">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-600">
              <Store className="h-3.5 w-3.5" strokeWidth={1.5} />
              Shop / Bookstore Name *
            </label>
            <input
              type="text"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="e.g. Horizon Book Depot"
              className="w-full rounded-2xl bg-[#F4F4F5] px-4 py-3.5 text-sm text-[#111111] outline-none ring-1 ring-transparent focus:ring-[#09090B]"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-600">
              <MapPin className="h-3.5 w-3.5" strokeWidth={1.5} />
              Delivery Zone *
            </label>
            <div className="flex flex-wrap gap-2">
              {zones.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZone(z)}
                  className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                    zone === z
                      ? 'bg-[#09090B] text-white'
                      : 'bg-[#F4F4F5] text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  {z}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-600">
              <Phone className="h-3.5 w-3.5" strokeWidth={1.5} />
              Phone (Optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="tabular-mono w-full rounded-2xl bg-[#F4F4F5] px-4 py-3.5 text-sm text-[#111111] outline-none ring-1 ring-transparent focus:ring-[#09090B]"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]">{error}</p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#09090B] px-5 py-4 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Submit for Approval'}
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </form>
    </div>
  );
}
