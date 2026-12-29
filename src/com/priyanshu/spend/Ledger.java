package com.priyanshu.spend;

import java.util.*;
import java.util.regex.*;

/** Reading and matching of bank alerts. Plain Java, so it can be tested off the phone. */
public final class Ledger {
    public static final class Tx {
        public long time;
        public double amt, balance = -1;
        public boolean out, own, sms;
        public String bank = "Bank", acct = "", ref = "", who = "", key = "";
        public String toBank, toAcct; // set when both sides of a move were seen: bank/acct is the sender
        public int copies = 1;
        public String account() { return acct.isEmpty() ? bank : bank + " " + acct; }
        public String toAccount() { return toAcct.isEmpty() ? toBank : toBank + " " + toAcct; }
    }

    private static Pattern p(String s) { return Pattern.compile(s, Pattern.CASE_INSENSITIVE); }
    /** What assets/rules.txt says about reading an alert. */
    private static final class Rules {
        final Map<String, Pattern> one = new HashMap<String, Pattern>();
        final List<Pattern> who = new ArrayList<Pattern>();
        final List<String[]> senders = new ArrayList<String[]>();
    }
    private static volatile Rules rules;

    /** Takes a new set of rules, whole or not at all: anything wrong or missing keeps the old ones. */
    public static void use(String text) {
        Rules r = new Rules();
        for (String line : text.split("\n")) {
            line = line.trim();
            int space = line.indexOf(' ');
            if (line.startsWith("#") || space < 0) continue;
            String name = line.substring(0, space), value = line.substring(space + 1);
            if (name.equals("sender")) r.senders.add(value.split("=", 2));
            else if (name.equals("who")) r.who.add(p(value));
            else r.one.put(name, p(value));
        }
        for (String need : new String[]{"skip", "money", "bare", "out", "in", "acct", "ref", "bal", "bankword", "balskip"})
            if (!r.one.containsKey(need)) throw new IllegalArgumentException("No rule " + need);
        if (r.who.isEmpty() || r.senders.isEmpty()) throw new IllegalArgumentException("Rules incomplete");
        for (String[] sender : r.senders) if (sender.length != 2) throw new IllegalArgumentException("Bad sender");
        rules = r;
    }

    /** The bank behind an SMS sender ID such as VM-HDFCBK-S, or null for any other sender. */
    public static String bankOfSender(String address) {
        if (address == null) return null;
        String a = address.toUpperCase(Locale.ROOT);
        if (a.matches("\\+?[0-9 ]+")) return null; // a personal number can write anything
        String[] parts = a.split("-");
        String id = parts.length > 1 ? parts[1] : parts[0];
        for (String[] s : rules.senders) if (id.contains(s[0])) return s[1];
        return null;
    }

    // The same words assets/logic.js sorts into categories; test/logic.test.js checks that they match.
    private static final String[] CATEGORY_WORDS = {
        "swiggy|zomato|cafe|hotel|restaurant|food|pizza|domino|kfc|mcdonald|bakery|tea|chai|hospitality|ice cream|biryani|mess|canteen|juice",
        "blinkit|zepto|instamart|bigbasket|dmart|supermarket|grocer|kirana|mart\\b|provision",
        "uber|ola\\b|rapido|metro|irctc|bmtc|petrol|fuel|hpcl|iocl|bpcl|fastag|redbus|indigo|air india",
        "amazon|flipkart|myntra|ajio|meesho|nykaa|decathlon|croma|reliance|store|fashion",
        "airtel|jio|vodafone|\\bvi\\b|electric|bescom|broadband|recharge|water|gas|insurance|rent\\b",
        "netflix|spotify|prime video|hotstar|youtube|bookmyshow|pvr|inox|steam|game",
        "pharm|medical|apollo|hospital|clinic|lab\\b|diagnostic",
        "college|university|school|course|udemy|coursera|book",
        "openrouter|openai|anthropic|claude|github|vercel|google cloud|aws|azure|railway|hostinger|domain",
        "atm|cash|withdraw",
    };

    /** No real name in the alert: the placeholder, a UPI ID or just a reference number. */
    public static boolean unnamed(String who) {
        return who.equals("Payment") || who.equals("Money in") || who.contains("@") || who.matches(".*\\d{6,}.*");
    }

    /** True if the payee name alone says which category this is. */
    public static boolean categorised(String who) {
        for (String words : CATEGORY_WORDS) if (p(words).matcher(who).find()) return true;
        return false;
    }

    private static double num(String s) {
        try { return Double.parseDouble(s.replace(",", "")); } catch (NumberFormatException e) { return -1; }
    }

    /** One alert to one entry, or null if no money moved. bank may be null for shared or pasted text. */
    public static Tx parse(String raw, String bank, long time) {
        if (raw == null) return null;
        Rules r = rules;
        String t = raw.replaceAll("\\s+", " ").trim();
        if (r.one.get("skip").matcher(t).find()) return null;
        double amt = -1;
        Matcher m = r.one.get("money").matcher(t);
        while (m.find()) {
            String before = t.substring(Math.max(0, m.start() - 18), m.start());
            if (r.one.get("balskip").matcher(before).matches()) continue;
            amt = num(m.group(1));
            break;
        }
        if (amt < 0) { m = r.one.get("bare").matcher(t); if (m.find()) amt = num(m.group(1)); }
        Matcher o = r.one.get("out").matcher(t), i = r.one.get("in").matcher(t);
        int out = o.find() ? o.start() : -1, in = i.find() ? i.start() : -1;
        if (!(amt > 0) || (out < 0 && in < 0)) return null;

        Tx x = new Tx();
        x.amt = amt;
        x.time = time;
        x.out = out >= 0 && (in < 0 || out < in);
        if ((m = r.one.get("acct").matcher(t)).find()) { String d = m.group(1); x.acct = d.substring(Math.max(0, d.length() - 4)); }
        if ((m = r.one.get("ref").matcher(t)).find()) x.ref = m.group(1);
        x.balance = balanceIn(r, t);
        x.bank = bankIn(r, t, bank);
        for (Pattern w : r.who) if ((m = w.matcher(t)).find()) { x.who = m.group(1).trim(); break; }
        if (x.who.isEmpty()) x.who = x.out ? "Payment" : "Money in";
        x.key = time / 1000 + ":" + t.hashCode();
        return x;
    }

