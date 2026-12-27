package com.billio.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.widget.RemoteViews;

public class BillioStripWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) {
            updateWidget(context, manager, id);
        }
    }

    static void updateWidget(Context context, AppWidgetManager manager, int widgetId) {
        SharedPreferences prefs = context.getSharedPreferences(BillioCompactWidget.PREFS_NAME, Context.MODE_PRIVATE);
        String role = prefs.getString("role", "signed_out");
        String label = prefs.getString("label", "BILLIO");
        String value = prefs.getString("strip_value", "Open Billio");
        String sub = prefs.getString("compact_sub", "Tap to sign in");
        String ctaText = prefs.getString("cta_text", "Open");
        String ctaUri = prefs.getString("cta_uri", "billio://");
        boolean highlightAmber = prefs.getBoolean("highlight_amber", false);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_strip);
        views.setTextViewText(R.id.widget_strip_label, label);
        views.setTextViewText(R.id.widget_strip_value, value);
        views.setTextViewText(R.id.widget_strip_sub, sub);
        views.setTextColor(R.id.widget_strip_sub, highlightAmber ? Color.parseColor("#F59E0B") : Color.parseColor("#A1A1AA"));
        views.setTextViewText(R.id.widget_strip_cta, ctaText);

        String rootUri = "admin".equals(role) ? "billio://admin" : "buyer".equals(role) ? "billio://buyer" : "billio://";
        views.setOnClickPendingIntent(R.id.widget_strip_root, BillioCompactWidget.makePendingIntent(context, rootUri, 201));
        views.setOnClickPendingIntent(R.id.widget_strip_cta, BillioCompactWidget.makePendingIntent(context, ctaUri, 202));

        manager.updateAppWidget(widgetId, views);
    }
}
