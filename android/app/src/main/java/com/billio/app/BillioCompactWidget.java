package com.billio.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.net.Uri;
import android.widget.RemoteViews;
import java.io.File;

public class BillioCompactWidget extends AppWidgetProvider {
    static final String PREFS_NAME = "billio_widget_prefs";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) {
            updateWidget(context, manager, id);
        }
    }

    static void updateWidget(Context context, AppWidgetManager manager, int widgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String role = prefs.getString("role", "signed_out");
        String label = prefs.getString("label", "BILLIO RECEIPTS");
        String statusText = prefs.getString("status_text", "Live • All caught up");
        String heroCount = prefs.getString("hero_count", "00");
        String heroLabel = prefs.getString("hero_label", "Receipts");
        String sub = prefs.getString("compact_sub", "Tap to sync");
        String latestTitle = prefs.getString("latest_title", "No receipts yet");
        String latestMeta = prefs.getString("latest_meta", "Open to sync");
        String latestBadge = prefs.getString("latest_badge", "₹0");
        String primaryCtaText = prefs.getString("primary_cta_text", "Open Billio →");
        String primaryCtaUri = prefs.getString("primary_cta_uri", "billio://");
        String secondaryCtaText = prefs.getString("secondary_cta_text", "+ Scan");
        String secondaryCtaUri = prefs.getString("secondary_cta_uri", "billio://admin/scan");
        boolean highlightAmber = prefs.getBoolean("highlight_amber", false);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_compact);
        views.setTextViewText(R.id.widget_compact_label, label);
        views.setTextViewText(R.id.widget_compact_status, "● " + statusText);
        views.setTextColor(
            R.id.widget_compact_status,
            highlightAmber ? Color.parseColor("#FCD34D") : Color.parseColor("#86EFAC")
        );
        views.setTextViewText(R.id.widget_compact_value, heroCount);
        views.setTextColor(
            R.id.widget_compact_value,
            highlightAmber ? Color.parseColor("#FCD34D") : Color.parseColor("#6EE7B7")
        );
        views.setTextViewText(R.id.widget_compact_hero_label, heroLabel);
        views.setTextViewText(R.id.widget_compact_sub, sub);
        views.setTextViewText(R.id.widget_latest_title, latestTitle);
        views.setTextViewText(R.id.widget_latest_meta, latestMeta);
        views.setTextViewText(R.id.widget_latest_badge, latestBadge);
        views.setTextViewText(R.id.widget_compact_secondary_cta, secondaryCtaText);
        views.setTextViewText(R.id.widget_compact_cta, primaryCtaText);

        // Render cached rounded receipt thumbnail when available
        File thumbFile = new File(context.getFilesDir(), BillioWidgetPlugin.THUMB_FILENAME);
        if (thumbFile.exists()) {
            Bitmap raw = BitmapFactory.decodeFile(thumbFile.getAbsolutePath());
            if (raw != null) {
                Bitmap rounded = makeRoundedBitmap(raw, 26f);
                views.setImageViewBitmap(R.id.widget_latest_thumb, rounded);
                if (raw != rounded) raw.recycle();
            }
        } else {
            views.setImageViewResource(R.id.widget_latest_thumb, R.drawable.ic_stat_billio);
        }

        String rootUri = "admin".equals(role) ? "billio://admin" : "buyer".equals(role) ? "billio://buyer" : "billio://";
        views.setOnClickPendingIntent(R.id.widget_compact_root, makePendingIntent(context, rootUri, 101));
        views.setOnClickPendingIntent(R.id.widget_compact_cta, makePendingIntent(context, primaryCtaUri, 102));
        views.setOnClickPendingIntent(R.id.widget_compact_secondary_cta, makePendingIntent(context, secondaryCtaUri, 103));
        views.setOnClickPendingIntent(R.id.widget_latest_card, makePendingIntent(context, rootUri, 104));

        manager.updateAppWidget(widgetId, views);
    }

    private static Bitmap makeRoundedBitmap(Bitmap source, float radiusPx) {
        int size = Math.min(source.getWidth(), source.getHeight());
        Bitmap output = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(output);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        BitmapShader shader = new BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        paint.setShader(shader);
        RectF rect = new RectF(0, 0, size, size);
        canvas.drawRoundRect(rect, radiusPx, radiusPx, paint);
        return output;
    }

    static PendingIntent makePendingIntent(Context context, String uriStr, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uriStr), context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
