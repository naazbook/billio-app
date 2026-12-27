import { createClient } from '@supabase/supabase-js';
import { DEFAULT_ZONES } from '@/types/billio';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY
) as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'placeholder-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

export async function createReceiptSignedUrl(imagePath: string, expiresIn = 3600): Promise<string | null> {
  if (!isSupabaseConfigured || !imagePath) return null;
  const { data, error } = await supabase.storage
    .from('receipt-images')
    .createSignedUrl(imagePath, expiresIn);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/**
 * Batch signed URL generator — deduplicates paths and maps results by path
 * (never by array index) so partial failures never mismatch receipt photos.
 */
export async function createReceiptSignedUrls(
  imagePaths: string[],
  expiresIn = 1800
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!isSupabaseConfigured) return map;

  const uniquePaths = Array.from(new Set(imagePaths.filter((p) => Boolean(p && p.trim()))));
  if (uniquePaths.length === 0) return map;

  const { data, error } = await supabase.storage
    .from('receipt-images')
    .createSignedUrls(uniquePaths, expiresIn);

  if (error || !Array.isArray(data)) return map;

  for (const item of data) {
    if (item && item.path && !item.error && item.signedUrl) {
      map.set(item.path, item.signedUrl);
    }
  }
  return map;
}

/** Fetch editable zones list from app_config ('zones'), falling back to DEFAULT_ZONES. */
export async function fetchZonesConfig(): Promise<string[]> {
  if (!isSupabaseConfigured) return [...DEFAULT_ZONES];
  try {
    const { data } = await supabase
      .from('app_config')
      .select('value')
      .eq('key', 'zones')
      .maybeSingle();
    if (Array.isArray(data?.value)) {
      const cleaned = data.value
        .map((z) => String(z).trim())
        .filter(Boolean);
      if (cleaned.length > 0) return cleaned;
    }
  } catch {
    // fallback below
  }
  return [...DEFAULT_ZONES];
}

/** Save updated zones list to app_config ('zones'). Admin-only via RLS. */
export async function saveZonesConfig(zones: string[]): Promise<{ error: string | null }> {
  const cleaned = Array.from(new Set(zones.map((z) => z.trim()).filter(Boolean)));
  const { error } = await supabase
    .from('app_config')
    .upsert({ key: 'zones', value: cleaned }, { onConflict: 'key' });
  return { error: error ? error.message : null };
}
