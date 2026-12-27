import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Loader2,
  Send,
  Check,
  Sparkles,
  QrCode,
  AlertTriangle,
  X,
  Upload,
  RotateCcw,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminDesktopShell } from '@/components/AdminDesktopShell';
import { captureReceiptImage } from '@/hooks/useMedia';
import { useSwipeDownDismiss } from '@/hooks/useGestures';
import { consumeSharedImage } from '@/lib/offlineCache';
import { triggerFeedback } from '@/lib/feedback';
import { compressImageFile, triggerHaptic } from '@/lib/platform';
import {
  createReceiptSignedUrl,
  fetchZonesConfig,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
import { parseNumericAmount, todayIsoDate, type OcrResult, type Profile } from '@/types/billio';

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
  const [searchParams, setSearchParams] = useSearchParams();
  const { dragY, dragging, handlers: dismissHandlers } = useSwipeDownDismiss(() => navigate('/admin'));

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [orderNo, setOrderNo] = useState('');
  const [amount, setAmount] = useState('');
  const [amountNumeric, setAmountNumeric] = useState('');
  const [receiptDate, setReceiptDate] = useState(todayIsoDate());
  const [summaryText, setSummaryText] = useState('');

  const [buyers, setBuyers] = useState<Profile[]>([]);
  const [buyersLoading, setBuyersLoading] = useState(true);
  const [zones, setZones] = useState<string[]>([]);
  const [ocrStatusIdx, setOcrStatusIdx] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [keepBuyers, setKeepBuyers] = useState(false);

  const [busyStep, setBusyStep] = useState<'idle' | 'uploading' | 'ocr' | 'sending'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [duplicateInfo, setDuplicateInfo] = useState<{ date: string; amount: string } | null>(null);

  // Phone-to-PC Live Scan Relay modal
  const [relaySessionId, setRelaySessionId] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setBuyersLoading(false);
      return;
    }
    void Promise.all([
      supabase
        .from('profiles')
        .select('*')
        .eq('role', 'buyer')
        .eq('status', 'approved')
        .order('shop_name', { ascending: true }),
      fetchZonesConfig(),
    ])
      .then(([{ data }, loadedZones]) => {
        if (data) setBuyers(data as Profile[]);
        setZones(loadedZones);
      })
      .finally(() => setBuyersLoading(false));
  }, []);

  // Rotating engaging messages while OCR runs
  useEffect(() => {
    if (busyStep !== 'ocr') {
      setOcrStatusIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setOcrStatusIdx((i) => (i + 1) % 4);
    }, 1150);
    return () => clearInterval(timer);
  }, [busyStep]);

  const runOcrForPath = useCallback(async (path: string) => {
    setBusyStep('ocr');
    setError(null);
    try {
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
        const num = data.amount_numeric ?? parseNumericAmount(data.amount ?? '');
        setAmountNumeric(num != null ? String(num) : '');
        if (data.receipt_date && /^\d{4}-\d{2}-\d{2}$/.test(data.receipt_date)) {
          setReceiptDate(data.receipt_date);
        }
        setSummaryText(data.summary_text ?? '');
      }
    } finally {
      setBusyStep('idle');
    }
  }, []);

  const processIncomingBlob = useCallback(
    async (rawBlob: Blob) => {
      setError(null);
      setSentNotice(null);
      try {
        const compressed = await compressImageFile(rawBlob, 1200, 0.8);
        setPreviewUrl(URL.createObjectURL(compressed));

        if (!isSupabaseConfigured) {
          setOrderNo('BL-1042');
          setAmount('₹12,450');
          setAmountNumeric('12450');
          setSummaryText('Demo mode — connect Supabase for live OCR');
          return;
        }

        setBusyStep('uploading');
        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const path = `receipts/${fileName}`;

        const { error: uploadErr } = await supabase.storage
          .from('receipt-images')
          .upload(path, compressed, { contentType: 'image/jpeg', upsert: false });

        if (uploadErr) throw uploadErr;
        setImagePath(path);
        await runOcrForPath(path);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to process receipt image.');
        setBusyStep('idle');
      }
    },
    [runOcrForPath]
  );

  // Revoke previous preview blob URL on retake or unmount
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Allow Escape key to close QR Relay modal
  useEffect(() => {
    if (!relaySessionId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRelaySessionId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [relaySessionId]);

  // Pick up image shared via PWA share_target (/admin/scan?shared=1)
  useEffect(() => {
    if (searchParams.get('shared') !== '1') return;
    void consumeSharedImage().then((blob) => {
      const next = new URLSearchParams(searchParams);
      next.delete('shared');
      setSearchParams(next, { replace: true });
      if (blob) {
        void processIncomingBlob(blob);
      }
    });
  }, [searchParams, setSearchParams, processIncomingBlob]);

  // Pick up image shared via native Android ACTION_SEND intent (MainActivity.java)
  useEffect(() => {
    const win = window as Window & { __BILLIO_SHARED_IMAGE__?: string };
    const consumeNative = async () => {
      const dataUrl = win.__BILLIO_SHARED_IMAGE__;
      if (!dataUrl) return;
      delete win.__BILLIO_SHARED_IMAGE__;
      if (searchParams.get('native_share') === '1') {
        const next = new URLSearchParams(searchParams);
        next.delete('native_share');
        setSearchParams(next, { replace: true });
      }
      try {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        await processIncomingBlob(blob);
      } catch {
        setError('Could not load shared image.');
      }
    };

    void consumeNative();
    const onNativeEvent = () => void consumeNative();
    window.addEventListener('billio-native-share', onNativeEvent);
    return () => window.removeEventListener('billio-native-share', onNativeEvent);
  }, [searchParams, setSearchParams, processIncomingBlob]);

  // Desktop Ctrl+V clipboard paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void processIncomingBlob(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [processIncomingBlob]);

  // 30-day duplicate order_no soft warning check
  useEffect(() => {
    const trimmed = orderNo.trim();
    if (!trimmed || !isSupabaseConfigured) {
      setDuplicateInfo(null);
      return;
    }

    const timer = setTimeout(async () => {
      const since = new Date(Date.now() - 30 * 86400 * 1000).toISOString();
      const { data } = await supabase
        .from('receipts')
        .select('order_no, amount, created_at')
        .ilike('order_no', trimmed)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(1);

      if (data && data.length > 0) {
        setDuplicateInfo({
          date: data[0].created_at.slice(0, 10),
          amount: data[0].amount || '—',
        });
      } else {
        setDuplicateInfo(null);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [orderNo]);

  // Supabase Realtime listener for Phone-to-PC Live Scan Relay
  useEffect(() => {
    if (!relaySessionId || !isSupabaseConfigured) return;

    const channel = supabase.channel(`billio-relay-${relaySessionId}`);
    channel
      .on('broadcast', { event: 'receipt_uploaded' }, async ({ payload }) => {
        const incomingPath = (payload as { image_path?: string })?.image_path;
        if (
          !incomingPath ||
          !incomingPath.startsWith('receipts/') ||
          incomingPath.includes('..')
        ) {
          return;
        }
        setRelaySessionId(null);
        setImagePath(incomingPath);
        const signed = await createReceiptSignedUrl(incomingPath, 1800);
        if (signed) setPreviewUrl(signed);
        await runOcrForPath(incomingPath);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [relaySessionId, runOcrForPath]);

  const handleCapture = async () => {
    setError(null);
    setSentNotice(null);
    try {
      const captured = await captureReceiptImage();
      if (!captured) return;
      await processIncomingBlob(captured.blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to capture receipt.');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void processIncomingBlob(file);
    }
  };

  const displayZones = useMemo(() => {
    const set = new Set<string>(zones);
    for (const b of buyers) {
      if (b.zone) set.add(b.zone);
    }
    return Array.from(set);
  }, [zones, buyers]);

  const toggleZone = (zone: string) => {
    const inZone = buyers.filter((b) => b.zone === zone).map((b) => b.id);
    const allSelected = inZone.length > 0 && inZone.every((id) => selectedIds.has(id));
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

  const resetForNextScan = () => {
    setPreviewUrl(null);
    setImagePath(null);
    setOrderNo('');
    setAmount('');
    setAmountNumeric('');
    setReceiptDate(todayIsoDate());
    setSummaryText('');
    setDuplicateInfo(null);
    if (!keepBuyers) setSelectedIds(new Set());
  };

  const handleDispatch = async (scanNext = false) => {
    if (!imagePath) {
      setError('Capture or drop a receipt photo first.');
      return;
    }
    if (selectedIds.size === 0) {
      setError('Select at least one zone or buyer.');
      return;
    }

    setBusyStep('sending');
    setError(null);
    try {
      const parsedNum = amountNumeric.trim()
        ? Number.parseFloat(amountNumeric.trim())
        : parseNumericAmount(amount);
      const numericVal =
        parsedNum != null && Number.isFinite(parsedNum) && parsedNum >= 0
          ? Math.round(parsedNum * 100) / 100
          : null;

      const { data: sess } = await supabase.auth.getSession();
      const { error: fnErr } = await supabase.functions.invoke('dispatch-receipt', {
        body: {
          order_no: orderNo,
          amount,
          amount_numeric: numericVal,
          receipt_date: receiptDate || null,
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
      triggerFeedback('success');
      if (scanNext) {
        const sentLabel = orderNo ? `#${orderNo}` : 'Receipt';
        resetForNextScan();
        setSentNotice(`${sentLabel} sent! Ready for next scan.`);
      } else {
        navigate('/admin');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dispatch receipt.');
    } finally {
      setBusyStep('idle');
    }
  };

  const startRelaySession = () => {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    setRelaySessionId(id);
  };

  const relayUrl =
    relaySessionId && typeof window !== 'undefined'
      ? `${window.location.origin}/scan-relay/${relaySessionId}`
      : '';

  const ocrMessages = [
    'Reading invoice photo...',
    'Extracting order # & ₹ total...',
    'Checking for duplicates...',
    'Almost ready...',
  ];

  return (
    <AdminDesktopShell>
    <div
      style={{
        transform: dragging ? `translate3d(0, ${dragY}px, 0)` : undefined,
        opacity: dragging ? Math.max(0.55, 1 - dragY / 280) : undefined,
        transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out',
      }}
      className="obsidian-emerald-card transition-sheet-up min-h-screen px-5 pb-12 pt-3 text-white safe-top safe-bottom lg:px-8 lg:pt-7"
    >
      <div className="mx-auto max-w-md lg:max-w-5xl">
        {/* Swipe-Down Handle + Header */}
        <div {...dismissHandlers} className="pb-2">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25 lg:hidden" />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                navigate('/admin');
              }}
              aria-label="Back to feed"
              className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
            <h1 className="text-base font-semibold tracking-[-0.02em] lg:text-2xl">Scan &amp; Dispatch</h1>
            <button
              type="button"
              onClick={startRelaySession}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#22C55E]/35 bg-[#1C2F27] px-3 text-[11px] font-semibold text-[#D1FADF] lg:hidden"
            >
              <QrCode className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>QR Relay</span>
            </button>
            <span className="tabular-mono hidden text-[11px] text-zinc-400 lg:inline">
              Ctrl+V to paste · Esc closes modals
            </span>
          </div>
        </div>

        {sentNotice && (
          <div className="mt-3 rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/15 px-4 py-2.5 text-xs font-medium text-[#D1FADF]">
            {sentNotice}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Capture + Desktop Drag/Drop & Paste */}
          <div className="lg:col-span-6">
            <button
              type="button"
              onClick={handleCapture}
              disabled={busyStep !== 'idle'}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`obsidian-ring relative flex h-56 w-full flex-col items-center justify-center overflow-hidden rounded-3xl bg-[#141417] transition-all active:scale-[0.99] lg:h-80 ${
                dragActive ? 'ring-2 ring-[#4ADE80]' : ''
              }`}
            >
              {previewUrl ? (
                <>
                  <img src={previewUrl} alt="Captured receipt" className="h-full w-full object-contain" />
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-black/65 py-2.5 text-xs font-medium backdrop-blur-sm">
                    <Camera className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Tap to retake, drop, or paste image
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-2 px-6 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#D1FADF] text-[#09090B]">
                    {dragActive ? (
                      <Upload className="h-6 w-6" strokeWidth={1.6} />
                    ) : (
                      <Camera className="h-6 w-6" strokeWidth={1.6} />
                    )}
                  </div>
                  <p className="text-sm font-medium text-white">
                    {dragActive ? 'Drop image to scan' : 'Tap to Scan, Drop, or Ctrl+V'}
                  </p>
                  <p className="text-xs text-zinc-400">
                    Compressed automatically to max 1200px JPEG · OCR via Gemini Flash
                  </p>
                </div>
              )}

              {(busyStep === 'uploading' || busyStep === 'ocr') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-hidden bg-black/75 backdrop-blur-sm">
                  {busyStep === 'ocr' && (
                    <div className="ocr-laser-line pointer-events-none absolute inset-x-4 top-0 h-0.5 rounded-full bg-[#4ADE80] shadow-[0_0_16px_4px_rgba(74,222,128,0.65)]" />
                  )}
                  <Loader2 className="h-6 w-6 animate-spin text-[#4ADE80]" strokeWidth={1.75} />
                  <span className="tabular-mono text-xs font-medium text-[#D1FADF]">
                    {busyStep === 'uploading' ? 'Uploading compressed JPEG...' : ocrMessages[ocrStatusIdx]}
                  </span>
                </div>
              )}
            </button>

            {/* Desktop QR Relay Helper Card */}
            <div className="obsidian-ring mt-4 hidden items-center justify-between gap-4 rounded-3xl bg-[#09090B]/80 p-5 lg:flex">
              <div>
                <p className="tabular-mono text-[10px] font-bold uppercase tracking-wider text-[#4ADE80]">
                  PC ↔ Phone Live Scan
                </p>
                <p className="mt-1 text-sm font-semibold text-white">
                  Snap paper invoices with your phone
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Photos beam straight into this screen for OCR &amp; dispatch.
                </p>
              </div>
              <button
                type="button"
                onClick={startRelaySession}
                className="shrink-0 rounded-full bg-[#D1FADF] px-4 py-2.5 text-xs font-semibold text-[#09090B]"
              >
                Show QR
              </button>
            </div>
          </div>

          {/* Right Column: Editable Fields, Duplicate Warning & Recipients */}
          <div className="lg:col-span-6">
            {duplicateInfo && (
              <div className="transition-fade-scale mb-4 flex items-start gap-2.5 rounded-2xl border border-[#F59E0B]/45 bg-[#F59E0B]/15 p-3.5 text-xs text-[#FCD34D]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <div>
                  <p className="tabular-mono text-[10px] font-bold uppercase tracking-wider text-[#F59E0B]">
                    Possible Duplicate Order #
                  </p>
                  <p className="mt-0.5 text-white">
                    #{orderNo} was already dispatched on {duplicateInfo.date} ({duplicateInfo.amount}). You can still send anyway.
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Extracted Details (Editable · INR)</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="scan-order-no" className="mb-1 block text-[11px] text-zinc-300">Order #</label>
                  <input
                    id="scan-order-no"
                    type="text"
                    value={orderNo}
                    onChange={(e) => setOrderNo(e.target.value)}
                    placeholder="BL-1042"
                    className="tabular-mono obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-white placeholder-zinc-400/70 outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label htmlFor="scan-receipt-date" className="mb-1 block text-[11px] text-zinc-300">Receipt Date</label>
                  <input
                    id="scan-receipt-date"
                    type="date"
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="tabular-mono obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-white outline-none focus:border-white/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="scan-display-amt" className="mb-1 block text-[11px] text-zinc-300">Display Amount</label>
                  <input
                    id="scan-display-amt"
                    type="text"
                    value={amount}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAmount(v);
                      const parsed = parseNumericAmount(v);
                      if (parsed != null) setAmountNumeric(String(parsed));
                    }}
                    placeholder="₹12,450"
                    className="tabular-mono obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-white placeholder-zinc-400/70 outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label htmlFor="scan-num-amt" className="mb-1 block text-[11px] text-zinc-300">Numeric (INR)</label>
                  <input
                    id="scan-num-amt"
                    type="number"
                    step="0.01"
                    value={amountNumeric}
                    onChange={(e) => setAmountNumeric(e.target.value)}
                    placeholder="12450.00"
                    className="tabular-mono obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-[#4ADE80] placeholder-zinc-400/70 outline-none focus:border-white/40"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="scan-summary" className="mb-1 block text-[11px] text-zinc-300">Summary</label>
                <input
                  id="scan-summary"
                  type="text"
                  value={summaryText}
                  onChange={(e) => setSummaryText(e.target.value)}
                  placeholder="e.g. 12 boxes NCERT Math & Fiction"
                  className="obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-white placeholder-zinc-400/70 outline-none focus:border-white/40"
                />
              </div>
            </div>

            {/* Dynamic Zone Chips & Buyer Toggle */}
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">Recipients</span>
                <span className="tabular-mono text-xs text-[#4ADE80]">{selectedIds.size} selected</span>
              </div>

              {displayZones.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {displayZones.map((zone) => {
                    const inZone = buyers.filter((b) => b.zone === zone);
                    if (inZone.length === 0) return null;
                    const allSelected = inZone.every((b) => selectedIds.has(b.id));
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

              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {buyersLoading ? (
                  <>
                    <div className="shimmer-dark h-14 rounded-2xl" />
                    <div className="shimmer-dark h-14 rounded-2xl" />
                  </>
                ) : buyers.length === 0 ? (
                  <div className="obsidian-ring rounded-2xl bg-[#141417] p-4 text-center text-xs text-zinc-400">
                    No approved buyers yet. Approve buyers in the Buyers tab first.
                  </div>
                ) : (
                  buyers.map((buyer) => {
                    const selected = selectedIds.has(buyer.id);
                    const subParts = [buyer.zone || 'No zone', buyer.full_name?.trim()].filter(Boolean);
                    return (
                      <button
                        key={buyer.id}
                        type="button"
                        onClick={() => toggleBuyer(buyer.id)}
                        className={`press-tactile flex w-full items-center justify-between rounded-2xl px-3.5 py-3 text-left transition-colors ${
                          selected
                            ? 'bg-white text-[#09090B]'
                            : 'obsidian-ring bg-[#141417] text-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {buyer.shop_name || buyer.full_name || buyer.email}
                          </p>
                          <p className={`text-[11px] ${selected ? 'text-zinc-600' : 'text-zinc-400'}`}>
                            {subParts.join(' · ')}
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

            {/* Keep buyers for Scan Next toggle */}
            <button
              type="button"
              onClick={() => setKeepBuyers((k) => !k)}
              className="obsidian-ring mt-4 flex w-full items-center justify-between rounded-2xl bg-[#141417] px-4 py-3 text-left"
            >
              <div>
                <p className="text-xs font-semibold text-white">Keep buyers for Scan Next</p>
                <p className="text-[10px] text-zinc-400">Fast batch dispatch for the same route</p>
              </div>
              <span
                className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${
                  keepBuyers ? 'bg-[#22C55E]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full bg-white transition-transform ${
                    keepBuyers ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            {error && (
              <p className="mt-4 rounded-xl bg-[#EF4444]/15 px-3 py-2 text-xs text-[#EF4444]">{error}</p>
            )}

            {/* Primary Dispatch CTAs */}
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => handleDispatch(false)}
                disabled={busyStep !== 'idle'}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#D1FADF] px-6 py-4 text-sm font-semibold text-[#09090B] transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                {busyStep === 'sending' ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Send className="h-4 w-4" strokeWidth={1.75} />
                )}
                {busyStep === 'sending'
                  ? 'Dispatching...'
                  : `Send Receipt Now${selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}`}
              </button>

              <button
                type="button"
                onClick={() => handleDispatch(true)}
                disabled={busyStep !== 'idle'}
                className="frosted-btn flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-xs font-semibold text-white disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                Send &amp; Scan Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Phone-to-PC Live Scan Relay QR Modal (Figma U09) */}
      {relaySessionId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Scan with phone QR relay"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-sm"
        >
          <div className="obsidian-ring transition-fade-scale w-full max-w-sm rounded-3xl bg-[#09090B] p-6 text-center text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#4ADE80]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#4ADE80]" />
                Waiting for phone...
              </span>
              <button
                type="button"
                onClick={() => setRelaySessionId(null)}
                aria-label="Close QR relay modal"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-zinc-300"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="relative mx-auto mt-5 w-fit">
              <div className="radar-ring pointer-events-none absolute -inset-2 rounded-[30px] border-2 border-[#4ADE80]/45" />
              <div className="relative rounded-3xl bg-white p-4 shadow-xl">
                <QRCodeSVG value={relayUrl} size={184} bgColor="#FFFFFF" fgColor="#09090B" />
              </div>
            </div>

            <p className="mt-5 text-sm font-semibold">Scan with your phone camera</p>
            <p className="mt-1 text-xs text-zinc-400">
              Sign in as Admin on your phone if prompted. Photos snap straight into this PC screen for OCR.
            </p>
            <p className="tabular-mono mt-3 text-[10px] text-zinc-400">
              SESSION · RELAY-{relaySessionId.slice(0, 8).toUpperCase()}
            </p>
          </div>
        </div>
      )}
    </div>
    </AdminDesktopShell>
  );
}
