import { corsHeaders, jsonResponse, requireAdmin } from '../_shared/auth.ts';
import { sendPushToDevices } from '../_shared/push.ts';

interface DispatchBody {
  order_no: string;
  amount: string;
  summary_text: string;
  image_path: string;
  recipient_ids: string[];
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

    // 1. Insert receipt
    const { data: receipt, error: receiptErr } = await adminClient
      .from('receipts')
      .insert({
        created_by: user.id,
        order_no: (body.order_no ?? '').trim(),
        amount: (body.amount ?? '').trim(),
        summary_text: (body.summary_text ?? '').trim(),
        image_path: body.image_path,
      })
      .select('id, order_no, amount, summary_text, image_path, created_at')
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
      .select('platform, push_token')
      .in('user_id', uniqueRecipients);

    const pushResult = await sendPushToDevices(devices ?? [], {
      title: receipt.order_no ? `Receipt #${receipt.order_no}` : 'New Receipt',
      body: [receipt.amount, receipt.summary_text].filter(Boolean).join(' — ') || 'Tap to view receipt',
      url: `/receipt/${receipt.id}`,
      tag: `receipt-${receipt.id}`,
    });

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
