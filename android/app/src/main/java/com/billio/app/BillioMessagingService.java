package com.billio.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Custom FCM handler that adds native action buttons ("Open Receipt" + "Confirm Received")
 * even when the app is in the background or killed.
 */
public class BillioMessagingService extends FirebaseMessagingService {
    private static final String CHANNEL_RECEIPTS = "billio_receipts_v2";
    private static final String CHANNEL_ADMIN = "billio_admin_v2";

    @Override
    public void onNewToken(String token) {
        super.onNewToken(token);
        PushNotificationsPlugin.onNewToken(token);
    }

    @Override
    public void onMessageReceived(RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        String title = data.get("title");
        String body = data.get("body");
        String urlPath = data.get("url");
        String channelId = data.get("channel_id");
        String tag = data.get("tag");

        if ((title == null || title.isEmpty()) && remoteMessage.getNotification() != null) {
            title = remoteMessage.getNotification().getTitle();
        }
        if ((body == null || body.isEmpty()) && remoteMessage.getNotification() != null) {
            body = remoteMessage.getNotification().getBody();
        }
        if (title == null || title.isEmpty()) title = "Billio";
        if (body == null || body.isEmpty()) body = "Tap to view update";
        if (urlPath == null || urlPath.isEmpty()) urlPath = "/";
        if (channelId == null || channelId.isEmpty()) channelId = CHANNEL_RECEIPTS;

        ensureChannel(channelId);

        String cleanPath = urlPath.startsWith("/") ? urlPath : "/" + urlPath;
        String deepLink = "billio://" + cleanPath.replaceFirst("^/+", "");
        boolean isReceipt = cleanPath.startsWith("/receipt/");

        int notifId = (tag != null && !tag.isEmpty()) ? tag.hashCode() : (int) (System.currentTimeMillis() & 0xfffffff);

        PendingIntent openPending = buildDeepLinkIntent(deepLink, notifId * 3 + 1);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_stat_billio)
            .setColor(Color.parseColor("#22C55E"))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openPending);

        if (isReceipt) {
            String confirmDeepLink = deepLink + (deepLink.contains("?") ? "&" : "?") + "action=confirm";
            PendingIntent confirmPending = buildDeepLinkIntent(confirmDeepLink, notifId * 3 + 2);
            builder.addAction(0, "Open Receipt", openPending);
            builder.addAction(0, "Confirm Received", confirmPending);
        } else {
            builder.addAction(0, "Open Billio", openPending);
        }

        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(notifId, builder.build());
        }
    }

    private PendingIntent buildDeepLinkIntent(String uriStr, int reqCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uriStr), this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            this,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void ensureChannel(String channelId) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null || manager.getNotificationChannel(channelId) != null) return;

        boolean isAdmin = CHANNEL_ADMIN.equals(channelId);
        NotificationChannel channel = new NotificationChannel(
            channelId,
            isAdmin ? "Admin Buyer Requests" : "Dispatch Receipts",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription(
            isAdmin ? "Alerts when new bookstores request access" : "Instant alerts when new receipts arrive"
        );
        channel.enableLights(true);
        channel.setLightColor(Color.parseColor("#22C55E"));
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[]{0, 120, 45, 120});

        Uri soundUri = Uri.parse(
            "android.resource://" + getPackageName() + "/raw/" + (isAdmin ? "billio_admin" : "billio_receipt")
        );
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        channel.setSound(soundUri, attrs);

        manager.createNotificationChannel(channel);
    }
}
