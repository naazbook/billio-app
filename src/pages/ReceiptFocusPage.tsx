import { useEffect, useState } from 'react';
import { ArrowLeft, Download, ZoomIn, ZoomOut, CheckCircle2, Loader2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useSwipeDownDismiss } from '@/hooks/useGestures';
import { saveImageToGallery } from '@/hooks/useMedia';
import { createReceiptSignedUrl, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { triggerHaptic } from '@/lib/platform';
import type { Receipt } from '@/types/billio';

export function ReceiptFocusPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { dragY, dragging, handlers: dismissHandlers } = useSwipeDownDismiss(() => navigate(-1));
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error: recErr } = await supabase
        .from('receipts')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (cancelled) return;
      if (recErr || !data) {
        setError('Receipt not found or access denied.');
        setLoading(false);
        return;
      }

      const rec = data as Receipt;
      setReceipt(rec);

      const url = await createReceiptSignedUrl(rec.image_path, 3600);
      if (!cancelled) setSignedUrl(url);

      // Automatically mark read_at = now() for buyers
      if (user?.id && profile?.role === 'buyer') {
        await supabase
          .from('receipt_recipients')
          .update({ read_at: new Date().toISOString() })
          .eq('receipt_id', rec.id)
          .eq('user_id', user.id)
          .is('read_at', null);
      }

      if (!cancelled) setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [id, user?.id, profile?.role]);

  const handleDownload = async () => {
    if (!signedUrl || !receipt) return;
    setDownloading(true);
    setDownloadStatus(null);
    try {
      const safeName = `billio-${receipt.order_no || receipt.id.slice(0, 8)}.jpg`.replace(/[^a-zA-Z0-9._-]/g, '-');
      const result = await saveImageToGallery(signedUrl, safeName);
      setDownloadStatus(result === 'saved' ? 'Saved to Billio folder' : 'Downloaded');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      style={{
        transform: dragging ? `translate3d(0, ${dragY}px, 0)` : undefined,
        opacity: dragging ? Math.max(0.55, 1 - dragY / 280) : undefined,
        transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out',
      }}
      className="obsidian-emerald-card transition-sheet-up flex min-h-screen flex-col text-white"
    >
      {/* Header / Swipe-Down Handle */}
      <header {...dismissHandlers} className="flex flex-col px-5 pt-3 pb-4 safe-top">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              navigate(-1);
            }}
            aria-label="Go back"
            className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <span className="tabular-mono text-sm font-medium text-zinc-200">
            {receipt?.order_no ? `#${receipt.order_no}` : 'Receipt'}
          </span>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setZoomed((z) => !z);
            }}
            aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
            className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full"
          >
            {zoomed ? (
              <ZoomOut className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <ZoomIn className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Zoomable Receipt Photo (Native pinch-zoom + double-tap toggle) */}
      <div className="flex-1 overflow-auto px-4 pb-6">
        {loading ? (
          <div className="flex h-96 items-center justify-center rounded-3xl bg-[#141417]">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-400" strokeWidth={1.5} />
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-6 text-center text-sm text-[#EF4444]">
            {error}
          </div>
        ) : signedUrl ? (
          <div
            onDoubleClick={() => {
              triggerHaptic(8);
              setZoomed((z) => !z);
            }}
            onClick={() => setZoomed((z) => !z)}
            className="obsidian-ring pinch-zoom-surface overflow-auto rounded-3xl bg-[#141417] p-1"
          >
            <img
              src={signedUrl}
              alt={`Receipt ${receipt?.order_no || ''}`}
              decoding="async"
              className={`mx-auto rounded-2xl transition-transform duration-200 ${
                zoomed ? 'w-[175%] max-w-none cursor-zoom-out' : 'w-full cursor-zoom-in object-contain'
              }`}
            />
          </div>
        ) : null}
      </div>

      {/* Bottom White Sheet Metadata & Save */}
      {receipt && (
        <div className="rounded-t-[32px] bg-white px-6 pb-8 pt-6 text-[#111111] safe-bottom">
          <div className="mx-auto max-w-md">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Order No.</p>
                <p className="tabular-mono text-lg font-semibold text-[#111111]">
                  {receipt.order_no ? `#${receipt.order_no}` : '—'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Amount</p>
                <p className="tabular-mono text-xl font-semibold text-[#111111]">
                  {receipt.amount || '—'}
                </p>
              </div>
            </div>

            {receipt.summary_text && (
              <p className="mt-3 rounded-2xl bg-[#F4F4F5] p-3.5 text-sm text-zinc-700">
                {receipt.summary_text}
              </p>
            )}

            <button
              type="button"
              disabled={!signedUrl || downloading}
              onClick={handleDownload}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#09090B] px-5 py-4 text-sm font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              ) : (
                <Download className="h-4 w-4" strokeWidth={1.75} />
              )}
              Download to Gallery
            </button>

            {downloadStatus && (
              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-xs font-medium text-[#15803D]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" strokeWidth={1.75} />
                {downloadStatus}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
