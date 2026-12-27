package com.billio.app;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (!Intent.ACTION_SEND.equals(action) || type == null || !type.startsWith("image/")) {
            return;
        }

        Uri imageUri = getStreamUri(intent);
        if (imageUri == null) return;

        // Clear action so configuration changes don't re-trigger the same share
        intent.setAction(Intent.ACTION_MAIN);

        try {
            String dataUrl = readAndCompressToDataUrl(imageUri, 1200, 82);
            if (dataUrl == null) return;
            String quoted = JSONObject.quote(dataUrl);
            String js = "window.__BILLIO_SHARED_IMAGE__ = " + quoted + ";"
                + "window.dispatchEvent(new CustomEvent('billio-native-share'));";

            dispatchJsWhenReady(js, 0);
        } catch (Exception ignored) {
            // Non-fatal: app stays usable if an external provider refuses stream access
        }
    }

    @SuppressWarnings("deprecation")
    private Uri getStreamUri(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    private String readAndCompressToDataUrl(Uri uri, int maxWidth, int quality) throws Exception {
        InputStream in = getContentResolver().openInputStream(uri);
        if (in == null) return null;
        Bitmap original;
        try {
            original = BitmapFactory.decodeStream(in);
        } finally {
            in.close();
        }
        if (original == null) return null;

        Bitmap scaled = original;
        if (original.getWidth() > maxWidth) {
            int targetH = Math.round((float) original.getHeight() * maxWidth / original.getWidth());
            scaled = Bitmap.createScaledBitmap(original, maxWidth, Math.max(1, targetH), true);
        }

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        scaled.compress(Bitmap.CompressFormat.JPEG, quality, out);
        byte[] bytes = out.toByteArray();

        if (scaled != original) {
            scaled.recycle();
        }
        original.recycle();

        return "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP);
    }

    private void dispatchJsWhenReady(String js, int attempt) {
        if (attempt > 15) return;
        if (bridge == null || bridge.getWebView() == null) {
            getWindow().getDecorView().postDelayed(() -> dispatchJsWhenReady(js, attempt + 1), 250);
            return;
        }
        WebView webView = bridge.getWebView();
        webView.post(() -> webView.evaluateJavascript(js, null));
    }
}
