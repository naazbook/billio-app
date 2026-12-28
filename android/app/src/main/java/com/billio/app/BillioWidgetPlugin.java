package com.billio.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "BillioWidget")
public class BillioWidgetPlugin extends Plugin {
    static final String THUMB_FILENAME = "widget_latest.jpg";
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void updateSnapshot(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(BillioCompactWidget.PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();

        editor.putString("role", call.getString("role", "signed_out"));
        editor.putString("label", call.getString("label", "BILLIO RECEIPTS"));
        editor.putString("status_text", call.getString("statusText", "Live • All caught up"));
        editor.putString("hero_count", call.getString("heroCount", "00"));
        editor.putString("hero_label", call.getString("heroLabel", "Receipts"));
        editor.putString("compact_value", call.getString("compactValue", "Open"));
        editor.putString("strip_value", call.getString("stripValue", "Open Billio"));
        editor.putString("compact_sub", call.getString("subtitle", ""));
        editor.putString("latest_title", call.getString("latestTitle", "No receipts yet"));
        editor.putString("latest_meta", call.getString("latestMeta", "Open to sync"));
        editor.putString("latest_badge", call.getString("latestBadge", "₹0"));
        editor.putString("primary_cta_text", call.getString("primaryCtaText", "Open Billio →"));
        editor.putString("primary_cta_uri", call.getString("primaryCtaUri", "billio://"));
        editor.putString("secondary_cta_text", call.getString("secondaryCtaText", "+ Scan"));
        editor.putString("secondary_cta_uri", call.getString("secondaryCtaUri", "billio://admin/scan"));
        editor.putString("cta_text", call.getString("ctaText", "Open"));
        editor.putString("cta_uri", call.getString("ctaUri", "billio://"));
        editor.putBoolean("highlight_amber", Boolean.TRUE.equals(call.getBoolean("highlightAmber", false)));
        editor.apply();

        refreshAllWidgets(context);

        String thumbUrl = call.getString("latestThumbUrl", "");
        String lastUrl = prefs.getString("last_thumb_url", "");
        if (thumbUrl != null && thumbUrl.startsWith("https://") && !thumbUrl.equals(lastUrl)) {
            executor.execute(() -> downloadAndCacheThumb(context, thumbUrl));
        }

        call.resolve();
    }

    @PluginMethod
    public void clearSnapshot(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(BillioCompactWidget.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().clear().apply();
        File thumbFile = new File(context.getFilesDir(), THUMB_FILENAME);
        if (thumbFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            thumbFile.delete();
        }
        refreshAllWidgets(context);
        call.resolve();
    }

    private void downloadAndCacheThumb(Context context, String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(8000);
            conn.setInstanceFollowRedirects(true);
            conn.connect();
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) return;

            try (InputStream in = conn.getInputStream()) {
                Bitmap decoded = BitmapFactory.decodeStream(in);
                if (decoded == null) return;
                Bitmap scaled = Bitmap.createScaledBitmap(decoded, 160, 160, true);
                if (scaled != decoded) decoded.recycle();

                File outFile = new File(context.getFilesDir(), THUMB_FILENAME);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    scaled.compress(Bitmap.CompressFormat.JPEG, 82, fos);
                }
                scaled.recycle();

                SharedPreferences prefs = context.getSharedPreferences(BillioCompactWidget.PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit().putString("last_thumb_url", urlStr).apply();
                refreshAllWidgets(context);
            }
        } catch (Exception ignored) {
            // Non-fatal: widget falls back to Billio icon cleanly
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void refreshAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);

        int[] compactIds = manager.getAppWidgetIds(new ComponentName(context, BillioCompactWidget.class));
        for (int id : compactIds) {
            BillioCompactWidget.updateWidget(context, manager, id);
        }

        int[] stripIds = manager.getAppWidgetIds(new ComponentName(context, BillioStripWidget.class));
        for (int id : stripIds) {
            BillioStripWidget.updateWidget(context, manager, id);
        }
    }
}
