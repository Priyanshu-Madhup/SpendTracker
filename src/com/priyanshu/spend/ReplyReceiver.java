package com.priyanshu.spend;

import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Keeps what was typed into the notification until the app's screens take it in. */
public class ReplyReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        Bundle results = RemoteInput.getResultsFromIntent(intent);
        // typed into the box, or one of the buttons
        CharSequence typed = results == null ? intent.getStringExtra(Notify.TEXT) : results.getCharSequence(Notify.TEXT);
        String key = intent.getStringExtra("key");
        if (typed == null || key == null || typed.toString().trim().isEmpty()) return;
        String text = typed.toString().trim();
        if (text.length() > 120) text = text.substring(0, 120);
        synchronized (ReplyReceiver.class) {
            try {
                JSONArray a = new JSONArray(Inbox.store(context).getString("replies", "[]"));
                a.put(new JSONObject().put("key", key).put("text", text).put("at", System.currentTimeMillis()));
                Inbox.store(context).edit().putString("replies", a.toString()).commit();
            } catch (JSONException e) { return; }
        }
        Notify.saved(context, key, intent.getStringExtra("title"), text);
        MainActivity.replied();
    }

    static String take(Context context) {
        synchronized (ReplyReceiver.class) {
            String all = Inbox.store(context).getString("replies", "[]");
            Inbox.store(context).edit().remove("replies").commit();
            return all;
        }
    }
}
