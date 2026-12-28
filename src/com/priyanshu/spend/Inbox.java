package com.priyanshu.spend;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Every alert the app knows about: bank SMS on the phone and text shared into the app. */
final class Inbox {
    static SharedPreferences store(Context c) { return c.getSharedPreferences("ledger", Context.MODE_PRIVATE); }

    static List<Ledger.Tx> read(Context context) {
        List<Ledger.Tx> raw = new ArrayList<Ledger.Tx>();
        if (context.checkSelfPermission("android.permission.READ_SMS") == PackageManager.PERMISSION_GRANTED) {
            long from = System.currentTimeMillis() - 400L * 86400000L;
            try {
                Cursor c = context.getContentResolver().query(Uri.parse("content://sms/inbox"),
                        new String[]{"address", "body", "date"}, "date > ?", new String[]{String.valueOf(from)}, "date DESC");
                if (c != null) {
                    while (c.moveToNext()) {
                        String bank = Ledger.bankOfSender(c.getString(0));
                        if (bank == null) continue;
                        Ledger.Tx x = Ledger.parse(c.getString(1), bank, c.getLong(2));
                        if (x != null) { x.sms = true; raw.add(x); }
                    }
                    c.close();
                }
            } catch (RuntimeException e) { /* messages unreadable: show what else there is */ }
        }
        try {
            JSONArray a = new JSONArray(store(context).getString("shared", "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                Ledger.Tx x = Ledger.parse(o.optString("m"), null, o.optLong("t"));
                if (x != null) raw.add(x);
            }
        } catch (JSONException e) { /* nothing shared */ }
        return raw;
    }
}
