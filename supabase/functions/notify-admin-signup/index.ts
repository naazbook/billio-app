import { getAdminClient, getCorsHeaders, jsonResponse, timingSafeEqualStr } from '../_shared/auth.ts';
import { sendPushToDevices } from '../_shared/push.ts';

interface WebhookPayload {
  type?: string;
  table?: string;
  record?: {
    id?: string;
    full_name?: string;
    shop_name?: string;
    zone?: string;
    email?: string;
    role?: string;
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const expectedSecret = Deno.env.get('WEBHOOK_SECRET');
    if (expectedSecret) {
      const provided = req.headers.get('x-webhook-secret') ?? '';
      if (!timingSafeEqualStr(provided, expectedSecret)) {
        return jsonResponse({ error: 'Unauthorized webhook' }, 401, req);
      }
    } else {
      console.warn(
        'WEBHOOK_SECRET is not set yet. Set WEBHOOK_SECRET in Supabase Secrets and send x-webhook-secret from the DB webhook to lock down this endpoint.'
      );
    }

    const payload = (await req.json()) as WebhookPayload;
    const record = payload.record;
    if (!record || record.role === 'admin') {
      return jsonResponse({ skipped: true }, 200, req);
    }

    const adminClient = getAdminClient();

    const { data: admins } = await adminClient
      .from('profiles')
      .select('id')
      .eq('role', 'admin')
      .eq('status', 'approved');

    const adminIds = (admins ?? []).map((a) => a.id);
    if (adminIds.length === 0) {
      return jsonResponse({ skipped: true, reason: 'No approved admin profiles found' }, 200, req);
    }

    const { data: devices } = await adminClient
      .from('user_devices')
      .select('id, platform, push_token')
      .in('user_id', adminIds);

    const shop = record.shop_name || record.full_name || record.email || 'New buyer';
    const zonePart = record.zone ? ` (${record.zone})` : '';

    const pushResult = await sendPushToDevices(
      devices ?? [],
      {
        title: 'New Buyer Request',
        body: `${shop}${zonePart} wants access — Tap to review.`,
        url: '/admin/buyers?tab=pending',
        tag: `signup-${record.id ?? Date.now()}`,
        channelId: 'billio_admin_v2',
        priority: 'HIGH',
      },
      adminClient
    );

    return jsonResponse({ notified: true, push: pushResult }, 200, req);
  } catch (err) {
    console.error('notify-admin-signup error:', err);
    return jsonResponse({ error: 'Unexpected webhook error' }, 500, req);
  }
});
