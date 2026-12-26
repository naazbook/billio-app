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
  summary_text: string;
  image_path: string;
  created_at: string;
}

export interface ReceiptRecipient {
  id: string;
  receipt_id: string;
  user_id: string;
  read_at: string | null;
}

export interface AdminReceiptItem extends Receipt {
  total_recipients: number;
  seen_count: number;
  zones: string[];
  signed_url?: string | null;
}

export interface BuyerReceiptItem extends Receipt {
  recipient_row_id: string;
  read_at: string | null;
  signed_url?: string | null;
}

export interface AndroidVersionConfig {
  min_version: string;
  apk_url: string;
}

export interface OcrResult {
  order_no: string;
  amount: string;
  summary_text: string;
}

export const DEFAULT_ZONES = [
  'North',
  'South',
  'East',
  'West',
  'Central',
] as const;

export const APP_VERSION = import.meta.env.VITE_APP_VERSION || '1.0.0';
export const WHATSAPP_NUMBER = import.meta.env.VITE_WHATSAPP_NUMBER || '';
