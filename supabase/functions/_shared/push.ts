import webpush from 'npm:web-push@3.6.7';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const clean = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  return crypto.subtle.importKey(
    'pkcs8',
    bytes.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function getFcmAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );

  const key = await importPrivateKey(sa.private_key);
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(`${header}.${claim}`)
  );

  const jwt = `${header}.${claim}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`FCM OAuth token exchange failed: ${await tokenRes.text()}`);
  }

  const data = (await tokenRes.json()) as { access_token: string };
  return data.access_token;
}

export async function sendPushToDevices(
  devices: Array<{ platform: 'android' | 'ios_pwa'; push_token: unknown }>,
  payload: PushPayload
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;

  const fcmDevices = devices.filter((d) => d.platform === 'android' && typeof d.push_token === 'string');
  const webDevices = devices.filter((d) => d.platform === 'ios_pwa' && typeof d.push_token === 'object' && d.push_token !== null);

  // 1. Android FCM HTTP v1
  const saRaw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  if (saRaw && fcmDevices.length > 0) {
    try {
      const sa = JSON.parse(saRaw) as ServiceAccount;
      const accessToken = await getFcmAccessToken(sa);
      const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

      await Promise.allSettled(
        fcmDevices.map(async (device) => {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token: device.push_token as string,
                notification: {
                  title: payload.title,
                  body: payload.body,
                },
                data: {
                  url: payload.url,
                },
                android: {
                  priority: 'HIGH',
                  notification: {
                    channel_id: 'billio_receipts',
                    sound: 'default',
                  },
                },
              },
            }),
          });
          if (res.ok) sent++;
          else failed++;
        })
      );
    } catch (err) {
      console.error('FCM dispatch error:', err);
      failed += fcmDevices.length;
    }
  }

  // 2. iOS PWA Web Push (VAPID)
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@billio.app';

  if (vapidPublic && vapidPrivate && webDevices.length > 0) {
    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
    await Promise.allSettled(
      webDevices.map(async (device) => {
        try {
          await webpush.sendNotification(
            device.push_token as webpush.PushSubscription,
            JSON.stringify(payload)
          );
          sent++;
        } catch (err) {
          console.error('Web Push error:', err);
          failed++;
        }
      })
    );
  }

  return { sent, failed };
}
