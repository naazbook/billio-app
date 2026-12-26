import { corsHeaders, getAdminClient, jsonResponse } from '../_shared/auth.ts';
import { sendPushToDevices } from '../_shared/push.ts';

interface WebhookPayload {
  type?: string;
  table?: string;
  record?: {
    id?: string;
    full_name?: string;
    shop_name?: string;
    email?: string;
    role?: string;
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Optional shared secret header to protect DB webhook endpoint
    const expectedSecret = Deno.env.get('WEBHOOK_SECRET');
    if (expectedSecret) {
      const provided = req.headers.get('x-webhook-secret');
      if (provided !== expectedSecret) {
        return jsonResponse({ error: 'Unauthorized webhook' }, 401);
      }
    }

    const payload = (await req.json()) as WebhookPayload;
    const record = payload.record;
    if (!record || record.role === 'admin') {
      return jsonResponse({ skipped: true });
    }

    const adminClient = getAdminClient();

    const { data: admins } = await adminClient
      .from('profiles')
      .select('id')
      .eq('role', 'admin');

    const adminIds = (admins ?? []).map((a) => a.id);
    if (adminIds.length === 0) {
      return jsonResponse({ skipped: true, reason: 'No admin profiles found' });
    }

    const { data: devices } = await adminClient
      .from('user_devices')
      .select('platform, push_token')
      .in('user_id', adminIds);

    const name = record.full_name || record.email || 'New buyer';
    const shop = record.shop_name || 'Pending shop info';

    const pushResult = await sendPushToDevices(devices ?? [], {
      title: 'New Buyer Signup',
      body: `New signup: ${name} (${shop}) — Tap to approve.`,
      url: '/admin/buyers',
      tag: `signup-${record.id ?? Date.now()}`,
    });

    return jsonResponse({ notified: true, push: pushResult });
  } catch (err) {
    const e = err as { message?: string };
    return jsonResponse({ error: e.message ?? 'Unexpected webhook error' }, 500);
  }
});
