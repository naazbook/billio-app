import { registerPlugin } from '@capacitor/core';
import { isNativeAndroid } from '@/lib/platform';

interface BillioWidgetPluginInterface {
  updateSnapshot(options: {
    role: 'admin' | 'buyer';
    label: string;
    compactValue: string;
    stripValue: string;
    subtitle: string;
    ctaText: string;
    ctaUri: string;
    highlightAmber: boolean;
  }): Promise<void>;
  clearSnapshot(): Promise<void>;
}

const BillioWidget = registerPlugin<BillioWidgetPluginInterface>('BillioWidget');

export function syncAdminWidgetSnapshot(params: {
  totalSent: number;
  todayFormatted: string;
  pendingCount: number;
}): void {
  if (!isNativeAndroid()) return;
  const sub =
    params.pendingCount > 0
      ? `${params.pendingCount} pending buyer${params.pendingCount === 1 ? '' : 's'}`
      : 'All requests reviewed';
  void BillioWidget.updateSnapshot({
    role: 'admin',
    label: 'BILLIO ADMIN',
    compactValue: params.todayFormatted,
    stripValue: `${params.totalSent} Sent · ${params.todayFormatted}`,
    subtitle: sub,
    ctaText: '+ Scan',
    ctaUri: 'billio://admin/scan',
    highlightAmber: params.pendingCount > 0,
  }).catch(() => {});
}

export function syncBuyerWidgetSnapshot(params: {
  unreadCount: number;
  totalCount: number;
  latestOrder?: string;
}): void {
  if (!isNativeAndroid()) return;
  const compactValue = params.unreadCount > 0 ? `${params.unreadCount} New` : `${params.totalCount}`;
  const subtitle =
    params.unreadCount > 0
      ? params.latestOrder
        ? `Latest #${params.latestOrder}`
        : 'Unread receipts'
      : 'All caught up';
  void BillioWidget.updateSnapshot({
    role: 'buyer',
    label: 'BILLIO RECEIPTS',
    compactValue,
    stripValue: params.unreadCount > 0 ? `${params.unreadCount} unread · ${params.totalCount} total` : `${params.totalCount} receipts`,
    subtitle,
    ctaText: 'Open',
    ctaUri: 'billio://buyer',
    highlightAmber: params.unreadCount > 0,
  }).catch(() => {});
}

export function clearWidgetSnapshot(): void {
  if (!isNativeAndroid()) return;
  void BillioWidget.clearSnapshot().catch(() => {});
}
