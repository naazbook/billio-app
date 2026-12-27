import { getCorsHeaders, isValidReceiptPath, jsonResponse, requireAdmin } from '../_shared/auth.ts';
import { sendPushToDevices } from '../_shared/push.ts';

interface DispatchBody {
  order_no: string;
  amount: string;
  amount_numeric?: number | null;
  receipt_date?: string | null;
  summary_text: string;
  image_path: string;
  recipient_ids: string[];
}

const MAX_RECIPIENTS = 200;

function parseNumericAmount(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/\/-+$/g, '')
    .replace(/[^0-9.,-]/g, '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned) return null;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const { user, adminClient } = await requireAdmin(req);
    const body = (await req.json()) as Partial<DispatchBody>;

    if (!isValidReceiptPath(body.image_path)) {
      return jsonResponse({ error: 'Invalid receipt image_path' }, 400, req);
    }
    if (!Array.isArray(body.recipient_ids) || body.recipient_ids.length === 0) {
      return jsonResponse({ error: 'Non-empty recipient_ids are required' }, 400, req);
    }

    const uniqueRecipients = Array.from(new Set(body.recipient_ids.filter((x) => typeof x === 'string' && x.length > 0)));
    if (uniqueRecipients.length === 0 || uniqueRecipients.length > MAX_RECIPIENTS) {
      return jsonResponse({ error: `recipient_ids must contain 1–${MAX_RECIPIENTS} valid user IDs` }, 400, req);
    }

    const amountStr = (body.amount ?? '').trim().slice(0, 48);
    const numericAmount =
      typeof body.amount_numeric === 'number' && Number.isFinite(body.amount_numeric) && body.amount_numeric >= 0
        ? Math.round(body.amount_numeric * 100) / 100
        : parseNumericAmount(amountStr);
    const receiptDate =
      body.receipt_date && /^\d{4}-\d{2}-\d{2}$/.test(body.receipt_date.trim())
        ? body.receipt_date.trim()
        : null;

    // 1. Insert receipt
    const { data: receipt, error: receiptErr } = await adminClient
      .from('receipts')
      .insert({
        created_by: user.id,
        order_no: (body.order_no ?? '').trim().slice(0, 64),
        amount: amountStr,
        amount_numeric: numericAmount,
        receipt_date: receiptDate,
        summary_text: (body.summary_text ?? '').trim().slice(0, 240),
        image_path: body.image_path,
      })
      .select('id, order_no, amount, amount_numeric, receipt_date, summary_text, image_path, created_at')
      .single();

    if (receiptErr || !receipt) {
      console.error('receipt insert error:', receiptErr);
      return jsonResponse({ error: 'Failed to create receipt' }, 500, req);
    }

    // 2. Insert recipients (roll back receipt row on failure to prevent orphans)
    const recipientRows = uniqueRecipients.map((uid) => ({
      receipt_id: receipt.id,
      user_id: uid,
    }));

    const { error: recErr } = await adminClient
      .from('receipt_recipients')
      .insert(recipientRows);

    if (recErr) {
      console.error('recipient insert error:', recErr);
      await adminClient.from('receipts').delete().eq('id', receipt.id);
      return jsonResponse({ error: 'Failed to assign recipients' }, 500, req);
    }

    // 3. Fetch target devices and dispatch high-priority push
    const { data: devices } = await adminClient
      .from('user_devices')
      .select('id, platform, push_token')
      .in('user_id', uniqueRecipients);

    const amtLabel = receipt.amount
      ? receipt.amount
      : receipt.amount_numeric != null
        ? `₹${receipt.amount_numeric}`
        : '';

    const pushResult = await sendPushToDevices(
      devices ?? [],
      {
        title: receipt.order_no ? `Receipt #${receipt.order_no}` : 'New Receipt',
        body: [amtLabel, receipt.summary_text].filter(Boolean).join(' — ') || 'Tap to view receipt',
        url: `/receipt/${receipt.id}`,
        tag: `receipt-${receipt.id}`,
        channelId: 'billio_receipts_v2',
        priority: 'HIGH',
      },
      adminClient
    );

    return jsonResponse(
      {
        receipt,
        recipients_count: uniqueRecipients.length,
        push: pushResult,
      },
      200,
      req
    );
  } catch (err) {
    const e = err as { status?: number; message?: string };
    return jsonResponse({ error: e.message ?? 'Unexpected dispatch error' }, e.status ?? 500, req);
  }
});
