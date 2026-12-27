import { getAdminClient, getCorsHeaders, jsonResponse, timingSafeEqualStr } from '../_shared/auth.ts';
import { sendPushToDevices } from '../_shared/push.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    // Fail-closed: require WEBHOOK_SECRET for scheduled digest calls
    const expectedSecret = Deno.env.get('WEBHOOK_SECRET');
    if (!expectedSecret) {
      return jsonResponse({ error: 'WEBHOOK_SECRET not configured' }, 500, req);
    }
    const provided = req.headers.get('x-webhook-secret') ?? '';
    if (!timingSafeEqualStr(provided, expectedSecret)) {
      return jsonResponse({ error: 'Unauthorized' }, 401, req);
    }

    const adminClient = getAdminClient();

    // Compute today's date in IST (Asia/Kolkata = UTC+5:30)
    const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const todayIst = nowIst.toISOString().slice(0, 10);

    // Fetch today's receipts with any unread recipients
    const { data: todayReceipts } = await adminClient
      .from('receipts')
      .select('id, order_no, receipt_date, created_at')
      .gte('created_at', new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString());

    const matchingIds = (todayReceipts ?? [])
      .filter((r) => {
        const d = r.receipt_date || new Date(new Date(r.created_at).getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
        return d === todayIst;
      })
      .map((r) => r.id);

    if (matchingIds.length === 0) {
      return jsonResponse({ skipped: true, reason: 'No receipts dispatched today' }, 200, req);
    }

    const { data: unreadRows } = await adminClient
      .from('receipt_recipients')
      .select('receipt_id, user_id')
      .in('receipt_id', matchingIds)
      .is('read_at', null);

    if (!unreadRows || unreadRows.length === 0) {
      return jsonResponse({ skipped: true, reason: 'All receipts opened today' }, 200, req);
    }

    const uniqueReceipts = new Set(unreadRows.map((r) => r.receipt_id));
    const uniqueBuyerIds = Array.from(new Set(unreadRows.map((r) => r.user_id)));

    const { data: buyerProfiles } = await adminClient
      .from('profiles')
      .select('shop_name, full_name')
      .in('id', uniqueBuyerIds);

    const names = (buyerProfiles ?? [])
      .map((p) => p.shop_name || p.full_name)
      .filter(Boolean)
      .slice(0, 3);

    const extraCount = Math.max(0, uniqueBuyerIds.length - names.length);
    const listText =
      names.length > 0
        ? `${names.join(', ')}${extraCount > 0 ? ` +${extraCount} more` : ''}`
        : `${uniqueBuyerIds.length} buyers`;

    const { data: admins } = await adminClient
      .from('profiles')
      .select('id')
      .eq('role', 'admin')
      .eq('status', 'approved');

    const adminIds = (admins ?? []).map((a) => a.id);
    if (adminIds.length === 0) {
      return jsonResponse({ skipped: true, reason: 'No approved admin profiles' }, 200, req);
    }

    const { data: devices } = await adminClient
      .from('user_devices')
      .select('id, platform, push_token')
      .in('user_id', adminIds);

    const rCount = uniqueReceipts.size;
    const pushResult = await sendPushToDevices(
      devices ?? [],
      {
        title: `${rCount} unseen receipt${rCount === 1 ? '' : 's'} today`,
        body: `Waiting on: ${listText} — Tap to nudge on WhatsApp.`,
        url: '/admin',
        tag: `digest-${todayIst}`,
        channelId: 'billio_admin_v2',
        priority: 'NORMAL',
      },
      adminClient
    );

    return jsonResponse({ notified: true, unseen_receipts: rCount, unseen_buyers: uniqueBuyerIds.length, push: pushResult }, 200, req);
  } catch (err) {
    console.error('unseen-digest error:', err);
    return jsonResponse({ error: 'Unexpected digest error' }, 500, req);
  }
});
