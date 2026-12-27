import { corsHeaders, jsonResponse, requireAdmin } from '../_shared/auth.ts';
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
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { user, adminClient } = await requireAdmin(req);
    const body = (await req.json()) as Partial<DispatchBody>;

    if (!body.image_path || !Array.isArray(body.recipient_ids) || body.recipient_ids.length === 0) {
      return jsonResponse({ error: 'image_path and non-empty recipient_ids are required' }, 400);
    }

    const uniqueRecipients = Array.from(new Set(body.recipient_ids));
    const amountStr = (body.amount ?? '').trim();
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
        order_no: (body.order_no ?? '').trim(),
        amount: amountStr,
        amount_numeric: numericAmount,
        receipt_date: receiptDate,
        summary_text: (body.summary_text ?? '').trim(),
        image_path: body.image_path,
      })
      .select('id, order_no, amount, amount_numeric, receipt_date, summary_text, image_path, created_at')
      .single();

    if (receiptErr || !receipt) {
      return jsonResponse({ error: receiptErr?.message ?? 'Failed to insert receipt' }, 500);
    }

    // 2. Insert recipients
    const recipientRows = uniqueRecipients.map((uid) => ({
      receipt_id: receipt.id,
      user_id: uid,
    }));

    const { error: recErr } = await adminClient
      .from('receipt_recipients')
      .insert(recipientRows);

    if (recErr) {
      return jsonResponse({ error: recErr.message }, 500);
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

    return jsonResponse({
      receipt,
      recipients_count: uniqueRecipients.length,
      push: pushResult,
    });
  } catch (err) {
    const e = err as { status?: number; message?: string };
    return jsonResponse({ error: e.message ?? 'Unexpected dispatch error' }, e.status ?? 500);
  }
});
