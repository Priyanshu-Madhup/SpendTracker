package com.priyanshu.spend;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import java.text.NumberFormat;
import java.util.*;
import org.json.JSONException;
import org.json.JSONObject;

/** When a bank SMS arrives for a payment with no clear name or category, asks what it was. */
public class SmsReceiver extends BroadcastReceiver {
    @Override public void onReceive(final Context context, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        if (Clerk.account(context).isEmpty()) return; // signed out: stay quiet
        SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (parts == null || parts.length == 0) return;
        String sender = parts[0].getOriginatingAddress();
        StringBuilder body = new StringBuilder();
        for (SmsMessage part : parts) body.append(part.getMessageBody());
        Inbox.rules(context);
        String bank = Ledger.bankOfSender(sender);
        final Ledger.Tx got = bank == null ? null : Ledger.parse(body.toString(), bank, System.currentTimeMillis());
        if (got == null) return;
        final PendingResult pending = goAsync();
        new Thread(new Runnable() { public void run() {
            try {
                // The messaging app files the SMS a moment later; the entry there gives the payment its identity.
                for (int attempt = 0; attempt < 3; attempt++) {
                    Thread.sleep(2500);
                    if (look(context, got)) break;
                }
            } catch (InterruptedException e) { /* nothing to ask then */ }
            finally { pending.finish(); }
        } }).start();
    }

    /** True once the message is in the inbox, whether or not there was anything to ask. */
    private static boolean look(Context context, Ledger.Tx got) {
        String mark = got.key.substring(got.key.indexOf(':'));
        List<Ledger.Tx> raw = Inbox.read(context);
        boolean filed = false;
        for (Ledger.Tx x : raw)
            if (x.key.endsWith(mark) && Math.abs(x.time - got.time) < 10 * 60000L) filed = true;
        if (!filed) return false;
        JSONObject state;
        try { state = new JSONObject(Inbox.store(context).getString("state", "{}")); }
        catch (JSONException e) { state = new JSONObject(); }
        for (Ledger.Tx x : Ledger.build(raw, state.optString("owner"))) {
            // A repeat of an earlier alert is merged into it, so it has no entry of its own here.
            if (!x.key.endsWith(mark) || Math.abs(x.time - got.time) >= 10 * 60000L) continue;
            boolean named = !Ledger.unnamed(x.who);
            JSONObject rules = state.optJSONObject("rules");
            boolean ruled = !x.who.equals("Payment") && !x.who.equals("Money in")
                    && rules != null && rules.has(x.who.toLowerCase(Locale.ROOT));
            if (x.own || ruled || Ledger.categorised(x.who) || (named && !x.out)) return true;
            String amount = "\u20b9" + NumberFormat.getNumberInstance(new Locale("en", "IN")).format(x.amt);
            Notify.ask(context, x.key, amount + (x.out ? " paid" : " received") + (named ? " \u00b7 " + x.who : ""),
                    x.bank + ". " + (named ? "Which category is this?" : "What was this for?"));
        }
        return true;
    }
}
