/* Money maths only: no DOM, so it runs under node for tests. */
(function (root) {
  const CATS = {
    Food: /swiggy|zomato|cafe|hotel|restaurant|food|pizza|domino|kfc|mcdonald|bakery|tea|chai|hospitality|ice cream|biryani|mess|canteen|juice/i,
    Groceries: /blinkit|zepto|instamart|bigbasket|dmart|supermarket|grocer|kirana|mart\b|provision/i,
    Transport: /uber|ola\b|rapido|metro|irctc|bmtc|petrol|fuel|hpcl|iocl|bpcl|fastag|redbus|indigo|air india/i,
    Shopping: /amazon|flipkart|myntra|ajio|meesho|nykaa|decathlon|croma|reliance|store|fashion/i,
    Bills: /airtel|jio|vodafone|\bvi\b|electric|bescom|broadband|recharge|water|gas|insurance|rent\b/i,
    Entertainment: /netflix|spotify|prime video|hotstar|youtube|bookmyshow|pvr|inox|steam|game/i,
    Health: /pharm|medical|apollo|hospital|clinic|lab\b|diagnostic/i,
    Education: /college|university|school|course|udemy|coursera|book/i,
    Software: /openrouter|openai|anthropic|claude|github|vercel|google cloud|aws|azure|railway|hostinger|domain/i,
    Cash: /atm|cash|withdraw/i,
  };
  const NAMES = [...Object.keys(CATS), "Other"];

  const categoryOf = who => NAMES.find(c => CATS[c] && CATS[c].test(who)) || "Other";

  /* No real name in the alert: the placeholder, a UPI ID or just a reference number. */
  const unnamed = who => who === "Payment" || who === "Money in" || /@|\d{6,}/.test(who);
  const placeholder = who => who === "Payment" || who === "Money in";
  const needsDetail = t => !t.own && (t.out ? t.cat === "Other" : unnamed(t.who));

  /* What was typed into a notification: a category, a name, or both ("Food, lunch with Ravi"). */
  function reply(text, t) {
    const self = /^\s*(?:(?:self|own)[\s-]*transfer\b|self\s*$)[\s,;:-]*/i;
    if (self.test(text)) {
      const note = String(text).replace(self, "").trim();
      return note ? { own: true, note } : { own: true };
    }
    const find = w => NAMES.find(c => c.toLowerCase() === w.trim().toLowerCase());
    let cat, rest = [];
    for (const part of String(text).split(/[,;]| - /)) {
      const c = !cat && find(part);
      if (c) cat = c; else if (part.trim()) rest.push(part.trim());
    }
    if (!cat && rest.length) {
      const [first, ...more] = rest[0].split(/\s+/);
      if (find(first)) { cat = find(first); rest[0] = more.join(" "); }
    }
    const words = rest.filter(Boolean).join(", "), change = {};
    if (words && unnamed(t.who)) {
      change.who = words;
      if (!cat && categoryOf(words) !== "Other") cat = categoryOf(words);
    } else if (words) change.note = words;
    if (cat) change.cat = cat;
    return change;
  }

  /* The one payment that can only be the other side of this transfer: same amount, other way, other account. */
  function otherSide(list, t) {
    const near = list.filter(x => !x.own && x.key !== t.key && x.amt === t.amt && x.out !== t.out &&
      (x.bank !== t.bank || (x.acct && t.acct && x.acct !== t.acct)) && Math.abs(x.time - t.time) <= 1800000);
    return near.length === 1 ? near[0] : null;
  }

  /* Phone alerts + cash entries + the person's corrections. */
/* banks:start (tools/banks.py) */
  const BANKS = {"abbl":["AB Bank"],"abna":["NatWest Markets"],"airp":["Airtel Payments Bank"],"anzb":["Australia and New Zealand Banking Group"],"aubl":["AU Small Finance Bank","AU"],"barb":["Bank of Baroda","Baroda","BOB"],"barc":["Barclays Bank"],"bbkm":["Bank of Bahrain and Kuwait"],"bcey":["Bank of Ceylon"],"bdbl":["Bandhan Bank"],"bkid":["Bank of India","BOI"],"bnpa":["BNP Paribas"],"bofa":["Bank of America"],"botm":["MUFG Bank"],"cbin":["Central Bank of India","CBI"],"chas":["J.P. Morgan Chase Bank"],"citi":["Citibank"],"ciub":["City Union Bank"],"clbl":["Capital Small Finance Bank"],"cnrb":["Canara Bank","Canara"],"crly":["Crédit Agricole Corporate and Investment Bank"],"csbk":["CSB Bank"],"ctcb":["CTBC Bank"],"dbss":["DBS Bank India"],"dcbl":["DCB Bank"],"deut":["Deutsche Bank"],"dlxb":["Dhanlaxmi Bank"],"ebil":["Emirates NBD Bank"],"esfb":["Equitas Small Finance Bank"],"esmf":["ESAF Small Finance Bank"],"fdrl":["Federal Bank","Federal"],"fino":["Fino Payments Bank"],"firn":["FirstRand Bank"],"hdfc":["HDFC Bank","HDFC"],"hsbc":["HSBC"],"hvbk":["Woori Bank"],"ibbk":["Maybank Indonesia"],"ibkl":["IDBI Bank","IDBI"],"ibko":["Industrial Bank of Korea"],"icbk":["Industrial and Commercial Bank of China"],"icic":["ICICI Bank","ICICI"],"idfb":["IDFC FIRST Bank","IDFC"],"idib":["Indian Bank","Indian"],"indb":["IndusInd Bank","IndusInd"],"ioba":["Indian Overseas Bank","IOB"],"ipos":["India Post Payments Bank","IPPB"],"jaka":["Jammu & Kashmir Bank"],"jiop":["Jio Payments Bank"],"jsfb":["Jana Small Finance Bank"],"karb":["Karnataka Bank"],"kbkb":["KB Kookmin Bank"],"kkbk":["Kotak Mahindra Bank","Kotak"],"koex":["Hana Bank"],"kvbl":["Karur Vysya Bank"],"mahb":["Bank of Maharashtra","BOM"],"mhcb":["Mizuho Bank"],"mshq":["Mashreq Bank"],"nbad":["First Abu Dhabi Bank"],"nesf":["slice Small Finance Bank"],"nosc":["Scotiabank"],"ntbl":["Nainital Bank"],"psib":["Punjab & Sind Bank"],"punb":["Punjab National Bank","PNB"],"qnba":["Qatar National Bank"],"rabo":["Rabobank"],"ratn":["RBL Bank","RBL"],"sabr":["Sberbank"],"sbin":["State Bank of India","SBI"],"sbld":["Sonali Bank"],"scbl":["Standard Chartered Bank","StanChart"],"shbk":["Shinhan Bank"],"sibl":["South Indian Bank"],"smbc":["Sumitomo Mitsui Banking Corporation"],"smcb":["Shivalik Small Finance Bank"],"soge":["Société Générale"],"stcb":["SBM Bank India"],"sury":["Suryoday Small Finance Bank"],"tmbl":["Tamilnad Mercantile Bank"],"ubin":["Union Bank of India","Union"],"ucba":["UCO Bank"],"ujvn":["Ujjivan Small Finance Bank"],"unba":["Unity Small Finance Bank"],"uovb":["United Overseas Bank"],"utib":["Axis Bank","Axis"],"utks":["Utkarsh Small Finance Bank"],"yesb":["YES Bank","Yes"]};
/* banks:end */
  const bankKey = s => String(s).toLowerCase().replace(/&/g, "and").replace(/\b(bank|limited|ltd|the)\b/g, "").replace(/[^a-z0-9]/g, "");
  const byKey = new Map();
  for (const [slug, names] of Object.entries(BANKS)) for (const n of names) byKey.set(bankKey(n), { slug, name: names[0] });
  /* Whatever an alert called the bank -> its official name and logo. */
  const bankOf = raw => byKey.get(bankKey(raw)) || { slug: "", name: raw };

  function merge(bank, state) {
    const fix = state.fix || {}, rules = state.rules || {};
    return bank.concat(state.manual || []).map(t => {
      const f = fix[t.key] || {};
      if (f.gone) return null;
      const who = f.who || t.who;
      return { ...t, who, own: f.own ?? !!t.own, cat: f.cat || (placeholder(who) ? "" : rules[who.toLowerCase()]) || t.cat || (t.out ? categoryOf(who) : "Income"), note: f.note || t.note || "" };
    }).filter(Boolean).sort((a, b) => b.time - a.time);
  }

  const monthKey = ms => { const d = new Date(ms); return d.getFullYear() * 12 + d.getMonth(); };
  const daysIn = k => new Date(Math.floor(k / 12), (k % 12) + 1, 0).getDate();
  const sum = (list, f) => list.reduce((s, t) => s + f(t), 0);

  function month(tx, k, now) {
    const list = tx.filter(t => monthKey(t.time) === k);
    const real = list.filter(t => !t.own);
    const spends = real.filter(t => t.out);
    const spent = sum(spends, t => t.amt), income = sum(real.filter(t => !t.out), t => t.amt);
    const days = daysIn(k), current = monthKey(now) === k;
    const gone = current ? new Date(now).getDate() : days;
    const daily = Array(days).fill(0), weekday = Array(7).fill(0), cats = {}, who = {};
    for (const t of spends) {
      const d = new Date(t.time);
      daily[d.getDate() - 1] += t.amt;
      weekday[d.getDay()] += t.amt;
      cats[t.cat] = (cats[t.cat] || 0) + t.amt;
      const m = who[t.who] || (who[t.who] = { name: t.who, total: 0, n: 0 });
      m.total += t.amt; m.n++;
    }
    return {
      list, spent, income, saved: income - spent,
      rate: income > 0 ? Math.round((income - spent) / income * 100) : null,
      daily, weekday, days, gone, current,
      perDay: spent / gone,
      forecast: current ? spent / gone * days : spent,
      cats: Object.entries(cats).sort((a, b) => b[1] - a[1]),
      merchants: Object.values(who).sort((a, b) => b.total - a.total),
      biggest: spends.slice().sort((a, b) => b.amt - a.amt)[0] || null,
    };
  }

  const trend = (tx, k, n, now) => Array.from({ length: n }, (_, i) => {
    const key = k - n + 1 + i, m = month(tx, key, now);
    return { key, spent: m.spent, income: m.income };
  });

  /* Same payee, similar amount, about a month apart. */
  function recurring(tx) {
    const by = {};
    for (const t of tx) if (t.out && !t.own && !/^payment$/i.test(t.who)) (by[t.who.toLowerCase()] ||= []).push(t);
    const out = [];
    for (const l of Object.values(by)) {
      l.sort((a, b) => a.time - b.time);
      let hits = 0;
      for (let i = 1; i < l.length; i++) {
        const days = (l[i].time - l[i - 1].time) / 864e5;
        if (days >= 26 && days <= 35 && Math.abs(l[i].amt - l[i - 1].amt) <= l[i - 1].amt * 0.1) hits++; else if (days > 3) hits = 0;
      }
      if (hits >= 1) { const last = l[l.length - 1]; out.push({ who: last.who, amt: last.amt, next: last.time + 30 * 864e5 }); }
    }
    return out.sort((a, b) => a.next - b.next);
  }

  /* The next date of a payment the user added: first is any one date it falls on. */
  function due(item, now) {
    const today = new Date(now).setHours(0, 0, 0, 0), first = new Date(item.first);
    const nth = k => {
      if (item.every === "Weekly") return new Date(first.getFullYear(), first.getMonth(), first.getDate() + 7 * k).getTime();
      const month = first.getMonth() + k * (item.every === "Yearly" ? 12 : 1);
      // the 31st falls on the last day of a shorter month
      return new Date(first.getFullYear(), month, Math.min(first.getDate(), new Date(first.getFullYear(), month + 1, 0).getDate())).getTime();
    };
    let k = 0;
    while (nth(k) < today) k++;
    return nth(k);
  }

  /* The user's own recurring payments, then the spotted ones that are not already among them. */
  function subscriptions(tx, manual, now) {
    const own = (manual || []).map(m => ({ ...m, next: due(m, now) })), names = new Set(own.map(m => m.who.trim().toLowerCase()));
    return own.concat(recurring(tx).filter(r => !names.has(r.who.trim().toLowerCase()))).sort((a, b) => a.next - b.next);
  }

  /* One entry per account, with the newest balance any alert stated. stated comes from the phone. */
  function balances(tx, stated) {
    const list = [];
    const add = (bank, acct, balance, at) => {
      if (bank === "Cash" || bank === "Bank") return;
      const name = bankOf(bank).name, same = list.filter(a => a.name === name);
      // an alert without an account number belongs to the bank's only account
      let a = same.find(x => x.acct === acct) || (!acct && same.length === 1 ? same[0] : same.find(x => !x.acct));
      if (!a) list.push(a = { name, bank, acct, balance: null, at: 0 });
      if (acct) a.acct = acct;
      if (balance >= 0 && at >= a.at) { a.balance = balance; a.at = at; }
    };
    for (const t of tx) {
      add(t.bank, t.acct, t.balance, t.time);
      if (t.toBank) add(t.toBank, t.toAcct || "", -1, 0);
    }
    for (const s of stated || []) add(s.bank, s.acct, s.balance, s.at);
    return list.sort((a, b) => a.name.localeCompare(b.name) || a.acct.localeCompare(b.acct));
  }

  /* One entry per bank with its newest stated balance. chosen: the banks picked in the profile; none picked means all. */
  function byBank(tx, stated, chosen) {
    const map = new Map();
    const get = name => map.get(name) || map.set(name, { name, bank: name, acct: "", balance: null, at: 0, in: 0, out: 0 }).get(name);
    for (const name of chosen || []) get(name);
    for (const a of balances(tx, stated)) {
      const b = get(a.name);
      if (a.balance !== null && a.at >= b.at) Object.assign(b, { acct: a.acct, balance: a.balance, at: a.at });
      else if (b.balance === null) b.acct ||= a.acct;
    }
    for (const a of accounts(tx)) {
      const b = map.get(bankOf(a.bank).name);
      if (b) { b.in += a.in; b.out += a.out; }
    }
    const list = [...map.values()].filter(b => !chosen?.length || chosen.includes(b.name));
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }

  function accounts(tx) {
    const map = {};
    const get = (bank, acct) => map[bank + acct] || (map[bank + acct] = { bank, acct, balance: null, at: 0, in: 0, out: 0, n: 0 });
    for (const t of tx) { // newest first
      if (t.bank === "Cash") continue;
      const a = get(t.bank, t.acct);
      a.n++;
      if (t.out) a.out += t.amt; else a.in += t.amt;
      if (t.balance >= 0 && a.balance === null) { a.balance = t.balance; a.at = t.time; }
      if (t.toBank) { const b = get(t.toBank, t.toAcct); b.in += t.amt; b.n++; }
    }
    return Object.values(map);
  }

  const csv = tx => ["Date,Type,Amount,Payee,Category,Account,Note"].concat(tx.map(t => [
    new Date(t.time).toISOString().slice(0, 10), t.own ? "Transfer" : t.out ? "Expense" : "Income", t.amt,
    t.who, t.cat, (bankOf(t.bank).name + " " + t.acct).trim(), t.note,
  ].map(v => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // a payee name must not run as a spreadsheet formula
    return '"' + s.replace(/"/g, '""') + '"';
  }).join(","))).join("\n");

  /* ---------- Finny's database: built on the phone from the local records, queried by the model ---------- */
  const SCHEMA = {
    transactions: {
      about: "One row per payment or receipt, newest first. Spending is type='expense'. Money moved between the user's own accounts is type='transfer' and is neither spending nor income.",
      fields: { id: "row id, used to show the payment as a card", date: "YYYY-MM-DD", time: "HH:MM", month: "YYYY-MM", weekday: "Monday..Sunday", amount: "rupees, always positive", type: "expense | income | transfer", payee: "who was paid, or who paid", category: CATEGORIES_HINT(), bank: "official bank name, or Cash", to_bank: "receiving bank of a transfer", note: "the user's note" },
    },
    accounts: { about: "One row per bank account.", fields: { bank: "official bank name", money_in: "all time", money_out: "all time", balance: "last balance an alert stated, or null", balance_date: "YYYY-MM-DD or null" } },
    subscriptions: { about: "Payments that repeat, spotted by the app or added by the user.", fields: { payee: "", amount: "rupees", next_expected: "YYYY-MM-DD" } },
    budgets: { about: "Monthly limits the user set. category 'ALL' is the limit for everything.", fields: { category: "", monthly_limit: "rupees" } },
  };
  function CATEGORIES_HINT() { return "Food | Groceries | Transport | Shopping | Bills | Entertainment | Health | Education | Software | Cash | Income | Other"; }

  const pad = n => String(n).padStart(2, "0");
  const ymd = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  /* No UPI IDs, phone, account or reference numbers leave the phone. */
  const clean = s => String(s || "").replace(/\S+@\S+/g, "#").replace(/\d{5,}/g, "#").slice(0, 40);

  function db(tx, budget, catBudget, manual, stated) {
    const locked = stated === false;
    return {
      transactions: tx.map((t, i) => {
        const d = new Date(t.time);
        return { id: "t" + i, date: ymd(t.time), time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, month: ymd(t.time).slice(0, 7), weekday: DAY[d.getDay()], amount: t.amt,
          type: t.own ? "transfer" : t.out ? "expense" : "income", payee: t.own ? "own account" : clean(t.who), category: t.cat, bank: bankOf(t.bank).name, to_bank: t.toBank ? bankOf(t.toBank).name : "", note: clean(t.note) };
      }),
      accounts: byBank(tx, locked ? [] : stated).map(a => ({ bank: a.name, money_in: a.in, money_out: a.out, balance: locked ? "hidden until unlocked with the eye button in Activity" : a.balance, balance_date: !locked && a.at ? ymd(a.at) : null })),
      subscriptions: subscriptions(tx, manual, Date.now()).map(r => ({ payee: clean(r.who), amount: r.amt, next_expected: ymd(r.next) })),
      budgets: (budget ? [{ category: "ALL", monthly_limit: budget }] : []).concat(Object.entries(catBudget || {}).map(([category, monthly_limit]) => ({ category, monthly_limit }))),
    };
  }

  const low = v => typeof v === "string" ? v.toLowerCase() : v;
  const OPS = {
    "=": (a, b) => low(a) === low(b), "!=": (a, b) => low(a) !== low(b),
    ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, "<=": (a, b) => a <= b,
    contains: (a, b) => String(low(a)).includes(String(low(b))),
    in: (a, b) => Array.isArray(b) && b.some(x => low(x) === low(a)),
    between: (a, b) => Array.isArray(b) && a >= b[0] && a <= b[1],
  };
  const round = n => Math.round(n * 100) / 100;
  const AGG = { sum: v => round(v.reduce((s, x) => s + x, 0)), avg: v => v.length ? round(v.reduce((s, x) => s + x, 0) / v.length) : null, min: v => v.reduce((s, x) => s === null || x < s ? x : s, null), max: v => v.reduce((s, x) => s === null || x > s ? x : s, null), count: v => v.length };

  /* One query to { rows, matched } or { error }. Plain data in and out: nothing is evaluated. */
  function query(data, q) {
    try {
      const table = q && Object.hasOwn(SCHEMA, q.table) && q.table;
      if (!table) throw new Error("Unknown table. Tables: " + Object.keys(SCHEMA).join(", "));
      const fields = Object.keys(SCHEMA[table].fields);
      const field = f => { if (!fields.includes(f)) throw new Error(`Unknown field ${f} in ${table}. Fields: ${fields.join(", ")}`); return f; };
      let rows = data[table];
      for (const [f, op, value] of q.where || []) {
        field(f);
        if (!Object.hasOwn(OPS, op)) throw new Error("Unknown operator " + op);
        rows = rows.filter(r => OPS[op](r[f], value));
      }
      const matched = rows.length, group = (q.group_by || []).map(field), aggs = q.aggregate || [];
      if (group.length || aggs.length) {
        const groups = new Map();
        for (const r of rows) {
          const key = JSON.stringify(group.map(f => r[f]));
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(r);
        }
        if (!group.length && !groups.size) groups.set("[]", []);
        rows = [...groups.values()].map(list => {
          const out = Object.fromEntries(group.map(f => [f, list[0][f]]));
          for (const [fn, f, as] of aggs) {
            if (!Object.hasOwn(AGG, fn)) throw new Error("Unknown aggregate " + fn);
            out[as || (fn === "count" ? "count" : `${fn}_${f}`)] = fn === "count" ? list.length : AGG[fn](list.map(r => r[field(f)]).filter(v => v !== null));
          }
          return out;
        });
      }
      const order = q.order_by || [];
      for (const [f] of order) if (rows.length && !Object.hasOwn(rows[0], f)) throw new Error("Cannot order by " + f);
      if (order.length) rows = [...rows].sort((a, b) => {
        for (const [f, dir] of order) if (a[f] !== b[f]) return (a[f] > b[f] ? 1 : -1) * (dir === "desc" ? -1 : 1);
        return 0;
      });
      if (q.select?.length && !group.length && !aggs.length) rows = rows.map(r => Object.fromEntries(q.select.map(f => [field(f), r[f]])));
      let kept = rows.slice(0, Math.min(Math.max(1, q.limit || 20), 50));
      while (kept.length > 1 && JSON.stringify(kept).length > 4000) kept = kept.slice(0, Math.floor(kept.length * 0.8));
      return { matched, rows: kept, ...(kept.length < rows.length ? { cut: `showing ${kept.length} of ${rows.length} rows` } : {}) };
    } catch (e) { return { error: e.message }; }
  }

  const banks = [...new Set(Object.values(BANKS).map(n => n[0]))].sort((a, b) => a.localeCompare(b));
  root.Logic = { banks, otherSide, placeholder, unnamed, needsDetail, reply, bankOf, SCHEMA, db, query, NAMES, categoryOf, merge, monthKey, month, trend, recurring, due, subscriptions, balances, byBank, accounts, csv };
})(typeof window !== "undefined" ? window : globalThis);
