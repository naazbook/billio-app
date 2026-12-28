export type UserStatus = 'pending' | 'approved' | 'blocked';
export type UserRole = 'admin' | 'buyer';
export type DevicePlatform = 'android' | 'ios_pwa';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  shop_name: string | null;
  phone: string | null;
  zone: string | null;
  status: UserStatus;
  role: UserRole;
  created_at: string;
}

export interface Receipt {
  id: string;
  created_by: string;
  order_no: string;
  amount: string;
  amount_numeric?: number | null;
  receipt_date?: string | null;
  summary_text: string;
  image_path: string;
  created_at: string;
}

export type BuyerReceiptStatus = 'sent' | 'confirmed' | 'issue';

export interface ReceiptRecipient {
  id: string;
  receipt_id: string;
  user_id: string;
  read_at: string | null;
  buyer_status?: BuyerReceiptStatus;
  confirmed_at?: string | null;
  buyer_note?: string | null;
}

export interface ReceiptRecipientDetail extends ReceiptRecipient {
  shop_name: string | null;
  full_name: string;
  phone: string | null;
  zone: string | null;
}

export interface AdminReceiptItem extends Receipt {
  total_recipients: number;
  seen_count: number;
  confirmed_count: number;
  issue_count: number;
  zones: string[];
  shop_names: string[];
  signed_url?: string | null;
}

export interface BuyerReceiptItem extends Receipt {
  recipient_row_id: string;
  read_at: string | null;
  buyer_status?: BuyerReceiptStatus;
  confirmed_at?: string | null;
  buyer_note?: string | null;
  signed_url?: string | null;
}

export interface AndroidVersionConfig {
  min_version: string;
  apk_url: string;
}

export interface OcrResult {
  order_no: string;
  amount: string;
  amount_numeric?: number | null;
  receipt_date?: string | null;
  summary_text: string;
}

export const DEFAULT_ZONES = [
  'North',
  'South',
  'East',
  'West',
  'Central',
] as const;

export const DEFAULT_COUNTRY_CODE = '91';
export const CURRENCY_SYMBOL = '₹';
export const APP_VERSION = import.meta.env.VITE_APP_VERSION || '1.0.0';
export const WHATSAPP_NUMBER = import.meta.env.VITE_WHATSAPP_NUMBER || '';

/** Parse formatted Indian/US currency text (e.g. "₹12,450.50", "Rs. 3,400/-") safely. */
export function parseNumericAmount(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/\/-+$/g, '')
    .replace(/[^0-9.,-]/g, '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned) return null;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : null;
}

/** Format numeric amount in Indian compact/standard INR style. */
export function formatInr(amount: number, compact = false): string {
  if (!Number.isFinite(amount)) return `${CURRENCY_SYMBOL}0`;
  if (compact) {
    if (amount >= 100000) return `${CURRENCY_SYMBOL}${(amount / 100000).toFixed(2)}L`;
    if (amount >= 1000) return `${CURRENCY_SYMBOL}${(amount / 1000).toFixed(1)}K`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

/** Return today's date as YYYY-MM-DD in local time. */
export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Build a WhatsApp nudge URL, prepending +91 for 10-digit Indian numbers. */
export function buildWhatsAppNudgeUrl(phone: string | null | undefined, orderNo: string, amount?: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) {
    digits = `${DEFAULT_COUNTRY_CODE}${digits}`;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = `${DEFAULT_COUNTRY_CODE}${digits.slice(1)}`;
  }
  const ref = orderNo ? `#${orderNo}` : 'your latest receipt';
  const amtPart = amount ? ` (${amount})` : '';
  const message = `Hi, friendly reminder to check dispatch receipt ${ref}${amtPart} on Billio.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** Export receipts to a clean UTF-8 CSV download (CWE-1236 formula-safe + Excel INR BOM). */
export function exportReceiptsCsv(receipts: AdminReceiptItem[], filename = `billio-dispatches-${todayIsoDate()}.csv`): void {
  const escapeCell = (val: string | number | null | undefined) => {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const headers = ['Date', 'Order No', 'Display Amount', 'Numeric INR', 'Summary', 'Zones', 'Seen', 'Total Recipients', 'Created At'];
  const rows = receipts.map((r) => [
    r.receipt_date || r.created_at.slice(0, 10),
    r.order_no,
    r.amount,
    r.amount_numeric ?? parseNumericAmount(r.amount) ?? '',
    r.summary_text,
    r.zones.join('; '),
    r.seen_count,
    r.total_recipients,
    r.created_at,
  ]);

  const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Update PWA app icon badge safely on supported platforms. */
export function updateAppBadge(count: number): void {
  try {
    const nav = navigator as Navigator & {
      setAppBadge?: (c?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      void nav.setAppBadge(count).catch(() => {});
    } else if (typeof nav.clearAppBadge === 'function') {
      void nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // Unsupported browser / non-fatal
  }
}
