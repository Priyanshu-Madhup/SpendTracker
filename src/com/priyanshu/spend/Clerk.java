package com.priyanshu.spend;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Sign-in with Clerk through its Frontend API, the way its native SDKs do it. Development instance:
 * the address comes from the publishable key, which is public by design. No passwords: an emailed code.
 */
final class Clerk {
    private static final String HOST = "enabling-vulture-4756.clerk.accounts.dev";

    /** The only requests the screens may make. */
    static boolean allowed(String path) {
        return path.matches("/v1/client/(sign_ins|sign_ups)(/[A-Za-z0-9_]+/(prepare|attempt)_(first_factor|verification))?");
    }

    static final class Reply {
        int status;
        String body = "{}";
    }

    static Reply send(Context context, String method, String path, String form) {
        SharedPreferences store = Inbox.store(context);
        Reply reply = new Reply();
        try {
            HttpURLConnection c = (HttpURLConnection) new URL("https://" + HOST + path + "?_is_native=1").openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(20000);
            c.setRequestMethod(method);
            c.setRequestProperty("x-mobile", "1");
            String token = store.getString("clerk", "");
            if (!token.isEmpty()) c.setRequestProperty("Authorization", token);
            if (method.equals("POST")) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
                OutputStream o = c.getOutputStream();
                o.write(form.getBytes("UTF-8"));
                o.close();
            }
            reply.status = c.getResponseCode();
            // Clerk hands the device its token in this header; later requests send it back.
            String next = c.getHeaderField("Authorization");
            if (next != null) store.edit().putString("clerk", next).apply();
            InputStream in = reply.status < 400 ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] part = new byte[4096];
            for (int n; in != null && (n = in.read(part)) > 0; ) b.write(part, 0, n);
            if (in != null) in.close();
            reply.body = b.toString("UTF-8");
        } catch (Exception e) { reply.status = 0; }
        return reply;
    }

    /** A fresh session token that proves who is signed in, or "" if the Clerk session has ended. */
    static String sessionToken(Context context) {
        try {
            JSONObject client = new JSONObject(send(context, "GET", "/v1/client", "").body).getJSONObject("response");
            JSONArray sessions = client.getJSONArray("sessions");
            for (int i = 0; i < sessions.length(); i++) {
                JSONObject session = sessions.getJSONObject(i);
                if (!"active".equals(session.optString("status"))) continue;
                Reply r = send(context, "POST", "/v1/client/sessions/" + session.getString("id") + "/tokens", "");
                return new JSONObject(r.body).optString("jwt");
            }
        } catch (JSONException e) { /* no session to prove */ }
        return "";
    }

    /** Forgets this device's Clerk client, so the next sign-in starts clean. */
    static void reset(Context context) { Inbox.store(context).edit().remove("clerk").apply(); }

    static String account(Context context) { return Inbox.store(context).getString("account", ""); }
}
