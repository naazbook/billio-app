import { corsHeaders, jsonResponse, requireAdmin } from '../_shared/auth.ts';

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { adminClient } = await requireAdmin(req);
    const { image_path } = (await req.json()) as { image_path?: string };

    if (!image_path || typeof image_path !== 'string') {
      return jsonResponse({ error: 'image_path is required' }, 400);
    }

    const ocrApiKey = Deno.env.get('OCR_API_KEY');
    if (!ocrApiKey) {
      return jsonResponse({ error: 'OCR_API_KEY secret is not configured' }, 500);
    }

    const { data: blob, error: downloadErr } = await adminClient.storage
      .from('receipt-images')
      .download(image_path);

    if (downloadErr || !blob) {
      return jsonResponse({ error: `Failed to download receipt image: ${downloadErr?.message ?? 'not found'}` }, 404);
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const base64Image = encodeBase64(bytes);
    const mimeType = blob.type || 'image/jpeg';

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(ocrApiKey)}`;

    const prompt =
      'Extract receipt fields for a book distributor invoice/receipt. Return strict JSON with keys: ' +
      '"order_no" (string, invoice or order number, empty if missing), ' +
      '"amount" (string, total amount with currency symbol if visible, empty if missing), ' +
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
      return jsonResponse({ error: `OCR provider error: ${errText}` }, 502);
    }

    const aiData = await aiRes.json();
    const rawText = aiData?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = JSON.parse(rawText) as {
      order_no?: string;
      amount?: string;
      summary_text?: string;
    };

    return jsonResponse({
      order_no: parsed.order_no ?? '',
      amount: parsed.amount ?? '',
      summary_text: parsed.summary_text ?? '',
    });
  } catch (err) {
    const e = err as { status?: number; message?: string };
    return jsonResponse({ error: e.message ?? 'Unexpected OCR error' }, e.status ?? 500);
  }
});
