import { getAdminClient, getCorsHeaders, jsonResponse } from '../_shared/auth.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Missing authorization bearer token' }, 401, req);
    }
    const token = authHeader.slice(7);
    const adminClient = getAdminClient();

    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userData.user) {
      return jsonResponse({ error: 'Invalid or expired session token' }, 401, req);
    }

    const userId = userData.user.id;

    // Prevent deleting the last approved admin account so the distributor can't lock itself out
    const { data: profile } = await adminClient
      .from('profiles')
      .select('id, role, status')
      .eq('id', userId)
      .maybeSingle();

    if (profile?.role === 'admin') {
      const { count } = await adminClient
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'admin')
        .eq('status', 'approved');
      if ((count ?? 0) <= 1) {
        return jsonResponse(
          { error: 'Cannot delete the only approved Admin account. Promote another admin first.' },
          409,
          req
        );
      }
    }

    // Remove device push tokens and recipient rows cleanly before deleting auth user
    await adminClient.from('user_devices').delete().eq('user_id', userId);
    await adminClient.from('receipt_recipients').delete().eq('user_id', userId);

    const { error: delErr } = await adminClient.auth.admin.deleteUser(userId);
    if (delErr) {
      console.error('deleteUser error:', delErr);
      return jsonResponse({ error: 'Failed to delete account' }, 500, req);
    }

    return jsonResponse({ deleted: true }, 200, req);
  } catch (err) {
    console.error('delete-account error:', err);
    return jsonResponse({ error: 'Unexpected account deletion error' }, 500, req);
  }
});