    private static double balanceIn(Rules r, String t) {
        Matcher m = r.one.get("bal").matcher(t);
        if (m.find()) return num(m.group(1));
        // "Balance in your account XX1234 is Rs 500": the amount sits further from the word.
        Pattern far = r.one.get("balfar");
        if (far != null && (m = far.matcher(t)).find()) return num(m.group(1));
        return -1;
    }

    private static String bankIn(Rules r, String t, String sender) {
        if (sender != null) return sender;
        Matcher m = r.one.get("bankword").matcher(t.replaceAll("\\S+@\\S+", " "));
        if (!m.find()) return "Bank";
        return m.group(1).length() < 5 ? m.group(1).toUpperCase(Locale.ROOT) : m.group(1);
    }

    /** An alert that only states a balance, with no money moving. Null for anything else. */
    public static Tx parseBalance(String raw, String bank, long time) {
        if (raw == null || parse(raw, bank, time) != null) return null;
        Rules r = rules;
        String t = raw.replaceAll("\\s+", " ").trim();
        if (r.one.get("skip").matcher(t).find()) return null;
        Pattern not = r.one.get("notbal");
        if (not != null && not.matcher(t).find()) return null;
        Tx x = new Tx();
        x.balance = balanceIn(r, t);
        x.bank = bankIn(r, t, bank);
        if (x.balance < 0 || x.bank.equals("Bank")) return null;
        Matcher m = r.one.get("acct").matcher(t);
        if (m.find()) { String d = m.group(1); x.acct = d.substring(Math.max(0, d.length() - 4)); }
        x.time = time;
        return x;
    }

    /** The newest stated balance of every account, from payment alerts and balance alerts alike. */
    public static List<Tx> balances(List<Tx> payments, List<Tx> notices) {
        List<Tx> all = new ArrayList<Tx>(payments);
        all.addAll(notices);
        Collections.sort(all, new Comparator<Tx>() { public int compare(Tx a, Tx b) { return Long.compare(b.time, a.time); } });
        List<Tx> out = new ArrayList<Tx>();
        Set<String> seen = new HashSet<String>();
        for (Tx x : all) if (x.balance >= 0 && seen.add(x.bank + " " + x.acct)) out.add(x);
        return out;
    }

    private static String norm(String s) { return s.toLowerCase(Locale.ROOT).replaceAll("[^a-z]", ""); }

    private static boolean sameAcct(Tx a, Tx b) {
        return a.bank.equals(b.bank) && (a.acct.isEmpty() || b.acct.isEmpty() || a.acct.equals(b.acct));
    }

    private static boolean duplicate(Tx a, Tx b) {
        if (a.out != b.out || a.amt != b.amt || !sameAcct(a, b)) return false;
        if (!a.ref.isEmpty() && !b.ref.isEmpty()) return a.ref.equals(b.ref);
        long apart = Math.abs(a.time - b.time);
        return apart < 3 * 60000L || (a.sms != b.sms && apart < 36 * 3600000L);
    }

    /** Removes repeats, joins the two sides of a move between own accounts, marks moves that name the owner. Newest first. */
    public static List<Tx> build(List<Tx> raw, String owner) {
        List<Tx> all = new ArrayList<Tx>(raw);
        Collections.sort(all, new Comparator<Tx>() { public int compare(Tx a, Tx b) { return Long.compare(a.time, b.time); } });
        List<Tx> once = new ArrayList<Tx>();
        next:
        for (Tx x : all) {
            for (Tx y : once) if (duplicate(x, y)) { y.copies++; continue next; }
            once.add(x);
        }
        Set<Tx> used = new HashSet<Tx>();
        // Same reference first, then same amount a few minutes apart.
        for (int pass = 0; pass < 2; pass++) {
            for (Tx a : once) {
                if (!a.out || a.toBank != null) continue;
                Tx best = null;
                for (Tx b : once) {
                    if (b.out || used.contains(b) || a.amt != b.amt || sameAcct(a, b)) continue;
                    boolean sameRef = !a.ref.isEmpty() && a.ref.equals(b.ref);
                    boolean close = Math.abs(a.time - b.time) <= 5 * 60000L && (a.ref.isEmpty() || b.ref.isEmpty());
                    if (pass == 0 ? sameRef : close) { best = b; break; }
                }
                if (best != null) {
                    a.toBank = best.bank; a.toAcct = best.acct; a.own = true;
                    used.add(best);
                }
            }
        }
        once.removeAll(used);
        String me = norm(owner == null ? "" : owner);
        if (me.length() >= 4) for (Tx x : once) if (norm(x.who).contains(me)) x.own = true;
        Collections.reverse(once);
        return once;
    }
}
