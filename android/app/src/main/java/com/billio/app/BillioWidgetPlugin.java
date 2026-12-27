package com.billio.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BillioWidget")
public class BillioWidgetPlugin extends Plugin {
    @PluginMethod
    public void updateSnapshot(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(BillioCompactWidget.PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();

        editor.putString("role", call.getString("role", "signed_out"));
        editor.putString("label", call.getString("label", "BILLIO"));
        editor.putString("compact_value", call.getString("compactValue", "Open"));
        editor.putString("strip_value", call.getString("stripValue", "Open Billio"));
        editor.putString("compact_sub", call.getString("subtitle", ""));
        editor.putString("cta_text", call.getString("ctaText", "Open"));
        editor.putString("cta_uri", call.getString("ctaUri", "billio://"));
        editor.putBoolean("highlight_amber", Boolean.TRUE.equals(call.getBoolean("highlightAmber", false)));
        editor.apply();

        refreshAllWidgets(context);
        call.resolve();
    }

    @PluginMethod
    public void clearSnapshot(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(BillioCompactWidget.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().clear().apply();
        refreshAllWidgets(context);
        call.resolve();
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
