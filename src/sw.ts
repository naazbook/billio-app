/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

const CACHE_NAME = 'billio-shell-v2';
const SHARE_CACHE_NAME = 'billio-share-tmp';
const precacheEntries = self.__WB_MANIFEST ?? [];

self.addEventListener('message', (event) => {
  if (event.data && (event.data as { type?: string }).type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      const urls = precacheEntries.map((entry) =>
        typeof entry === 'string' ? entry : entry.url
      );
      return cache.addAll(urls.filter(Boolean));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== 'billio-receipt-images-v1' && key !== SHARE_CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Handle PWA Web Share Target POST before Vercel static host returns 405
  if (request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/share-target') {
    event.respondWith(
      (async () => {
        try {
          const formData = await request.formData();
          const image = formData.get('image');
          if (image instanceof File) {
            const cache = await caches.open(SHARE_CACHE_NAME);
            await cache.put(
              new Request('/__shared-image'),
              new Response(image, { headers: { 'Content-Type': image.type || 'image/jpeg' } })
            );
          }
        } catch {
          // fall through to redirect cleanly
        }
        return Response.redirect('/admin/scan?shared=1', 303);
      })()
    );
    return;
  }

  if (request.method !== 'GET') return;

  // Skip cross-origin API calls (Supabase / Google / FCM)
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML navigations so updates propagate cleanly
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html').then((r) => r ?? Response.error()))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ??
        fetch(request).then((response) => {
          if (response.ok && url.pathname.startsWith('/assets/')) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
    )
  );
});

// Web Push notification handler (iOS Safari PWA + desktop browsers)
self.addEventListener('push', (event) => {
  let payload: { title?: string; body?: string; url?: string; tag?: string; badgeCount?: number } = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: 'Billio', body: event.data.text() };
    }
  }

  const title = payload.title ?? 'Billio';
  const isReceiptAlert =
    typeof payload.url === 'string' && payload.url.startsWith('/receipt/');

  const options: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    actions?: Array<{ action: string; title: string }>;
  } = {
    body: payload.body ?? 'New update available',
    icon: '/pwa-icon-192.png',
    badge: '/pwa-icon-192.png',
    tag: payload.tag ?? 'billio-notification',
    renotify: true,
    vibrate: [120, 40, 120],
    data: { url: payload.url ?? '/' },
    ...(isReceiptAlert
      ? {
          actions: [
            { action: 'open', title: 'Open Receipt' },
            { action: 'confirm', title: 'Confirm Received' },
          ],
        }
      : {
          actions: [{ action: 'open', title: 'Open Billio' }],
        }),
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      const nav = self.navigator as Navigator & { setAppBadge?: (c?: number) => Promise<void> };
      if (typeof payload.badgeCount === 'number' && typeof nav.setAppBadge === 'function') {
        await nav.setAppBadge(payload.badgeCount).catch(() => {});
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  let targetUrl =
    typeof rawUrl === 'string' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')
      ? rawUrl
      : '/';

  if (event.action === 'confirm' && targetUrl.startsWith('/receipt/')) {
    targetUrl = `${targetUrl}${targetUrl.includes('?') ? '&' : '?'}action=confirm`;
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});

export {};
