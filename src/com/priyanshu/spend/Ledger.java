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

    private static final String[][] SENDERS = {
        {"HDFC", "HDFC"}, {"SBI", "SBI"}, {"ICICI", "ICICI"}, {"AXIS", "Axis"}, {"KOTAK", "Kotak"},
        {"CANBNK", "Canara"}, {"CANARA", "Canara"}, {"PNB", "PNB"}, {"BOB", "Baroda"}, {"UNIONB", "Union"},
        {"IDFC", "IDFC"}, {"INDUS", "IndusInd"}, {"FEDBNK", "Federal"}, {"FEDBK", "Federal"},
        {"INDBNK", "Indian Bank"}, {"YESB", "Yes Bank"}, {"BOIIND", "BOI"}, {"IOB", "IOB"}};

    private static Pattern p(String s) { return Pattern.compile(s, Pattern.CASE_INSENSITIVE); }
    private static final Pattern SKIP = p("\\bOTP\\b|one[- ]time password|will be (debited|credited|deducted)|has requested|requested money|collect request|\\bfailed\\b|\\bdeclined\\b|unsuccessful|is due\\b|due on|pre-?approved");
    private static final Pattern MONEY = p("(?:Rs\\.?|INR|\u20b9)\\s*([\\d,]+(?:\\.\\d{1,2})?)");
    private static final Pattern BARE = p("\\b(?:debited|credited) (?:by|with|for) ([\\d,]+(?:\\.\\d{1,2})?)");
    private static final Pattern OUT = p("\\b(debited|spent|sent|withdrawn|paid)\\b|\\bDr\\b\\.?(?= from\\b)"); // "Dr. from": Bank of Baroda
    private static final Pattern IN = p("\\b(credited|received|deposited|refunded)\\b|\\bCr\\b\\.?(?= to\\b)");
    private static final Pattern ACCT = p("(?:account|a/c|acct|\\bac\\b|card)(?:\\s*(?:no\\.?|number|ending(?:\\s+in|\\s+with)?))?[\\s:]*[x*.]*(\\d{3,6})");
    private static final Pattern REF = p("(?:\\bref(?:erence)?\\s*(?:no|number)?|refno|\\bupi(?: ref)?(?: no)?|\\brrn)\\s*[.:/ -]*\\s*(\\d{9,16})");
    private static final Pattern BAL = p("(?:(?:avl|available|clear|a/c)\\s*|\\b)bal(?:ance)?\\b[^0-9]{0,18}?([\\d,]+(?:\\.\\d{1,2})?)");
    private static final Pattern BANKWORD = p("\\b(HDFC|SBI|ICICI|Axis|Kotak|Canara|PNB|Baroda|Union Bank|IDFC|IndusInd|Federal|Indian Bank|Yes Bank|BOI|IOB)\\b");
    private static final Pattern[] WHO = {
        p("VPA \\S+ \\(([^)]+)\\)"),
        p("; *([^;.]{2,40}?) credited"),
        p("\\b(?:to|from) +(?:VPA +)?([A-Za-z0-9._-]+@[A-Za-z][A-Za-z0-9]*)"),
        p("\\b(?:trf to|transfer to|sent to|paid to|to|at|from|by) +(?!a/c|your|account|acct|rs\\.?|inr|hdfc|sbi|icici|axis|kotak|bank)([A-Za-z][A-Za-z0-9 .&'_-]{1,39}?)(?= +(?:on|ref|refno|upi|via|avl)\\b|[.;,(]|$)")};

    /** The bank behind an SMS sender ID such as VM-HDFCBK-S, or null for any other sender. */
    public static String bankOfSender(String address) {
        if (address == null) return null;
        String a = address.toUpperCase(Locale.ROOT);
        if (a.matches("\\+?[0-9 ]+")) return null; // a personal number can write anything
        String[] parts = a.split("-");
        String id = parts.length > 1 ? parts[1] : parts[0];
        for (String[] s : SENDERS) if (id.contains(s[0])) return s[1];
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
        String t = raw.replaceAll("\\s+", " ").trim();
        if (SKIP.matcher(t).find()) return null;
        double amt = -1;
        Matcher m = MONEY.matcher(t);
        while (m.find()) {
            String before = t.substring(Math.max(0, m.start() - 18), m.start());
            if (before.matches("(?is).*(\\b|avl)(bal|balance|limit|lmt)\\b[^.]*")) continue;
            amt = num(m.group(1));
            break;
        }
        if (amt < 0) { m = BARE.matcher(t); if (m.find()) amt = num(m.group(1)); }
        Matcher o = OUT.matcher(t), i = IN.matcher(t);
        int out = o.find() ? o.start() : -1, in = i.find() ? i.start() : -1;
        if (!(amt > 0) || (out < 0 && in < 0)) return null;

        Tx x = new Tx();
        x.amt = amt;
        x.time = time;
        x.out = out >= 0 && (in < 0 || out < in);
        if ((m = ACCT.matcher(t)).find()) { String d = m.group(1); x.acct = d.substring(Math.max(0, d.length() - 4)); }
        if ((m = REF.matcher(t)).find()) x.ref = m.group(1);
        if ((m = BAL.matcher(t)).find()) x.balance = num(m.group(1));
        if (bank != null) x.bank = bank;
        else if ((m = BANKWORD.matcher(t.replaceAll("\\S+@\\S+", " "))).find()) x.bank = m.group(1).length() < 5 ? m.group(1).toUpperCase(Locale.ROOT) : m.group(1);
        for (Pattern w : WHO) if ((m = w.matcher(t)).find()) { x.who = m.group(1).trim(); break; }
        if (x.who.isEmpty()) x.who = x.out ? "Payment" : "Money in";
        x.key = time / 1000 + ":" + t.hashCode();
        return x;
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
