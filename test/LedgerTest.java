import com.priyanshu.spend.Ledger;
import java.util.*;

public class LedgerTest {
    static int failed = 0;
    static void check(boolean ok, String what) { if (!ok) { failed++; System.out.println("FAIL " + what); } }
    static Ledger.Tx sms(String sender, String body, long t) {
        Ledger.Tx x = Ledger.parse(body, Ledger.bankOfSender(sender), t);
        if (x != null) x.sms = true;
        return x;
    }
    public static void main(String[] args) throws Exception {
        Ledger.use(new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("assets/rules.txt")), "UTF-8"));
        try { Ledger.use("money (unclosed"); check(false, "bad rules taken"); } catch (IllegalArgumentException e) { /* kept the old ones */ }
        long t = 1798400000000L, min = 60000;
        Ledger.Tx a = sms("VM-HDFCBK-S", "Sent Rs.5,000.00\nFrom HDFC Bank A/C *1111\nTo ASHA RAO\nOn 27/12/26\nRef 600000000001\nNot You?", t);
        Ledger.Tx b = sms("AD-SBIUPI-S", "Dear SBI User, your A/c X2222-credited by Rs.5000 on 27Dec26 transfer from ASHA RAO Ref No 600000000001 -SBI", t + min);
        check(a != null && a.out && a.amt == 5000 && a.acct.equals("1111") && a.ref.equals("600000000001") && a.who.equals("ASHA RAO"), "hdfc sent");
        check(b != null && !b.out && b.amt == 5000 && b.acct.equals("2222") && b.bank.equals("SBI"), "sbi credit");
        Ledger.Tx c = sms("AD-SBIUPI-S", "Dear UPI user A/C X2222 debited by 250.0 on date 27Dec26 trf to Chai Point Refno 600000000002. -SBI", t + 2 * min);
        check(c != null && c.out && c.amt == 250 && c.who.equals("Chai Point"), "sbi debit without Rs");
        Ledger.Tx c2 = sms("VM-SBIINB-S", "Rs.250.00 debited from A/c XX2222 to Chai Point. UPI Ref 600000000002. Avl Bal Rs.1,234.50", t + 3 * min);
        check(c2 != null && c2.amt == 250 && c2.balance == 1234.50, "balance");
        List<Ledger.Tx> out = Ledger.build(Arrays.asList(a, b, c, c2), "");
        check(out.size() == 2, "transfer joined and repeat removed, got " + out.size());
        check(out.get(0).copies == 2 && !out.get(0).own, "repeat counted once");
        check(out.get(1).own && "SBI".equals(out.get(1).toBank), "own transfer");

        check(sms("VM-HDFCBK-S", "123456 is your OTP for Rs.500 debit", t) == null, "otp");
        check(sms("VM-HDFCBK-S", "Rs.499 will be debited on 01-01-27 for AutoPay", t) == null, "future debit");
        check(sms("VM-HDFCBK-S", "Txn of Rs.499 failed. Amount not debited", t) == null, "failed");
        check(Ledger.bankOfSender("+919999999999") == null, "personal number ignored");
        check(Ledger.bankOfSender("VM-SWIGGY-S") == null, "shop ignored");

        Ledger.Tx i = sms("VM-ICICIB-S", "ICICI Bank Acct XX333 debited for Rs 90.00 on 27-Dec-26; Ravi Stores credited. UPI:600000000003.", t);
        check(i != null && i.out && i.who.equals("Ravi Stores") && i.acct.equals("333"), "icici");
        Ledger.Tx d = sms("VM-HDFCBK-S", "Rs.100 sent from A/c XX1111 to Kiran. Ref 600000000004", t);
        Ledger.Tx e = sms("VM-HDFCBK-S", "Rs.100 sent from A/c XX1111 to Kiran. Ref 600000000005", t + min);
        check(Ledger.build(Arrays.asList(d, e), "").size() == 2, "two real payments kept");
        Ledger.Tx own = sms("VM-HDFCBK-S", "Rs.700 debited from A/c XX1111 to ASHA RAO. Ref 600000000006", t);
        check(Ledger.build(Arrays.asList(own), "Asha Rao").get(0).own, "owner name");
        check(Ledger.unnamed("Payment") && Ledger.unnamed("UPI 600000000007") && !Ledger.unnamed("Chai Point"), "unnamed payee");
        check(Ledger.categorised("Chai Point") && !Ledger.categorised("Ravi Kumar"), "category from name");
        Ledger.Tx bd = sms("JK-BOBSMS-S", "Rs.1.00 Dr. from A/C XXXXXX4444 and Cr. to asharao@nyes. Ref:000000000011. AvlBal:Rs4227.02(2026:12:29 12:47:20). Not you? Call 18005700/5000-BOB", t);
        check(bd != null && bd.out && bd.amt == 1 && bd.acct.equals("4444") && bd.ref.equals("000000000011") && bd.balance == 4227.02 && bd.who.equals("asharao@nyes") && bd.bank.equals("Baroda"), "bob debit");
        Ledger.Tx bc = sms("JK-BOBSMS-S", "Rs.250.00 Cr. to A/C XXXXXX4444. Ref:000000000012. AvlBal:Rs500.00 -BOB", t);
        check(bc != null && !bc.out && bc.amt == 250 && bc.balance == 500, "bob credit");
        check(sms("JK-BOBSMS-S", "Dear Customer, Your activation for bob World app has started. Never share OTPs - Bank of Baroda", t) == null, "bob notice");
        check(Ledger.build(Arrays.asList(bd), "Asha Rao").get(0).own, "bob to own upi id");
        Ledger.Tx only = Ledger.parseBalance("Available balance in your A/c XX1111 as on 29-12-26 is Rs. 5,000.50", "HDFC", t);
        check(only != null && only.balance == 5000.50 && only.acct.equals("1111"), "balance alert");
        check(Ledger.parseBalance("Avl Bal in A/c XX4444: INR 900. -BOB", "Baroda", t).balance == 900, "short balance alert");
        check(Ledger.parseBalance("Maintain a minimum balance of Rs 10000 in your account", "HDFC", t) == null, "minimum balance notice");
        check(Ledger.parseBalance("123456 is your OTP to check balance Rs 1", "HDFC", t) == null, "otp is not a balance");
        check(Ledger.parseBalance("Rs.100 debited from A/c XX1111. Avl Bal Rs 50", "HDFC", t) == null, "a payment is not a balance alert");
        check(Ledger.parseBalance("Balance in your account is Rs 70", null, t) == null, "no bank, no balance");
        check(Ledger.balances(Arrays.asList(bd), Arrays.asList(Ledger.parseBalance("Avl Bal in A/c XX4444: INR 900", "Baroda", t + 1000))).get(0).balance == 900, "newest balance wins");
        System.out.println(failed == 0 ? "ALL PASS" : failed + " failed");
        if (failed > 0) System.exit(1);
    }
}
