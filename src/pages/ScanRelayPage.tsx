import { useState } from 'react';
import { Camera, CheckCircle2, Loader2, ArrowLeft } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { captureReceiptImage } from '@/hooks/useMedia';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { triggerHaptic } from '@/lib/platform';

export function ScanRelayPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleSnapAndSend = async () => {
    if (!sessionId || !isSupabaseConfigured) return;
    setError(null);
    try {
      const captured = await captureReceiptImage();
      if (!captured) return;

      setBusy(true);
      const fileName = `relay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      const path = `receipts/${fileName}`;

      const { error: uploadErr } = await supabase.storage
        .from('receipt-images')
        .upload(path, captured.blob, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (uploadErr) throw uploadErr;

      const channel = supabase.channel(`billio-relay-${sessionId}`);
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Relay connection timed out')), 8000);
        channel.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            clearTimeout(timeout);
            await channel.send({
              type: 'broadcast',
              event: 'receipt_uploaded',
              payload: { image_path: path },
            });
            resolve();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            clearTimeout(timeout);
            reject(new Error('Unable to reach desktop session'));
          }
        });
      });

      void supabase.removeChannel(channel);
      triggerHaptic(18);
      setSentCount((c) => c + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to relay receipt.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="obsidian-emerald-card transition-dissolve flex min-h-screen flex-col items-center justify-between px-6 pb-10 pt-10 text-center text-white safe-top safe-bottom">
      <div className="flex flex-col items-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#22C55E]/35 bg-[#1C2F27] px-4 py-1.5 text-[11px] font-semibold text-[#D1FADF]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#4ADE80]" />
          <span className="tabular-mono">LINKED · RELAY-{sessionId}</span>
        </div>

        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.02em]">Live Phone Scanner</h1>
        <p className="mt-2 max-w-xs text-xs text-zinc-400">
          Snap an invoice below. It compresses to 1200px JPEG and beams straight to your PC screen for OCR.
        </p>
      </div>

      <div className="flex flex-col items-center gap-5">
        <button
          type="button"
          disabled={busy}
          onClick={handleSnapAndSend}
          className="press-tactile flex h-40 w-40 items-center justify-center rounded-full border-2 border-[#D1FADF]/35 bg-[#1C2F27]/60 disabled:opacity-60"
        >
          <span className="flex h-[118px] w-[118px] flex-col items-center justify-center gap-1 rounded-full bg-[#D1FADF] text-[#09090B] shadow-[0_12px_36px_rgba(34,197,94,0.28)]">
            {busy ? (
              <Loader2 className="h-7 w-7 animate-spin" strokeWidth={1.75} />
            ) : (
              <>
                <Camera className="h-6 w-6" strokeWidth={1.75} />
                <span className="tabular-mono text-xs font-bold tracking-wider">SNAP</span>
              </>
            )}
          </span>
        </button>

        {sentCount > 0 && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/30 bg-[#141417] px-4 py-2 text-xs font-medium text-[#4ADE80]">
            <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
            <span>
              Sent {sentCount} {sentCount === 1 ? 'photo' : 'photos'} to PC — ready for next
            </span>
          </div>
        )}

        {error && (
          <p className="max-w-xs rounded-xl bg-[#EF4444]/15 px-3 py-2 text-xs text-[#EF4444]">
            {error}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => navigate('/admin')}
        className="frosted-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-medium text-zinc-200"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
        Back to Admin Feed
      </button>
    </div>
  );
}
