import { getCorsHeaders, isValidReceiptPath, jsonResponse, requireAdmin } from '../_shared/auth.ts';

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function parseNumericAmount(raw: string): number | null {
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const { adminClient } = await requireAdmin(req);
    const { image_path } = (await req.json()) as { image_path?: string };

    if (!isValidReceiptPath(image_path)) {
      return jsonResponse({ error: 'Invalid receipt image_path' }, 400, req);
    }

    const ocrApiKey = Deno.env.get('OCR_API_KEY');
    if (!ocrApiKey) {
      return jsonResponse({ error: 'OCR service is not configured' }, 500, req);
    }

    const { data: blob, error: downloadErr } = await adminClient.storage
      .from('receipt-images')
      .download(image_path);

    if (downloadErr || !blob) {
      return jsonResponse({ error: 'Receipt image not found' }, 404, req);
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const base64Image = encodeBase64(bytes);
    const mimeType = blob.type || 'image/jpeg';

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(ocrApiKey)}`;

    const prompt =
      'Extract receipt fields for an Indian book distributor invoice/receipt. Return strict JSON with keys: ' +
      '"order_no" (string, invoice or order number, empty if missing), ' +
      '"amount" (string, total amount with ₹ or visible currency symbol, empty if missing), ' +
      '"amount_numeric" (number or null, plain decimal total without commas/symbols, null if missing), ' +
      '"receipt_date" (string, YYYY-MM-DD invoice date if visible, empty if missing), ' +
      '"summary_text" (string, short 1-line summary of books/items/quantity, max 120 chars).';

    const aiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64Image,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              order_no: { type: 'STRING' },
              amount: { type: 'STRING' },
              amount_numeric: { type: 'NUMBER', nullable: true },
              receipt_date: { type: 'STRING' },
              summary_text: { type: 'STRING' },
            },
            required: ['order_no', 'amount', 'summary_text'],
          },
          temperature: 0.1,
        },
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error('OCR provider error:', aiRes.status, errText);
      return jsonResponse({ error: `OCR extraction failed (${aiRes.status}). Please enter details manually.` }, 502, req);
    }

    const aiData = await aiRes.json();
    const rawText = aiData?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = JSON.parse(rawText) as {
      order_no?: string;
      amount?: string;
      amount_numeric?: number | null;
      receipt_date?: string;
      summary_text?: string;
    };

    const amountStr = parsed.amount ?? '';
    const amountNum =
      typeof parsed.amount_numeric === 'number' && Number.isFinite(parsed.amount_numeric)
        ? Math.round(parsed.amount_numeric * 100) / 100
        : parseNumericAmount(amountStr);
    const dateStr =
      parsed.receipt_date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.receipt_date.trim())
        ? parsed.receipt_date.trim()
        : '';

    return jsonResponse(
      {
        order_no: parsed.order_no ?? '',
        amount: amountStr,
        amount_numeric: amountNum,
        receipt_date: dateStr,
        summary_text: parsed.summary_text ?? '',
      },
      200,
      req
    );
  } catch (err) {
    const e = err as { status?: number; message?: string };
    console.error('ocr-extract error:', err);
    return jsonResponse({ error: e.message ?? 'Unexpected OCR error' }, e.status ?? 500, req);
  }
});
