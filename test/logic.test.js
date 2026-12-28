require("../assets/logic.js");
const L = globalThis.Logic, assert = require("assert");
const at = (m, d) => new Date(2026, m, d, 12).getTime();
const t = (key, time, amt, out, who, extra) => ({ key, time, amt, out, who, bank: "HDFC", acct: "1111", balance: -1, copies: 1, ...extra });
const bank = [
  t("a", at(10, 5), 499, true, "Netflix"), t("b", at(11, 5), 499, true, "Netflix"),
  t("c", at(11, 6), 200, true, "Chai Cafe"), t("d", at(11, 1), 1000, false, "Employer"),
  t("e", at(11, 7), 5000, true, "Me", { own: true, toBank: "SBI", toAcct: "2222" }),
];
const tx = L.merge(bank, { manual: [] });
const m = L.month(tx, 2026 * 12 + 11, at(11, 10));
assert.strictEqual(m.spent, 699); assert.strictEqual(m.income, 1000); assert.strictEqual(m.saved, 301);
assert.strictEqual(m.cats[0][0], "Entertainment");
assert.strictEqual(L.recurring(tx)[0].who, "Netflix");
assert.strictEqual(L.accounts(tx).find(a => a.bank === "SBI").in, 5000);
assert.strictEqual(L.merge(bank, { fix: { c: { gone: true } } }).length, 4);
assert.ok(L.csv([{ ...tx[0], who: "=1+1" }]).includes("\"'=1+1\""));
const d = JSON.stringify(L.db(L.merge([t("z", at(11, 2), 10, true, "asha@okbank 9999999999", { ref: "600000000001" })], {}), 0));
assert.ok(!/9999999999|okbank|600000000001|1111/.test(d), "database leaks an identifier");
assert.deepStrictEqual(L.bankOf("SBI"), { slug: "sbin", name: "State Bank of India" });
assert.strictEqual(L.bankOf("BOI").name, "Bank of India");
assert.strictEqual(L.bankOf("Indian Bank").name, "Indian Bank");
assert.strictEqual(L.bankOf("Kotak").name, "Kotak Mahindra Bank");
assert.strictEqual(L.bankOf("Cash").slug, "");
const data = L.db(L.merge(bank, { manual: [] }), 500, { Food: 100 });
let r = L.query(data, { table: "transactions", where: [["type", "=", "expense"], ["month", "=", "2026-12"]], aggregate: [["sum", "amount", "total"]] });
assert.strictEqual(r.rows[0].total, 699);
r = L.query(data, { table: "transactions", where: [["type", "=", "Expense"]], order_by: [["amount", "desc"]], select: ["payee", "amount"], limit: 1 });
assert.strictEqual(r.rows.length, 1); assert.deepStrictEqual(Object.keys(r.rows[0]), ["payee", "amount"]);
assert.ok(L.query(data, { table: "transactions", group_by: ["bank"], aggregate: [["count", "amount", "n"]] }).rows.length > 0);
assert.ok(L.query(data, { table: "__proto__" }).error);
assert.ok(L.query(data, { table: "transactions", where: [["acct", "=", "1111"]] }).error);
assert.ok(L.query(data, { table: "transactions", where: [["date", "constructor", 1]] }).error);
console.log("logic ok");
