import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Camera, Loader2, Send, Check, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { captureReceiptImage } from '@/hooks/useMedia';
import { useSwipeDownDismiss } from '@/hooks/useGestures';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { triggerHaptic } from '@/lib/platform';
import type { OcrResult, Profile } from '@/types/billio';

async function extractFunctionError(err: unknown): Promise<string> {
  if (err && typeof err === 'object' && 'context' in err) {
    const ctx = (err as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = (await ctx.clone().json()) as { error?: string; message?: string };
        if (body.error) return body.error;
        if (body.message) return body.message;
      } catch {
        // fall through
      }
    }
  }
  return err instanceof Error ? err.message : 'Edge Function request failed.';
}

export function AdminScanPage() {
  const navigate = useNavigate();
  const { dragY, dragging, handlers: dismissHandlers } = useSwipeDownDismiss(() => navigate('/admin'));
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [orderNo, setOrderNo] = useState('');
  const [amount, setAmount] = useState('');
  const [summaryText, setSummaryText] = useState('');

  const [buyers, setBuyers] = useState<Profile[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [busyStep, setBusyStep] = useState<'idle' | 'uploading' | 'ocr' | 'sending'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase
      .from('profiles')
      .select('*')
      .eq('role', 'buyer')
      .eq('status', 'approved')
      .order('shop_name', { ascending: true })
      .then(({ data }) => {
        if (data) setBuyers(data as Profile[]);
      });
  }, []);

  const zones = useMemo(() => {
    const set = new Set<string>();
    for (const b of buyers) {
      if (b.zone) set.add(b.zone);
    }
    return Array.from(set).sort();
  }, [buyers]);

  const handleCapture = async () => {
    setError(null);
    try {
      const captured = await captureReceiptImage();
      if (!captured) return;

      setPreviewUrl(captured.previewUrl);

      if (!isSupabaseConfigured) {
        setOrderNo('BL-1042');
        setAmount('$245.00');
        setSummaryText('Demo mode — connect Supabase for live OCR');
        return;
      }

      setBusyStep('uploading');
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const path = `receipts/${fileName}`;

      const { error: uploadErr } = await supabase.storage
        .from('receipt-images')
        .upload(path, captured.blob, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (uploadErr) throw uploadErr;
      setImagePath(path);

      setBusyStep('ocr');
      const { data: sess } = await supabase.auth.getSession();
      const { data, error: fnErr } = await supabase.functions.invoke<OcrResult>('ocr-extract', {
        body: { image_path: path },
        headers: sess.session?.access_token
          ? { Authorization: `Bearer ${sess.session.access_token}` }
          : undefined,
      });

      if (fnErr) {
        const detail = await extractFunctionError(fnErr);
        setError(`OCR unavailable (${detail}) — please fill in details manually.`);
      } else if (data) {
        setOrderNo(data.order_no ?? '');
        setAmount(data.amount ?? '');
        setSummaryText(data.summary_text ?? '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to capture or upload receipt.');
    } finally {
      setBusyStep('idle');
    }
  };

  const toggleZone = (zone: string) => {
    const inZone = buyers.filter((b) => b.zone === zone).map((b) => b.id);
    const allSelected = inZone.every((id) => selectedIds.has(id));
    const next = new Set(selectedIds);
    for (const id of inZone) {
      if (allSelected) next.delete(id);
      else next.add(id);
    }
    setSelectedIds(next);
  };

  const toggleBuyer = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const handleDispatch = async () => {
    if (!imagePath) {
      setError('Capture a receipt photo first.');
      return;
    }
    if (selectedIds.size === 0) {
      setError('Select at least one zone or buyer.');
      return;
    }

    setBusyStep('sending');
    setError(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const { error: fnErr } = await supabase.functions.invoke('dispatch-receipt', {
        body: {
          order_no: orderNo,
          amount,
          summary_text: summaryText,
          image_path: imagePath,
          recipient_ids: Array.from(selectedIds),
        },
        headers: sess.session?.access_token
          ? { Authorization: `Bearer ${sess.session.access_token}` }
          : undefined,
      });
      if (fnErr) {
        const detail = await extractFunctionError(fnErr);
        throw new Error(detail);
      }
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dispatch receipt.');
    } finally {
      setBusyStep('idle');
    }
  };

  return (
    <div
      style={{
        transform: dragging ? `translate3d(0, ${dragY}px, 0)` : undefined,
        opacity: dragging ? Math.max(0.55, 1 - dragY / 280) : undefined,
        transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out',
      }}
      className="obsidian-emerald-card transition-sheet-up min-h-screen px-5 pb-12 pt-3 text-white safe-top safe-bottom"
    >
      <div className="mx-auto max-w-md">
        {/* Swipe-Down Handle + Header */}
        <div {...dismissHandlers} className="pb-2">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                navigate('/admin');
              }}
              aria-label="Back to feed"
              className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
            <h1 className="text-base font-semibold tracking-[-0.02em]">Scan &amp; Dispatch</h1>
            <div className="w-11" />
          </div>
        </div>

        {/* 1. Receipt Capture Card */}
        <button
          type="button"
          onClick={handleCapture}
          disabled={busyStep !== 'idle'}
          className="obsidian-ring relative mt-6 flex h-56 w-full flex-col items-center justify-center overflow-hidden rounded-3xl bg-[#141417] transition-transform active:scale-[0.99]"
        >
          {previewUrl ? (
            <>
              <img src={previewUrl} alt="Captured receipt" className="h-full w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-black/65 py-2.5 text-xs font-medium backdrop-blur-sm">
                <Camera className="h-3.5 w-3.5" strokeWidth={1.5} />
                Tap to retake
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#09090B]">
                <Camera className="h-6 w-6" strokeWidth={1.5} />
              </div>
              <p className="text-sm font-medium text-white">Tap to Scan Receipt</p>
              <p className="text-xs text-zinc-500">Compressed automatically to max 1200px JPEG</p>
            </div>
          )}

          {(busyStep === 'uploading' || busyStep === 'ocr') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 backdrop-blur-sm">
              <Loader2 className="h-6 w-6 animate-spin text-white" strokeWidth={1.5} />
              <span className="text-xs font-medium">
                {busyStep === 'uploading' ? 'Uploading receipt...' : 'Extracting fields with OCR...'}
              </span>
            </div>
          )}
        </button>

        {/* 2. Dark #141417 OCR Review Inputs */}
        <div className="mt-6 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Extracted Details (Editable)</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-500">Order #</label>
              <input
                type="text"
                value={orderNo}
                onChange={(e) => setOrderNo(e.target.value)}
                placeholder="BL-1042"
                className="tabular-mono obsidian-ring w-full rounded-2xl bg-[#141417] px-3.5 py-3 text-sm text-white placeholder-zinc-600 outline-none focus:border-white/40"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-500">Amount</label>
              <input
                type="text"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="$0.00"
                className="tabular-mono obsidian-ring w-full rounded-2xl bg-[#141417] px-3.5 py-3 text-sm text-white placeholder-zinc-600 outline-none focus:border-white/40"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-zinc-500">Summary</label>
            <input
              type="text"
              value={summaryText}
              onChange={(e) => setSummaryText(e.target.value)}
              placeholder="e.g. 12 boxes Fiction Hardcover, 4 textbooks"
              className="obsidian-ring w-full rounded-2xl bg-[#141417] px-3.5 py-3 text-sm text-white placeholder-zinc-600 outline-none focus:border-white/40"
            />
          </div>
        </div>

        {/* 3. Zone Chips & Buyer Toggle */}
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Recipients</span>
            <span className="tabular-mono text-xs text-zinc-300">{selectedIds.size} selected</span>
          </div>

          {zones.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {zones.map((zone) => {
                const inZone = buyers.filter((b) => b.zone === zone);
                const allSelected = inZone.length > 0 && inZone.every((b) => selectedIds.has(b.id));
                return (
                  <button
                    key={zone}
                    type="button"
                    onClick={() => toggleZone(zone)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      allSelected
                        ? 'bg-white text-[#09090B]'
                        : 'frosted-btn text-zinc-300'
                    }`}
                  >
                    {zone} ({inZone.length})
                  </button>
                );
              })}
            </div>
          )}

          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {buyers.length === 0 ? (
              <div className="obsidian-ring rounded-2xl bg-[#141417] p-4 text-center text-xs text-zinc-500">
                No approved buyers yet. Approve buyers in the Buyers tab first.
              </div>
            ) : (
              buyers.map((buyer) => {
                const selected = selectedIds.has(buyer.id);
                return (
                  <button
                    key={buyer.id}
                    type="button"
                    onClick={() => toggleBuyer(buyer.id)}
                    className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-3 text-left transition-colors ${
                      selected
                        ? 'bg-white text-[#09090B]'
                        : 'obsidian-ring bg-[#141417] text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {buyer.shop_name || buyer.full_name || buyer.email}
                      </p>
                      <p className={`text-[11px] ${selected ? 'text-zinc-600' : 'text-zinc-500'}`}>
                        {buyer.zone || 'No zone'} · {buyer.full_name}
                      </p>
                    </div>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        selected ? 'bg-[#09090B] text-white' : 'border border-white/20'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" strokeWidth={2} />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-xl bg-[#EF4444]/15 px-3 py-2 text-xs text-[#EF4444]">{error}</p>
        )}

        {/* Primary Dispatch CTA */}
        <button
          type="button"
          onClick={handleDispatch}
          disabled={busyStep !== 'idle'}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-4 text-sm font-semibold text-[#09090B] transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {busyStep === 'sending' ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
          ) : (
            <Send className="h-4 w-4" strokeWidth={1.75} />
          )}
          {busyStep === 'sending' ? 'Dispatching...' : 'Send Receipt Now'}
        </button>
      </div>
    </div>
  );
}
