import type { BuyerReceiptItem } from '@/types/billio';

const FEED_CACHE_KEY = 'billio_buyer_feed_cache_v1';
const IMAGE_CACHE_NAME = 'billio-receipt-images-v1';
const SHARE_CACHE_NAME = 'billio-share-tmp';
const MAX_CACHED_RECEIPTS = 20;

/**
 * Persist buyer receipt metadata (WITHOUT expiring signed URLs) for offline viewing.
 */
export function saveBuyerFeedCache(userId: string, items: BuyerReceiptItem[]): void {
  try {
    const sanitized = items.slice(0, MAX_CACHED_RECEIPTS).map(({ signed_url: _omit, ...rest }) => rest);
    localStorage.setItem(
      `${FEED_CACHE_KEY}:${userId}`,
      JSON.stringify({ savedAt: Date.now(), items: sanitized })
    );
  } catch {
    // Storage quota / private mode
  }
}

export function loadBuyerFeedCache(userId: string): BuyerReceiptItem[] {
  try {
    const raw = localStorage.getItem(`${FEED_CACHE_KEY}:${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { items?: BuyerReceiptItem[] };
    return Array.isArray(parsed.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

/**
 * Cache a receipt image blob keyed by receipt.id (ignores expiring ?token= query strings).
 */
export async function cacheReceiptImage(receiptId: string, signedUrl: string): Promise<void> {
  if (typeof caches === 'undefined' || !receiptId || !signedUrl) return;
  try {
    const res = await fetch(signedUrl);
    if (!res.ok) return;
    const cache = await caches.open(IMAGE_CACHE_NAME);
    await cache.put(new Request(`/__offline-receipt/${receiptId}`), res.clone());
  } catch {
    // Non-fatal
  }
}

export async function getCachedReceiptImageUrl(receiptId: string): Promise<string | null> {
  if (typeof caches === 'undefined' || !receiptId) return null;
  try {
    const cache = await caches.open(IMAGE_CACHE_NAME);
    const match = await cache.match(`/__offline-receipt/${receiptId}`);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

/** Consume any image dropped into the PWA share_target cache by src/sw.ts. */
export async function consumeSharedImage(): Promise<Blob | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(SHARE_CACHE_NAME);
    const req = new Request('/__shared-image');
    const match = await cache.match(req);
    if (!match) return null;
    const blob = await match.blob();
    await cache.delete(req);
    return blob;
  } catch {
    return null;
  }
}

/**
 * Security: wipe ALL offline receipt metadata, cached receipt images, and share temp files
 * on sign-out so shared shop phones never leak a previous account's receipts.
 */
export async function clearOfflineCache(): Promise<void> {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(FEED_CACHE_KEY)) keysToRemove.push(k);
    }
    for (const k of keysToRemove) localStorage.removeItem(k);
  } catch {
    // ignore
  }

  try {
    if (typeof caches !== 'undefined') {
      await caches.delete(IMAGE_CACHE_NAME);
      await caches.delete(SHARE_CACHE_NAME);
    }
  } catch {
    // ignore
  }
}
