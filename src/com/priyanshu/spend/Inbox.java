package com.priyanshu.spend;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Every alert the app knows about: bank SMS on the phone and text shared into the app. */
final class Inbox {
    static SharedPreferences store(Context c) { return c.getSharedPreferences("ledger", Context.MODE_PRIVATE); }

    private static String loaded = "";

    /** Loads the reading rules: the downloaded ones if they are newer than the app's own. */
    static synchronized void rules(Context c) {
        int web = store(c).getInt("web", 0);
        File file = new File(c.getFilesDir(), "web-" + web + "/rules.txt");
        long code;
        try { code = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; }
        catch (PackageManager.NameNotFoundException e) { throw new IllegalStateException(e); }
        boolean newer = web > code && file.exists();
        String from = newer ? "web-" + web : "apk";
        if (from.equals(loaded)) return;
        try {
            if (newer) {
                load(new FileInputStream(file));
                loaded = from;
                return;
            }
        } catch (Exception e) { /* unusable: the app's own rules below */ }
        try {
            load(c.getAssets().open("rules.txt"));
            loaded = from;
        } catch (IOException e) { throw new IllegalStateException(e); }
    }

    private static void load(InputStream in) throws IOException {
        try { Ledger.use(new String(Update.read(in, 1 << 20), "UTF-8")); } finally { in.close(); }
    }

    static List<Ledger.Tx> read(Context context) { return read(context, new ArrayList<Ledger.Tx>()); }

    /** Payments are returned; alerts that only state a balance are added to notices. */
    static List<Ledger.Tx> read(Context context, List<Ledger.Tx> notices) {
        rules(context);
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
                        else if ((x = Ledger.parseBalance(c.getString(1), bank, c.getLong(2))) != null) notices.add(x);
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
                else if ((x = Ledger.parseBalance(o.optString("m"), null, o.optLong("t"))) != null) notices.add(x);
            }
        } catch (JSONException e) { /* nothing shared */ }
        return raw;
    }
}
