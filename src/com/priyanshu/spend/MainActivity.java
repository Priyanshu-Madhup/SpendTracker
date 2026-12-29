package com.priyanshu.spend;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.*;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The shell around the screens in assets/: messages, storage, lock, sharing and updates. */
public class MainActivity extends Activity {
    private static final String REPO = "Priyanshu-Madhup/SpendTracker";
    private static final String RELAY = "https://ai-relay-production-5aee35ed.up.railway.app";
    private static final int ASK_SMS = 1, UNLOCK = 2, ASK_ALERTS = 3, REVEAL = 4;
    private static final String RECEIVE = "android.permission.RECEIVE_SMS", POST = "android.permission.POST_NOTIFICATIONS";
    private static MainActivity shown;
    private SharedPreferences store;
    private WebView web;
    private boolean canAskSms, unlocked, asking;
    private volatile String downloadUrl;
    private volatile boolean ready, installing;
    private long checkedAt;
    private volatile String balances = "[]";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        store = getSharedPreferences("ledger", MODE_PRIVATE);
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_PERMISSIONS);
            if (info.requestedPermissions != null)
                canAskSms = Arrays.asList(info.requestedPermissions).contains(Manifest.permission.READ_SMS);
        } catch (PackageManager.NameNotFoundException e) { throw new IllegalStateException(e); }
        if (b == null) take(getIntent());

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(true); // for a downloaded bundle in the app's own folder
        s.setBlockNetworkLoads(true); // the screens never touch the network
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        setContentView(web);
        loadScreens();

        if (canAskSms && !smsGranted() && !store.getBoolean("asked", false)) askSms();
        else if (canAskSms && smsGranted() && !alertsOn() && !store.getBoolean("askedAlerts", false)) askAlerts();
    }

    @Override protected void onStart() {
        super.onStart();
        if (System.currentTimeMillis() - checkedAt > 600000L) checkInBackground(false);
        if (locked() && !unlocked && !asking) {
            web.setVisibility(View.INVISIBLE);
            KeyguardManager k = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            Intent i = k.createConfirmDeviceCredentialIntent("Spend Tracker", "Unlock to see your money");
            if (i == null) web.setVisibility(View.VISIBLE);
            else { asking = true; startActivityForResult(i, UNLOCK); }
        }
    }

    @Override protected void onStop() {
        super.onStop();
        if (asking) return;
        unlocked = false;
        // Balances go back under cover whenever the app is left.
        if (web != null) web.evaluateJavascript("window.hideBalances && window.hideBalances()", null);
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != UNLOCK && code != REVEAL) return;
        asking = false;
        if (code == REVEAL) { revealed(result == RESULT_OK, ""); return; }
        if (result == RESULT_OK) { unlocked = true; web.setVisibility(View.VISIBLE); }
        else finish();
    }

    private void revealed(boolean ok, String why) {
        web.evaluateJavascript("window.revealed && window.revealed(" + ok + "," + JSONObject.quote(why) + ")", null);
    }

    /** Asks for the fingerprint or screen lock before balances are shown. */
    private void reveal() {
        if (asking) return;
        Intent i = ((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).createConfirmDeviceCredentialIntent("Show balances", "Confirm it is you");
        if (i == null) revealed(false, "nolock");
        else { asking = true; startActivityForResult(i, REVEAL); }
    }

    @Override protected void onResume() { super.onResume(); shown = this; reload(); }
    @Override protected void onPause() { super.onPause(); shown = null; }

    /** A reply typed while the app is on screen shows at once. */
    static void replied() { if (shown != null) shown.reload(); }

    private boolean granted(String permission) { return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED; }

    private boolean alertsOn() {
        return granted(RECEIVE) && (android.os.Build.VERSION.SDK_INT < 33 || granted(POST));
    }

    private void askAlerts() {
        store.edit().putBoolean("askedAlerts", true).apply();
        requestPermissions(new String[]{RECEIVE, POST}, ASK_ALERTS);
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); take(i); reload(); }
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (code == ASK_SMS && smsGranted() && !alertsOn() && !store.getBoolean("askedAlerts", false)) askAlerts();
        reload();
    }
    @Override public void onBackPressed() { web.evaluateJavascript("window.back && window.back()", null); }

    private void reload() { if (web != null) web.evaluateJavascript("window.reload && window.reload()", null); }

    private boolean locked() {
        try { return new JSONObject(store.getString("state", "{}")).optBoolean("lock"); }
        catch (JSONException e) { return false; }
    }

    private boolean smsGranted() { return checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED; }

    private void askSms() {
        store.edit().putBoolean("asked", true).apply();
        requestPermissions(new String[]{Manifest.permission.READ_SMS}, ASK_SMS);
    }

    private void take(Intent i) {
        if (i != null && Intent.ACTION_SEND.equals(i.getAction())) {
            CharSequence text = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (text != null)
                Toast.makeText(this, addText(text.toString()) ? "Added" : "No money movement found", Toast.LENGTH_SHORT).show();
        }
    }

    private JSONArray sharedList() {
        try { return new JSONArray(store.getString("shared", "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    private synchronized boolean addText(String text) {
        Inbox.rules(this);
        long now = System.currentTimeMillis();
        if (Ledger.parse(text, null, now) == null && Ledger.parseBalance(text, null, now) == null) return false;
        try {
            JSONArray a = sharedList();
            a.put(new JSONObject().put("t", System.currentTimeMillis()).put("m", text));
            store.edit().putString("shared", a.toString()).apply();
            return true;
        } catch (JSONException e) { return false; }
    }

    private long versionCode() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }
        catch (PackageManager.NameNotFoundException e) { throw new IllegalStateException(e); }
    }

    private String collect(String owner) throws JSONException {
        List<Ledger.Tx> notices = new ArrayList<Ledger.Tx>();
        List<Ledger.Tx> raw = Inbox.read(this, notices);
        JSONArray stated = new JSONArray();
        for (Ledger.Tx x : Ledger.balances(raw, notices))
            stated.put(new JSONObject().put("bank", x.bank).put("acct", x.acct).put("balance", x.balance).put("at", x.time));
        balances = stated.toString();
        JSONArray out = new JSONArray();
        for (Ledger.Tx x : Ledger.build(raw, owner)) {
            JSONObject o = new JSONObject().put("key", x.key).put("time", x.time).put("amt", x.amt).put("out", x.out)
                    .put("own", x.own).put("bank", x.bank).put("acct", x.acct).put("ref", x.ref).put("who", x.who)
                    .put("balance", x.balance).put("copies", x.copies);
            if (x.toBank != null) o.put("toBank", x.toBank).put("toAcct", x.toAcct);
            out.put(o);
        }
        return out.toString();
    }

    /** The screens in use: a downloaded bundle if it is newer than the ones inside the app. */
    private int screensVersion() { return Math.max((int) versionCode(), store.getInt("web", 0)); }

    private void loadScreens() {
        final int n = store.getInt("web", 0);
        File page = new File(getFilesDir(), "web-" + n + "/index.html");
        ready = false;
        if (n <= versionCode() || !page.exists()) { web.loadUrl("file:///android_asset/index.html"); return; }
        web.loadUrl(Uri.fromFile(page).toString());
        // A bundle that does not start is dropped for good, and the built-in screens come back.
        web.postDelayed(new Runnable() { public void run() {
            if (!ready && store.getInt("web", 0) == n) {
                store.edit().remove("web").putInt("bad", n).apply();
                loadScreens();
            }
        } }, 8000);
    }

    private static byte[] fetch(String url, int limit) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        InputStream in = c.getInputStream();
        try { return Update.read(in, limit); } finally { in.close(); }
    }

    /** The key this app was signed with. Only bundles signed with it are run. */
    private PublicKey ownKey() throws Exception {
        byte[] cert = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES).signatures[0].toByteArray();
        return CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(cert)).getPublicKey();
    }

    private void install(byte[] zip, byte[] sig, int code) throws Exception {
        if (!Update.signed(zip, sig, ownKey())) throw new IOException("Bad signature");
        Map<String, byte[]> files = Update.unzip(zip);
        if (Update.number(files.get("version.txt")) != code) throw new IOException("Version mismatch");
        File dir = new File(getFilesDir(), "web-" + code);
        dir.mkdirs();
        for (Map.Entry<String, byte[]> f : files.entrySet()) {
            FileOutputStream o = new FileOutputStream(new File(dir, f.getKey()));
            o.write(f.getValue());
            o.close();
        }
    }

    /** Reads the newest GitHub release (tag v<number>) and takes what is new. Nothing about you is sent. */
    private synchronized void lookForUpdate(final boolean asked) {
        int code = -1;
        String tag = "";
        boolean installed = false;
        try {
            JSONObject release = new JSONObject(new String(fetch("https://api.github.com/repos/" + REPO + "/releases/latest", 1 << 20), "UTF-8"));
            code = Integer.parseInt(release.getString("tag_name").substring(1));
            Map<String, String> urls = new HashMap<String, String>();
            JSONArray assets = release.getJSONArray("assets");
            for (int i = 0; i < assets.length(); i++) {
                JSONObject asset = assets.getJSONObject(i);
                String url = asset.getString("browser_download_url");
                if (url.startsWith("https://github.com/" + REPO + "/")) urls.put(asset.getString("name"), url);
            }
            if (code > screensVersion() && code != store.getInt("bad", 0)) {
                byte[] zip = fetch(urls.get("web.zip"), 2 << 20);
                install(zip, fetch(urls.get("web.zip.sig"), 4096), code);
                // A release that changes the Java side needs the whole app.
                if (Update.number(Update.unzip(zip).get("native.txt")) > versionCode()) {
                    downloadUrl = urls.get(canAskSms ? "SpendTracker.apk" : "SpendTracker-share-only.apk");
                    tag = release.getString("tag_name");
                } else installed = true;
            }
        } catch (Exception e) { code = -1; }
        final int got = code;
        final String name = tag;
        final boolean updated = installed;
        runOnUiThread(new Runnable() { public void run() {
            if (updated) {
                store.edit().putInt("web", got).apply();
                loadScreens();
                Toast.makeText(MainActivity.this, "Updated to version " + got, Toast.LENGTH_SHORT).show();
            } else if (asked || !name.isEmpty())
                web.evaluateJavascript("window.update(" + got + "," + JSONObject.quote(name) + ")", null);
        } });
    }

    private void checkInBackground(final boolean asked) {
        checkedAt = System.currentTimeMillis();
        new Thread(new Runnable() { public void run() { lookForUpdate(asked); } }).start();
    }

    /** Sends one AI request to the person's own service. The tokens stay on this side of the screens. */
    private void callAi(final String path, String body) {
        Clerk.Reply r = postAi(path, body, "");
        // The service does not know this install yet: show it who is signed in, once.
        if (r.status == 401 && !Clerk.account(this).isEmpty()) {
            String proof = Clerk.sessionToken(this);
            if (!proof.isEmpty()) r = postAi(path, body, proof);
        }
        final String script = "window.aiDone(" + JSONObject.quote(path) + "," + r.status + "," + JSONObject.quote(r.body) + ")";
        runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript(script, null); } });
    }

    private Clerk.Reply postAi(String path, String body, String proof) {
        Clerk.Reply reply = new Clerk.Reply();
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(store.getString("aiUrl", RELAY) + path).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(60000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("x-app-token", store.getString("aiToken", ""));
            if (!proof.isEmpty()) c.setRequestProperty("x-clerk-token", proof);
            OutputStream o = c.getOutputStream();
            o.write(body.getBytes("UTF-8"));
            o.close();
            reply.status = c.getResponseCode();
            InputStream in = reply.status < 400 ? c.getInputStream() : c.getErrorStream();
            StringBuilder b = new StringBuilder();
            BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
            for (String line; (line = r.readLine()) != null; ) b.append(line);
            r.close();
            reply.body = b.toString();
        } catch (Exception e) { reply.status = 0; }
        return reply;
    }

    /** Fetches the new app and hands it to Android to install. */
    private void updateApp(final String url) {
        if (installing) return;
        installing = true;
        new Thread(new Runnable() { public void run() {
            try { InstallReceiver.install(getApplicationContext(), fetch(url, 20 << 20)); }
            catch (Exception e) { installFailed(); }
            installing = false;
        } }).start();
    }

    static void confirmInstall(Context context, Intent ask) {
        if (shown != null) shown.startActivity(ask);
        else context.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    static void installFailed() {
        final MainActivity app = shown;
        if (app != null) app.runOnUiThread(new Runnable() { public void run() { app.web.evaluateJavascript("window.updateFailed && window.updateFailed()", null); } });
    }

    private void onUi(final Runnable r) { runOnUiThread(r); }

    private class Bridge {
        @JavascriptInterface public String load() { return store.getString("state", "{}"); }
        @JavascriptInterface public void save(String s) { store.edit().putString("state", s).apply(); if (!asking) unlocked = true; }
        @JavascriptInterface public String transactions(String owner) {
            try { return collect(owner); } catch (JSONException e) { return "[]"; }
        }
        @JavascriptInterface public String balances() { return balances; }
        @JavascriptInterface public void reveal() { onUi(new Runnable() { public void run() { MainActivity.this.reveal(); } }); }
        @JavascriptInterface public String shared() { return sharedList().toString(); }
        @JavascriptInterface public void setShared(String s) { store.edit().putString("shared", s).apply(); }
        @JavascriptInterface public boolean addText(String s) { return MainActivity.this.addText(s); }
        @JavascriptInterface public boolean canReadSms() { return canAskSms; }
        @JavascriptInterface public boolean hasSms() { return canAskSms && smsGranted(); }
        @JavascriptInterface public void askSms() { onUi(new Runnable() { public void run() { MainActivity.this.askSms(); } }); }
        @JavascriptInterface public boolean alertsOn() { return MainActivity.this.alertsOn(); }
        @JavascriptInterface public void askAlerts() {
            onUi(new Runnable() { public void run() {
                // Android stops showing the question after two refusals: then only the settings page works.
                if (store.getBoolean("askedAlerts", false))
                    startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
                else MainActivity.this.askAlerts();
            } });
        }
        @JavascriptInterface public String takeReplies() { return ReplyReceiver.take(MainActivity.this); }
        @JavascriptInterface public String account() { return Clerk.account(MainActivity.this); }
        @JavascriptInterface public void signedIn(String email) {
            SharedPreferences.Editor e = store.edit();
            if (!store.getString("lastAccount", email).equalsIgnoreCase(email)) e.remove("aiToken");
            e.putString("account", email).putString("lastAccount", email).apply();
        }
        @JavascriptInterface public void signOut() {
            store.edit().putString("lastAccount", Clerk.account(MainActivity.this)).remove("account").apply();
            new Thread(new Runnable() { public void run() {
                Clerk.send(MainActivity.this, "DELETE", "/v1/client", "");
                Clerk.reset(MainActivity.this);
            } }).start();
        }
        @JavascriptInterface public void clerkReset() { Clerk.reset(MainActivity.this); }
        @JavascriptInterface public void clerk(final int id, final String path, final String form) {
            if (!Clerk.allowed(path)) return;
            new Thread(new Runnable() { public void run() {
                final Clerk.Reply r = Clerk.send(MainActivity.this, "POST", path, form);
                final String script = "window.clerkDone(" + id + "," + r.status + "," + JSONObject.quote(r.body) + ")";
                onUi(new Runnable() { public void run() { web.evaluateJavascript(script, null); } });
            } }).start();
        }
        @JavascriptInterface public boolean canLock() { return ((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isDeviceSecure(); }
        @JavascriptInterface public String version() { return String.valueOf(screensVersion()); }
        @JavascriptInterface public void ready() { ready = true; }
        @JavascriptInterface public void theme(final boolean light) {
            onUi(new Runnable() { public void run() {
                int color = light ? Color.rgb(245, 245, 245) : Color.BLACK;
                getWindow().setStatusBarColor(color);
                getWindow().setNavigationBarColor(color);
                getWindow().getDecorView().setSystemUiVisibility(light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | 0x10 : 0);
            } });
        }
        @JavascriptInterface public void shareText(String title, String text) {
            final Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, text);
            onUi(new Runnable() { public void run() { startActivity(Intent.createChooser(i, "Share")); } });
        }
        @JavascriptInterface public String aiUrl() { return store.getString("aiUrl", RELAY); }
        @JavascriptInterface public boolean aiReady() { return !store.getString("aiToken", "").isEmpty(); }
        @JavascriptInterface public void setAi(String url, String token) {
            SharedPreferences.Editor e = store.edit();
            if (url.startsWith("https://")) e.putString("aiUrl", url.replaceAll("/+$", ""));
            if (!token.isEmpty()) e.putString("aiToken", token);
            e.apply();
        }
        @JavascriptInterface public void ai(final String path, final String body) {
            if (path.equals("/ask") || path.equals("/categorize"))
                new Thread(new Runnable() { public void run() { callAi(path, body); } }).start();
        }
        @JavascriptInterface public void checkUpdate() { checkInBackground(true); }
        @JavascriptInterface public void install() {
            final String url = downloadUrl;
            if (url != null) updateApp(url);
        }
        @JavascriptInterface public void download() {
            final String url = downloadUrl;
            if (url != null) onUi(new Runnable() { public void run() { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } });
        }
        @JavascriptInterface public void exit() { onUi(new Runnable() { public void run() { finish(); } }); }
    }
}
