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
      return { ...t, own: f.own ?? !!t.own, cat: f.cat || rules[t.who.toLowerCase()] || t.cat || (t.out ? categoryOf(t.who) : "Income"), note: f.note || t.note || "" };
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

  /* What an AI question sends: totals and recent entries, with no account or reference numbers. */
  function digest(tx, now, budget) {
    const k = monthKey(now), clean = s => String(s).replace(/\S+@\S+/g, "#").replace(/\d{5,}/g, "#").slice(0, 40);
    return {
      today: new Date(now).toDateString(), monthlyBudget: budget || null,
      months: trend(tx, k, 6, now).map(m => ({ month: new Date(Math.floor(m.key / 12), m.key % 12, 15).toISOString().slice(0, 7), spent: Math.round(m.spent), income: Math.round(m.income), byCategory: Object.fromEntries(month(tx, m.key, now).cats.map(([c, v]) => [c, Math.round(v)])) })),
      recent: tx.slice(0, 80).map(t => [new Date(t.time).toDateString().slice(4), t.own ? "own transfer" : t.out ? "spent" : "received", t.amt, t.own ? "" : clean(t.who), t.cat]),
    };
  }

  root.Logic = { bankOf, digest, NAMES, categoryOf, merge, monthKey, month, trend, recurring, accounts, csv };
})(typeof window !== "undefined" ? window : globalThis);
