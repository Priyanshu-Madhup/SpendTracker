package com.priyanshu.spend;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import java.io.IOException;
import java.io.OutputStream;

/** Installs a new version of this app from memory, so no file is left in Downloads. Android checks the signature. */
public class InstallReceiver extends BroadcastReceiver {
    static void install(Context context, byte[] apk) throws IOException {
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        // Android 12 and later may let an app update itself without asking again.
        if (android.os.Build.VERSION.SDK_INT >= 31) {
            try { params.getClass().getMethod("setRequireUserAction", int.class).invoke(params, 2); }
            catch (Exception e) { /* it asks, as before */ }
        }
        int id = installer.createSession(params);
        PackageInstaller.Session session = installer.openSession(id);
        try {
            OutputStream out = session.openWrite("app.apk", 0, apk.length);
            out.write(apk);
            session.fsync(out);
            out.close();
            // Android writes the result into this intent, so from Android 12 it has to be mutable.
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (android.os.Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0);
            session.commit(PendingIntent.getBroadcast(context, id, new Intent(context, InstallReceiver.class), flags).getIntentSender());
        } catch (IOException e) {
            session.abandon();
            throw e;
        } finally { session.close(); }
    }

    @Override public void onReceive(Context context, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = (Intent) intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null) MainActivity.confirmInstall(context, ask);
        } else if (status != PackageInstaller.STATUS_SUCCESS && status != PackageInstaller.STATUS_FAILURE_ABORTED)
            MainActivity.installFailed();
    }
}
