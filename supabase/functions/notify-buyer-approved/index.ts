import { getCorsHeaders, jsonResponse, requireAdmin } from '../_shared/auth.ts';
import { sendPushToDevices } from '../_shared/push.ts';

interface ApproveBody {
  buyer_id: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const { adminClient } = await requireAdmin(req);
    const body = (await req.json()) as Partial<ApproveBody>;

    if (!body.buyer_id || typeof body.buyer_id !== 'string') {
      return jsonResponse({ error: 'buyer_id is required' }, 400, req);
    }

    const { data: buyer } = await adminClient
      .from('profiles')
      .select('id, shop_name, full_name, status')
      .eq('id', body.buyer_id)
      .maybeSingle();

    if (!buyer) {
      return jsonResponse({ error: 'Buyer profile not found' }, 404, req);
    }

    if (buyer.status !== 'approved') {
      return jsonResponse({ error: 'Buyer is not approved yet' }, 409, req);
    }

    const { data: devices } = await adminClient
      .from('user_devices')
      .select('id, platform, push_token')
      .eq('user_id', buyer.id);

    const shop = buyer.shop_name || buyer.full_name || 'Your bookstore';

    const pushResult = await sendPushToDevices(
      devices ?? [],
      {
        title: "You're Approved on Billio",
        body: `${shop} is now active. New receipts will arrive here instantly.`,
        url: '/buyer',
        tag: `approved-${buyer.id}`,
        channelId: 'billio_receipts_v2',
        priority: 'HIGH',
      },
      adminClient
    );

    return jsonResponse({ notified: true, push: pushResult }, 200, req);
  } catch (err) {
    const e = err as { status?: number; message?: string };
    return jsonResponse({ error: e.message ?? 'Unexpected error' }, e.status ?? 500, req);
  }
});
