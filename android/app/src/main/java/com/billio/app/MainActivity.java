package com.billio.app;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private final ExecutorService shareExecutor = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(BillioWidgetPlugin.class);
        super.onCreate(savedInstanceState);
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    @Override
    public void onDestroy() {
        shareExecutor.shutdownNow();
        super.onDestroy();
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

        // Decode & compress off the main thread to avoid ANRs on large images
        shareExecutor.execute(() -> {
            try {
                String dataUrl = readAndCompressToDataUrl(imageUri, 1200, 82);
                if (dataUrl == null) return;
                String quoted = JSONObject.quote(dataUrl);
                String js = "window.__BILLIO_SHARED_IMAGE__ = " + quoted + ";"
                    + "window.dispatchEvent(new CustomEvent('billio-native-share'));";

                runOnUiThread(() -> dispatchJsWhenReady(js, 0));
            } catch (Exception ignored) {
                // Non-fatal: app stays usable if an external provider refuses stream access
            }
        });
    }

    @SuppressWarnings("deprecation")
    private Uri getStreamUri(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    private int readExifRotationDegrees(Uri uri) {
        InputStream exifIn = null;
        try {
            exifIn = getContentResolver().openInputStream(uri);
            if (exifIn == null) return 0;
            ExifInterface exif = new ExifInterface(exifIn);
            int orientation = exif.getAttributeInt(
                ExifInterface.TAG_ORIENTATION,
                ExifInterface.ORIENTATION_NORMAL
            );
            switch (orientation) {
                case ExifInterface.ORIENTATION_ROTATE_90: return 90;
                case ExifInterface.ORIENTATION_ROTATE_180: return 180;
                case ExifInterface.ORIENTATION_ROTATE_270: return 270;
                default: return 0;
            }
        } catch (Exception ignored) {
            return 0;
        } finally {
            if (exifIn != null) {
                try { exifIn.close(); } catch (Exception ignored) {}
            }
        }
    }

    private String readAndCompressToDataUrl(Uri uri, int maxWidth, int quality) throws Exception {
        // Pass 1: decode bounds only to prevent OOM on low-end devices
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) return null;
            BitmapFactory.decodeStream(in, null, bounds);
        }

        int sampleSize = 1;
        while (bounds.outWidth > 0 && (bounds.outWidth / sampleSize) > maxWidth * 2) {
            sampleSize *= 2;
        }

        // Pass 2: decode subsampled bitmap
        BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
        decodeOpts.inSampleSize = sampleSize;
        Bitmap original;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) return null;
            original = BitmapFactory.decodeStream(in, null, decodeOpts);
        }
        if (original == null) return null;

        // Apply EXIF rotation so portrait invoices never arrive sideways
        int degrees = readExifRotationDegrees(uri);
        Bitmap rotated = original;
        if (degrees != 0) {
            Matrix matrix = new Matrix();
            matrix.postRotate(degrees);
            rotated = Bitmap.createBitmap(original, 0, 0, original.getWidth(), original.getHeight(), matrix, true);
            if (rotated != original) original.recycle();
        }

        Bitmap scaled = rotated;
        if (rotated.getWidth() > maxWidth) {
            int targetH = Math.round((float) rotated.getHeight() * maxWidth / rotated.getWidth());
            scaled = Bitmap.createScaledBitmap(rotated, maxWidth, Math.max(1, targetH), true);
            if (scaled != rotated) rotated.recycle();
        }

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        scaled.compress(Bitmap.CompressFormat.JPEG, quality, out);
        byte[] bytes = out.toByteArray();
        scaled.recycle();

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
