package com.billio.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.widget.RemoteViews;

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
        String label = prefs.getString("label", "BILLIO");
        String value = prefs.getString("compact_value", "Open");
        String sub = prefs.getString("compact_sub", "Tap to sign in");
        String ctaText = prefs.getString("cta_text", "Open");
        String ctaUri = prefs.getString("cta_uri", "billio://");
        boolean highlightAmber = prefs.getBoolean("highlight_amber", false);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_compact);
        views.setTextViewText(R.id.widget_compact_label, label);
        views.setTextViewText(R.id.widget_compact_value, value);
        views.setTextViewText(R.id.widget_compact_sub, sub);
        views.setTextColor(R.id.widget_compact_sub, highlightAmber ? Color.parseColor("#F59E0B") : Color.parseColor("#A1A1AA"));
        views.setTextViewText(R.id.widget_compact_cta, ctaText);

        String rootUri = "admin".equals(role) ? "billio://admin" : "buyer".equals(role) ? "billio://buyer" : "billio://";
        views.setOnClickPendingIntent(R.id.widget_compact_root, makePendingIntent(context, rootUri, 101));
        views.setOnClickPendingIntent(R.id.widget_compact_cta, makePendingIntent(context, ctaUri, 102));

        manager.updateAppWidget(widgetId, views);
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
