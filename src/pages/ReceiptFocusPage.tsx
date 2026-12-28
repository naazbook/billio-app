import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  ZoomIn,
  ZoomOut,
  CheckCircle2,
  Loader2,
  Share2,
  Pencil,
  Trash2,
  CheckCheck,
  MessageCircle,
  X,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AdminDesktopShell } from '@/components/AdminDesktopShell';
import { CoachTip, useCoachTour, type CoachStep } from '@/components/CoachTip';
import { useAuth } from '@/context/AuthContext';
import { useSwipeDownDismiss } from '@/hooks/useGestures';
import { saveImageToGallery, shareReceiptImage } from '@/hooks/useMedia';
import { triggerFeedback } from '@/lib/feedback';
import { cacheReceiptImage, getCachedReceiptImageUrl } from '@/lib/offlineCache';
import { createReceiptSignedUrl, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { formatRelativeTime } from '@/lib/platform';
import {
  buildWhatsAppNudgeUrl,
  formatInr,
  parseNumericAmount,
  type BuyerReceiptStatus,
  type Profile,
  type Receipt,
  type ReceiptRecipientDetail,
} from '@/types/billio';

const ISSUE_PRESETS = [
  'Short quantity',
  'Wrong amount',
  'Damaged parcel',
  'Not received yet',
] as const;

export function ReceiptFocusPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const { dragY, dragging, handlers: dismissHandlers } = useSwipeDownDismiss(() => navigate(-1));

  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<ReceiptRecipientDetail[]>([]);
  const [allBuyers, setAllBuyers] = useState<Profile[]>([]);
  const [zoomed, setZoomed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Buyer confirmation state
  const [buyerStatus, setBuyerStatus] = useState<BuyerReceiptStatus>('sent');
  const [confirmedAt, setConfirmedAt] = useState<string | null>(null);
  const [buyerNote, setBuyerNote] = useState('');
  const [showIssueBox, setShowIssueBox] = useState(false);
  const [savingBuyerStatus, setSavingBuyerStatus] = useState(false);
  const [autoConfirmRan, setAutoConfirmRan] = useState(false);

  const receiptTourSteps: CoachStep[] =
    !isAdmin && !loading && receipt
      ? [
          {
            id: 'confirm',
            title: 'Confirm in one tap',
            body: 'Tap Confirm Received after checking your parcel, or Issue to alert the distributor.',
          },
        ]
      : [];
  const receiptTour = useCoachTour('receipt', receiptTourSteps);

  // Edit modal state (Admin only)
  const [editing, setEditing] = useState(false);
  const [editOrderNo, setEditOrderNo] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editAmountNum, setEditAmountNum] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editSelectedIds, setEditSelectedIds] = useState<Set<string>>(new Set());
  const [savingEdit, setSavingEdit] = useState(false);

  const loadReceipt = useCallback(async () => {
    if (!id || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const { data, error: recErr } = await supabase
      .from('receipts')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (recErr || !data) {
      setError('Receipt not found or access denied.');
      setLoading(false);
      return;
    }

    const rec = data as Receipt;
    setReceipt(rec);

    // Try fresh signed URL first, fall back to offline cache keyed by receipt.id
    const url = await createReceiptSignedUrl(rec.image_path, 3600);
    if (url) {
      setSignedUrl(url);
      void cacheReceiptImage(rec.id, url);
    } else {
      const cached = await getCachedReceiptImageUrl(rec.id);
      if (cached) setSignedUrl(cached);
    }

    // Automatically mark read_at = now() and load buyer's confirmation status
    if (user?.id && profile?.role === 'buyer') {
      await supabase
        .from('receipt_recipients')
        .update({ read_at: new Date().toISOString() })
        .eq('receipt_id', rec.id)
        .eq('user_id', user.id)
        .is('read_at', null);

      const { data: ownRow } = await supabase
        .from('receipt_recipients')
        .select('buyer_status, confirmed_at, buyer_note')
        .eq('receipt_id', rec.id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (ownRow) {
        setBuyerStatus(((ownRow as { buyer_status?: BuyerReceiptStatus }).buyer_status) || 'sent');
        setConfirmedAt((ownRow as { confirmed_at?: string | null }).confirmed_at ?? null);
        setBuyerNote((ownRow as { buyer_note?: string | null }).buyer_note ?? '');
      }
    }

    // Admin-only read-status & confirmation breakdown (gated so buyers never trigger denied queries)
    if (profile?.role === 'admin') {
      let recRows: Array<{
        id: string;
        receipt_id: string;
        user_id: string;
        read_at: string | null;
        buyer_status?: BuyerReceiptStatus;
        confirmed_at?: string | null;
        buyer_note?: string | null;
      }> | null = null;

      const { data: fullRows, error: fullErr } = await supabase
        .from('receipt_recipients')
        .select('id, receipt_id, user_id, read_at, buyer_status, confirmed_at, buyer_note')
        .eq('receipt_id', rec.id);

      if (fullErr) {
        const { data: legacyRows } = await supabase
          .from('receipt_recipients')
          .select('id, receipt_id, user_id, read_at')
          .eq('receipt_id', rec.id);
        recRows = legacyRows;
      } else {
        recRows = fullRows;
      }

      const { data: buyerRows } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'buyer')
        .eq('status', 'approved')
        .order('shop_name', { ascending: true });

      const buyers = (buyerRows ?? []) as Profile[];
      setAllBuyers(buyers);
      const byId = new Map(buyers.map((b) => [b.id, b]));
      const detailed: ReceiptRecipientDetail[] = (recRows ?? []).map((row) => {
        const b = byId.get(row.user_id);
        return {
          ...row,
          buyer_status: row.buyer_status || 'sent',
          confirmed_at: row.confirmed_at ?? null,
          buyer_note: row.buyer_note ?? null,
          shop_name: b?.shop_name ?? null,
          full_name: b?.full_name ?? 'Buyer',
          phone: b?.phone ?? null,
          zone: b?.zone ?? null,
        };
      });
      // Show issues & unconfirmed first so Admin spots action items immediately
      detailed.sort((a, b) => {
        const score = (x: ReceiptRecipientDetail) =>
          x.buyer_status === 'issue' ? 0 : x.buyer_status === 'confirmed' ? 2 : 1;
        return score(a) - score(b);
      });
      setRecipients(detailed);
    }

    setLoading(false);
  }, [id, user?.id, profile?.role]);

  useEffect(() => {
    void loadReceipt();
  }, [loadReceipt]);

  // Revoke any offline blob URL when leaving Focus View or changing receipt
  useEffect(() => {
    return () => {
      if (signedUrl && signedUrl.startsWith('blob:')) {
        URL.revokeObjectURL(signedUrl);
      }
    };
  }, [signedUrl]);

  // Allow Escape key to close Edit modal
  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditing(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);

  const openEditSheet = () => {
    if (!receipt) return;
    setEditOrderNo(receipt.order_no);
    setEditAmount(receipt.amount);
    const num = receipt.amount_numeric ?? parseNumericAmount(receipt.amount);
    setEditAmountNum(num != null ? String(num) : '');
    setEditDate(receipt.receipt_date || receipt.created_at.slice(0, 10));
    setEditSummary(receipt.summary_text);
    setEditSelectedIds(new Set(recipients.map((r) => r.user_id)));
    setEditing(true);
  };

  const handleSaveEdit = async () => {
    if (!receipt) return;
    setSavingEdit(true);
    setError(null);
    try {
      const parsedNum = editAmountNum.trim()
        ? Number.parseFloat(editAmountNum.trim())
        : parseNumericAmount(editAmount);
      const numericVal =
        parsedNum != null && Number.isFinite(parsedNum) && parsedNum >= 0
          ? Math.round(parsedNum * 100) / 100
          : null;

      const { error: updErr } = await supabase
        .from('receipts')
        .update({
          order_no: editOrderNo.trim(),
          amount: editAmount.trim(),
          amount_numeric: numericVal,
          receipt_date: editDate.trim() || null,
          summary_text: editSummary.trim(),
        })
        .eq('id', receipt.id);

      if (updErr) throw updErr;

      // Diff-safe recipient sync (preserves existing read_at timestamps)
      const currentIds = new Set(recipients.map((r) => r.user_id));
      const toAdd = Array.from(editSelectedIds).filter((uid) => !currentIds.has(uid));
      const toRemove = Array.from(currentIds).filter((uid) => !editSelectedIds.has(uid));

      if (toAdd.length > 0) {
        const { error: addErr } = await supabase
          .from('receipt_recipients')
          .upsert(
            toAdd.map((uid) => ({ receipt_id: receipt.id, user_id: uid })),
            { onConflict: 'receipt_id,user_id', ignoreDuplicates: true }
          );
        if (addErr) throw addErr;
      }

      if (toRemove.length > 0) {
        const { error: remErr } = await supabase
          .from('receipt_recipients')
          .delete()
          .eq('receipt_id', receipt.id)
          .in('user_id', toRemove);
        if (remErr) throw remErr;
      }

      setEditing(false);
      await loadReceipt();
      setDownloadStatus('Receipt updated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!receipt) return;
    setDeleting(true);
    setError(null);
    try {
      const { error: delErr } = await supabase.from('receipts').delete().eq('id', receipt.id);
      if (delErr) throw delErr;
      // Clean up private Storage object explicitly (Postgres cascade doesn't delete files)
      await supabase.storage.from('receipt-images').remove([receipt.image_path]);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete receipt.');
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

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

  const handleShare = async () => {
    if (!receipt || !signedUrl) return;
    setSharing(true);
    setDownloadStatus(null);
    const caption = [
      receipt.order_no ? `Receipt #${receipt.order_no}` : 'Billio Receipt',
      receipt.amount || (receipt.amount_numeric != null ? formatInr(receipt.amount_numeric) : ''),
      receipt.summary_text,
    ]
      .filter(Boolean)
      .join(' · ');

    try {
      const safeName = `billio-${receipt.order_no || receipt.id.slice(0, 8)}.jpg`.replace(/[^a-zA-Z0-9._-]/g, '-');
      const result = await shareReceiptImage(signedUrl, safeName, caption, window.location.href);
      if (result === 'shared') setDownloadStatus('Shared');
      else if (result === 'copied') setDownloadStatus('Link & summary copied');
    } catch {
      // User cancelled share sheet or unavailable
    } finally {
      setSharing(false);
    }
  };

  const handleBuyerStatusUpdate = useCallback(
    async (nextStatus: BuyerReceiptStatus, noteText?: string) => {
      if (!receipt || !user?.id || profile?.role !== 'buyer') return;
      setSavingBuyerStatus(true);
      setError(null);
      try {
        const payload = {
          buyer_status: nextStatus,
          confirmed_at: nextStatus === 'confirmed' ? new Date().toISOString() : null,
          buyer_note: nextStatus === 'issue' ? (noteText ?? buyerNote).trim() || null : null,
          read_at: new Date().toISOString(),
        };
        const { error: updErr } = await supabase
          .from('receipt_recipients')
          .update(payload)
          .eq('receipt_id', receipt.id)
          .eq('user_id', user.id);

        if (updErr) throw updErr;

        setBuyerStatus(nextStatus);
        setConfirmedAt(payload.confirmed_at);
        setShowIssueBox(false);
        triggerFeedback(nextStatus === 'confirmed' ? 'success' : 'warning');
        setDownloadStatus(
          nextStatus === 'confirmed'
            ? 'Receipt confirmed — admin updated!'
            : 'Issue reported to admin'
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not update confirmation status. Run migration 0006 in Supabase first.'
        );
      } finally {
        setSavingBuyerStatus(false);
      }
    },
    [receipt, user?.id, profile?.role, buyerNote]
  );

  // Auto-confirm if launched from notification action button (?action=confirm)
  useEffect(() => {
    if (
      !autoConfirmRan &&
      !loading &&
      receipt &&
      profile?.role === 'buyer' &&
      searchParams.get('action') === 'confirm' &&
      buyerStatus !== 'confirmed'
    ) {
      setAutoConfirmRan(true);
      void handleBuyerStatusUpdate('confirmed');
    }
  }, [autoConfirmRan, loading, receipt, profile?.role, searchParams, buyerStatus, handleBuyerStatusUpdate]);

  const seenCount = recipients.filter((r) => Boolean(r.read_at)).length;
  const confirmedCount = recipients.filter((r) => r.buyer_status === 'confirmed').length;
  const hasUnreadRecipients = seenCount < recipients.length;
  const removedSeenCount = recipients.filter(
    (r) => Boolean(r.read_at) && !editSelectedIds.has(r.user_id)
  ).length;

  const focusContent = (
    <div
      style={{
        transform: dragging ? `translate3d(0, ${dragY}px, 0)` : undefined,
        opacity: dragging ? Math.max(0.55, 1 - dragY / 280) : undefined,
        transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease-out',
      }}
      className="obsidian-emerald-card transition-sheet-up flex min-h-screen flex-col text-white lg:bg-[#F4F4F5] lg:bg-none lg:text-[#111111]"
    >
      {/* Header / Swipe-Down Handle */}
      <header {...dismissHandlers} className="flex flex-col px-5 pt-3 pb-4 safe-top lg:px-8 lg:pt-6">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25 lg:hidden" />
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              triggerFeedback('tap');
              navigate(-1);
            }}
            aria-label="Go back"
            className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full lg:border-zinc-200 lg:bg-white lg:text-[#111111]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <span className="tabular-mono truncate text-sm font-medium text-zinc-200 lg:text-base lg:font-semibold lg:text-[#111111]">
            {receipt?.order_no ? `#${receipt.order_no}` : 'Receipt'}
          </span>
          <div className="flex items-center gap-1.5">
            {isAdmin && receipt && (
              <button
                type="button"
                onClick={openEditSheet}
                aria-label="Edit receipt"
                className="frosted-btn flex h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium lg:border-zinc-200 lg:bg-white lg:text-[#111111]"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                <span>Edit</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                triggerFeedback('tap');
                setZoomed((z) => !z);
              }}
              aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
              className="frosted-btn flex h-11 w-11 items-center justify-center rounded-full lg:border-zinc-200 lg:bg-white lg:text-[#111111]"
            >
              {zoomed ? (
                <ZoomOut className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <ZoomIn className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Split: Stacked Sheet on Mobile / Side-by-Side on Desktop */}
      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-12 lg:items-start lg:gap-6 lg:px-8 lg:pb-10">
        {/* Zoomable Receipt Photo */}
        <div className="flex-1 overflow-auto px-4 pb-6 lg:col-span-7 lg:px-0 lg:pb-0">
          {loading ? (
            <div className="shimmer-dark flex h-72 items-center justify-center rounded-3xl lg:h-[560px]">
              <Loader2 className="h-6 w-6 animate-spin text-[#4ADE80]" strokeWidth={1.5} />
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-6 text-center text-sm text-[#FCA5A5] lg:bg-[#FEE2E2] lg:text-[#B91C1C]">
              {error}
            </div>
          ) : signedUrl ? (
            <div
              onDoubleClick={() => {
                triggerFeedback('tap');
                setZoomed((z) => !z);
              }}
              className="obsidian-ring pinch-zoom-surface relative overflow-auto rounded-3xl bg-[#141417] p-2 lg:flex lg:min-h-[520px] lg:items-center lg:justify-center"
            >
              <img
                src={signedUrl}
                alt={`Receipt ${receipt?.order_no || ''}`}
                decoding="async"
                className={`mx-auto rounded-2xl transition-transform duration-200 ${
                  zoomed ? 'w-[175%] max-w-none' : 'w-full max-h-[72vh] object-contain'
                }`}
              />
              {!zoomed && (
                <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-[10px] font-medium text-zinc-300 backdrop-blur-sm">
                  Pinch or double-tap to zoom
                </span>
              )}
            </div>
          ) : null}
        </div>

        {/* Bottom White Sheet (Mobile) / Sticky Right Card (Desktop) */}
        {receipt && (
          <div className="rounded-t-[32px] bg-white px-6 pb-8 pt-6 text-[#111111] safe-bottom lg:sticky lg:top-6 lg:col-span-5 lg:rounded-3xl lg:p-6 lg:ring-1 lg:ring-zinc-200">
            <div className="mx-auto max-w-md lg:max-w-none">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="tabular-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Order No.{receipt.receipt_date ? ` · ${receipt.receipt_date}` : ''}
                  </p>
                  <p className="tabular-mono text-lg font-semibold text-[#111111]">
                    {receipt.order_no ? `#${receipt.order_no}` : '—'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="tabular-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Total (INR)
                  </p>
                  <p className="tabular-mono text-xl font-semibold text-[#15803D]">
                    {receipt.amount || (receipt.amount_numeric != null ? formatInr(receipt.amount_numeric) : '—')}
                  </p>
                </div>
              </div>

              {receipt.summary_text && (
                <p className="mt-3 rounded-2xl bg-[#F4F4F5] p-3.5 text-xs text-zinc-700">
                  {receipt.summary_text}
                </p>
              )}

              {/* Buyer Confirmation / Report Issue Panel */}
              {!isAdmin && (
                <div className="mt-5 rounded-2xl border border-zinc-200 bg-[#FAFAFA] p-4">
                  <CoachTip
                    inline
                    step={receiptTour.currentStep}
                    stepNumber={receiptTour.stepNumber}
                    totalSteps={receiptTour.totalSteps}
                    isLast={receiptTour.isLast}
                    onNext={receiptTour.next}
                    onSkip={receiptTour.skip}
                  />
                  {buyerStatus === 'confirmed' ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
                          <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-[#15803D]">Receipt Confirmed</p>
                          <p className="text-[11px] text-zinc-500">
                            {confirmedAt ? `Confirmed ${formatRelativeTime(confirmedAt)}` : 'Admin has been notified'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowIssueBox((v) => !v)}
                        className="rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-zinc-700 ring-1 ring-zinc-200"
                      >
                        Issue?
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-[#111111]">
                        {buyerStatus === 'issue'
                          ? 'Issue reported to distributor'
                          : 'Confirm this receipt for your distributor'}
                      </p>
                      {buyerStatus === 'issue' && buyerNote && (
                        <p className="mt-1 rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs text-[#991B1B]">
                          {buyerNote}
                        </p>
                      )}
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={savingBuyerStatus}
                          onClick={() => void handleBuyerStatusUpdate('confirmed')}
                          className="press-tactile flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#22C55E] px-4 py-3 text-xs font-semibold text-[#09090B] disabled:opacity-60"
                        >
                          {savingBuyerStatus ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Check className="h-4 w-4" strokeWidth={2.2} />
                          )}
                          Confirm Received
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowIssueBox((v) => !v)}
                          className="press-tactile inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FEE2E2] px-4 py-3 text-xs font-semibold text-[#B91C1C]"
                        >
                          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2} />
                          Issue
                        </button>
                      </div>
                    </>
                  )}

                  {showIssueBox && (
                    <div className="mt-3 space-y-2.5 border-t border-zinc-200 pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        {ISSUE_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setBuyerNote(preset)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                              buyerNote === preset
                                ? 'bg-[#DC2626] text-white'
                                : 'bg-white text-zinc-700 ring-1 ring-zinc-200'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={buyerNote}
                        onChange={(e) => setBuyerNote(e.target.value)}
                        placeholder="Short note (e.g. 2 books short)..."
                        className="w-full rounded-xl bg-white px-3 py-2 text-xs text-[#111111] ring-1 ring-zinc-200 outline-none focus:ring-[#DC2626]/40"
                      />
                      <button
                        type="button"
                        disabled={savingBuyerStatus || !buyerNote.trim()}
                        onClick={() => void handleBuyerStatusUpdate('issue', buyerNote)}
                        className="w-full rounded-full bg-[#DC2626] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {savingBuyerStatus ? 'Sending...' : 'Submit Issue to Admin'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Admin-only Read & Confirmation Status Breakdown */}
              {isAdmin && recipients.length > 0 && (
                <div className="mt-5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#111111]">
                      Recipients ({confirmedCount}/{recipients.length} Confirmed · {seenCount} Seen)
                    </h2>
                    {hasUnreadRecipients && (
                      <span className="tabular-mono text-[10px] text-zinc-500">Nudge uses +91</span>
                    )}
                  </div>
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                    {recipients.map((rec) => {
                      const waUrl = buildWhatsAppNudgeUrl(rec.phone, receipt.order_no, receipt.amount);
                      const st = rec.buyer_status ?? 'sent';
                      return (
                        <div
                          key={rec.id}
                          className="flex items-center justify-between gap-3 rounded-2xl bg-[#F4F4F5] px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#111111]">
                              {rec.shop_name || rec.full_name}
                            </p>
                            <p
                              className={`text-[11px] ${
                                st === 'issue'
                                  ? 'text-[#B91C1C]'
                                  : st === 'confirmed' || rec.read_at
                                    ? 'text-[#15803D]'
                                    : 'text-[#B45309]'
                              }`}
                            >
                              {rec.zone || 'Direct'} ·{' '}
                              {st === 'confirmed'
                                ? `Confirmed ${rec.confirmed_at ? formatRelativeTime(rec.confirmed_at) : ''}`
                                : st === 'issue'
                                  ? rec.buyer_note || 'Issue reported'
                                  : rec.read_at
                                    ? `Seen ${formatRelativeTime(rec.read_at)}`
                                    : 'Not seen'}
                            </p>
                          </div>
                          {st === 'confirmed' ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[10px] font-semibold text-[#15803D]">
                              <CheckCircle2 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                              Confirmed
                            </span>
                          ) : st === 'issue' ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-1 text-[10px] font-semibold text-[#B91C1C]">
                              <AlertTriangle className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                              Issue
                            </span>
                          ) : rec.read_at ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[10px] font-semibold text-[#15803D]">
                              <CheckCheck className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                              Seen
                            </span>
                          ) : waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#09090B] px-3 py-1.5 text-[10px] font-semibold text-[#D1FADF]"
                            >
                              <MessageCircle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                              WhatsApp
                            </a>
                          ) : (
                            <span className="shrink-0 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[10px] font-medium text-[#92400E]">
                              No phone
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="mt-5 flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={!signedUrl || sharing}
                  onClick={handleShare}
                  className="press-tactile flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#09090B] px-4 py-3.5 text-xs font-semibold text-[#D1FADF] disabled:opacity-50"
                >
                  {sharing ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <Share2 className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  Share Receipt
                </button>

                <button
                  type="button"
                  disabled={!signedUrl || downloading}
                  onClick={handleDownload}
                  className="press-tactile flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#F4F4F5] px-4 py-3.5 text-xs font-semibold text-[#111111] disabled:opacity-50"
                >
                  {downloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <Download className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  Save
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Delete receipt"
                    className="press-tactile flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#DC2626] disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </div>

              {confirmDelete && (
                <div className="transition-fade-scale mt-3 rounded-2xl border border-[#EF4444]/30 bg-[#FEF2F2] p-3.5">
                  <p className="text-xs font-medium text-[#991B1B]">
                    Delete this receipt and its stored image permanently?
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleDelete}
                      className="rounded-full bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {deleting ? 'Deleting...' : 'Yes, delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-full bg-white px-4 py-2 text-xs font-medium text-zinc-700 ring-1 ring-zinc-200"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {downloadStatus && (
                <p className="transition-fade-scale mt-2.5 flex items-center justify-center gap-1.5 text-xs font-medium text-[#15803D]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" strokeWidth={1.75} />
                  {downloadStatus}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Admin Edit Modal: Bottom sheet on mobile, centered dialog on desktop */}
      {editing && receipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit receipt"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm lg:items-center lg:p-6"
        >
          <div className="obsidian-emerald-card transition-sheet-up max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[32px] px-5 pb-8 pt-4 text-white safe-bottom lg:rounded-3xl lg:border lg:border-white/15 lg:p-6">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25 lg:hidden" />
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Close edit sheet"
                className="frosted-btn flex h-10 w-10 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <h2 className="text-base font-semibold">Edit Receipt</h2>
              <span className="tabular-mono text-[11px] text-zinc-400">
                {receipt.order_no ? `#${receipt.order_no}` : 'Untitled'}
              </span>
            </div>

            <div className="mt-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-order-no" className="mb-1 block text-[11px] text-zinc-300">Order #</label>
                  <input
                    id="edit-order-no"
                    type="text"
                    value={editOrderNo}
                    onChange={(e) => setEditOrderNo(e.target.value)}
                    className="tabular-mono obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-white outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="edit-date" className="mb-1 block text-[11px] text-zinc-300">Receipt Date</label>
                  <input
                    id="edit-date"
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="tabular-mono obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-white outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-amt" className="mb-1 block text-[11px] text-zinc-300">Display Amount</label>
                  <input
                    id="edit-amt"
                    type="text"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    placeholder="₹12,450"
                    className="tabular-mono obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-white placeholder-zinc-400/70 outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="edit-num" className="mb-1 block text-[11px] text-zinc-300">Numeric (INR)</label>
                  <input
                    id="edit-num"
                    type="number"
                    step="0.01"
                    value={editAmountNum}
                    onChange={(e) => setEditAmountNum(e.target.value)}
                    placeholder="12450"
                    className="tabular-mono obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-[#4ADE80] placeholder-zinc-400/70 outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-summary" className="mb-1 block text-[11px] text-zinc-300">Summary</label>
                <input
                  id="edit-summary"
                  type="text"
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  className="obsidian-ring h-11 w-full rounded-2xl bg-[#141417] px-3.5 text-sm text-white outline-none"
                />
              </div>

              {removedSeenCount > 0 && (
                <div className="flex items-start gap-2 rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 text-[11px] text-[#FCD34D]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>
                    Removing {removedSeenCount} buyer{removedSeenCount > 1 ? 's' : ''} who already opened this receipt will clear their read timestamp.
                  </span>
                </div>
              )}

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs text-zinc-300">Recipients</span>
                  <span className="tabular-mono text-[10px] text-[#4ADE80]">
                    {editSelectedIds.size} selected
                  </span>
                </div>
                <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
                  {allBuyers.map((buyer) => {
                    const selected = editSelectedIds.has(buyer.id);
                    const wasSeen = recipients.some((r) => r.user_id === buyer.id && r.read_at);
                    return (
                      <button
                        key={buyer.id}
                        type="button"
                        onClick={() => {
                          const next = new Set(editSelectedIds);
                          if (next.has(buyer.id)) next.delete(buyer.id);
                          else next.add(buyer.id);
                          setEditSelectedIds(next);
                        }}
                        className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-xs ${
                          selected
                            ? 'bg-white text-[#09090B]'
                            : 'obsidian-ring bg-[#141417] text-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold">
                            {buyer.shop_name || buyer.full_name}
                          </p>
                          <p className={`text-[10px] ${selected ? 'text-zinc-600' : 'text-zinc-400'}`}>
                            {buyer.zone || 'No zone'}{wasSeen ? ' · Seen' : ''}
                          </p>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                            selected ? 'bg-[#09090B] text-white' : 'border border-white/25'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3" strokeWidth={2.2} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveEdit}
                className="press-tactile mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#D1FADF] px-6 py-3.5 text-sm font-semibold text-[#09090B] disabled:opacity-60"
              >
                {savingEdit && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return isAdmin ? <AdminDesktopShell>{focusContent}</AdminDesktopShell> : focusContent;
}
