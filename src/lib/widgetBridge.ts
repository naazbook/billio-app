import { registerPlugin } from '@capacitor/core';
import { isNativeAndroid } from '@/lib/platform';

interface BillioWidgetPluginInterface {
  updateSnapshot(options: {
    role: 'admin' | 'buyer';
    label: string;
    statusText: string;
    heroCount: string;
    heroLabel: string;
    compactValue: string;
    stripValue: string;
    subtitle: string;
    latestTitle: string;
    latestMeta: string;
    latestBadge: string;
    latestThumbUrl?: string;
    primaryCtaText: string;
    primaryCtaUri: string;
    secondaryCtaText: string;
    secondaryCtaUri: string;
    ctaText: string;
    ctaUri: string;
    highlightAmber: boolean;
  }): Promise<void>;
  clearSnapshot(): Promise<void>;
}

const BillioWidget = registerPlugin<BillioWidgetPluginInterface>('BillioWidget');

export function syncAdminWidgetSnapshot(params: {
  totalSent: number;
  todayCount?: number;
  todayFormatted: string;
  pendingCount: number;
  latestOrder?: string;
  latestShop?: string;
  latestZone?: string;
  latestAmount?: string;
  latestSeenRatio?: string;
  latestTimeAgo?: string;
  latestThumbUrl?: string;
}): void {
  if (!isNativeAndroid()) return;
  const pending = params.pendingCount;
  const statusText =
    pending > 0 ? `${pending} pending` : 'Live • All caught up';
  const heroCount = String(params.totalSent).padStart(2, '0');
  const todayCnt = params.todayCount ?? 0;
  const subtitle = `${todayCnt} today • ${params.todayFormatted} total`;
  const latestTitle = params.latestOrder
    ? `#${params.latestOrder}${params.latestShop ? ` • ${params.latestShop}` : ''}`
    : params.latestShop || 'No receipts yet';
  const latestMeta = [params.latestZone || 'Direct', params.latestTimeAgo].filter(Boolean).join(' • ');
  const latestBadge = [params.latestSeenRatio, params.latestAmount].filter(Boolean).join(' • ');

  void BillioWidget.updateSnapshot({
    role: 'admin',
    label: 'BILLIO RECEIPTS',
    statusText,
    heroCount,
    heroLabel: 'Receipts',
    compactValue: params.todayFormatted,
    stripValue: `${params.totalSent} Sent · ${params.todayFormatted}`,
    subtitle,
    latestTitle,
    latestMeta: latestMeta || 'Ready to dispatch',
    latestBadge: latestBadge || params.todayFormatted,
    latestThumbUrl: params.latestThumbUrl,
    primaryCtaText: 'Open Billio →',
    primaryCtaUri: 'billio://admin',
    secondaryCtaText: '+ Scan',
    secondaryCtaUri: 'billio://admin/scan',
    ctaText: '+ Scan',
    ctaUri: 'billio://admin/scan',
    highlightAmber: pending > 0,
  }).catch(() => {});
}

export function syncBuyerWidgetSnapshot(params: {
  unreadCount: number;
  totalCount: number;
  monthTotalFormatted?: string;
  latestOrder?: string;
  latestSummary?: string;
  latestAmount?: string;
  latestTimeAgo?: string;
  latestThumbUrl?: string;
}): void {
  if (!isNativeAndroid()) return;
  const hasPending = params.unreadCount > 0;
  const heroCount = String(hasPending ? params.unreadCount : params.totalCount).padStart(2, '0');
  const statusText = hasPending ? `${params.unreadCount} to confirm` : 'Live • All caught up';
  const subtitle = params.monthTotalFormatted
    ? `${params.totalCount} total • ${params.monthTotalFormatted} mo`
    : `${params.totalCount} total receipts`;
  const latestTitle = params.latestOrder ? `#${params.latestOrder}` : 'Latest Receipt';
  const latestMeta = params.latestTimeAgo || 'Tap to view';
  const latestBadge = params.latestAmount || (hasPending ? 'Action needed' : 'Confirmed');

  void BillioWidget.updateSnapshot({
    role: 'buyer',
    label: 'BILLIO RECEIPTS',
    statusText,
    heroCount,
    heroLabel: hasPending ? 'Pending' : 'Receipts',
    compactValue: hasPending ? `${params.unreadCount} New` : `${params.totalCount}`,
    stripValue: hasPending
      ? `${params.unreadCount} pending · ${params.totalCount} total`
      : `${params.totalCount} receipts`,
    subtitle,
    latestTitle,
    latestMeta,
    latestBadge,
    latestThumbUrl: params.latestThumbUrl,
    primaryCtaText: 'Open Billio →',
    primaryCtaUri: 'billio://buyer',
    secondaryCtaText: 'Confirm',
    secondaryCtaUri: 'billio://buyer',
    ctaText: 'Open',
    ctaUri: 'billio://buyer',
    highlightAmber: hasPending,
  }).catch(() => {});
}

export function clearWidgetSnapshot(): void {
  if (!isNativeAndroid()) return;
  void BillioWidget.clearSnapshot().catch(() => {});
}
