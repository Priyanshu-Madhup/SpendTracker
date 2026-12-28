package com.priyanshu.spend;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

/** The "what was this payment?" notification, answered by typing into it. */
final class Notify {
    static final String TEXT = "text", SELF = "Self transfer";
    private static final String CHANNEL = "payments";

    /* Channels arrived in Android 8, newer than the library this app is built against. */
    private static Notification.Builder builder(Context c, NotificationManager m) {
        Notification.Builder b = new Notification.Builder(c);
        try {
            Class<?> channel = Class.forName("android.app.NotificationChannel");
            Object made = channel.getConstructor(String.class, CharSequence.class, int.class)
                    .newInstance(CHANNEL, "Payments to name", 4);
            NotificationManager.class.getMethod("createNotificationChannel", channel).invoke(m, made);
            Notification.Builder.class.getMethod("setChannelId", String.class).invoke(b, CHANNEL);
        } catch (Exception e) { throw new IllegalStateException(e); }
        return b.setSmallIcon(R.drawable.notify);
    }

    private static PendingIntent open(Context c) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), 0x04000000 /* immutable */);
    }

    static void ask(Context c, String key, String title, String detail) {
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        Intent reply = new Intent(c, ReplyReceiver.class).setData(Uri.parse("spend:" + Uri.encode(key)))
                .putExtra("key", key).putExtra("title", title);
        PendingIntent send = PendingIntent.getBroadcast(c, 0, reply, 0x02000000 /* mutable: the system adds the reply */);
        RemoteInput input = new RemoteInput.Builder(TEXT).setLabel("Name or category")
                .setChoices(new CharSequence[]{SELF, "Food", "Groceries", "Transport", "Shopping", "Bills"}).build();
        Notification.Action action = new Notification.Action.Builder(R.drawable.notify, "Reply", send).addRemoteInput(input).build();
        // One tap for money moved between your own accounts: nothing to type.
        Intent mine = new Intent(c, ReplyReceiver.class).setData(Uri.parse("spend:self/" + Uri.encode(key)))
                .putExtra("key", key).putExtra("title", title).putExtra(TEXT, SELF);
        Notification.Action self = new Notification.Action.Builder(R.drawable.notify, SELF,
                PendingIntent.getBroadcast(c, 0, mine, 0x04000000 /* immutable */)).build();
        Notification hidden = builder(c, m).setContentTitle("New payment to name").build();
        m.notify(key, 1, builder(c, m).setContentTitle(title).setContentText(detail)
                .setContentIntent(open(c)).addAction(action).addAction(self).setAutoCancel(true)
                .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(hidden).build());
    }

    static void saved(Context c, String key, String title, String text) {
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        Notification hidden = builder(c, m).setContentTitle("Payment saved").build();
        m.notify(key, 1, builder(c, m).setContentTitle(title).setContentText("Saved: " + text)
                .setContentIntent(open(c)).setAutoCancel(true).setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(hidden).build());
    }
}
