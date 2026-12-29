"use strict";
const L = window.Logic, N = window.Native;
const $ = id => document.getElementById(id);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");
const money = (n, sign = "") => `<span class="money">${sign}${inr(Math.abs(n))}</span>`;
const short = n => (n >= 1e5 ? (n / 1e5).toFixed(1) + "L" : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + "k" : String(Math.round(n)));
const label = k => new Date(Math.floor(k / 12), k % 12, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
const date = ms => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const state = Object.assign({ fix: {}, rules: {}, manual: [], budget: 0, catBudget: {}, goals: [], recurring: [], chats: [], answered: [], owner: "", profile: {}, light: false, hide: false, lock: false }, JSON.parse(N.load() || "{}"));
const ai = { busy: false, log: [] };
let range = null, onlyBanks = [];
let bank = [], tx = [], tab = "home", at = L.monthKey(Date.now()), filter = "All", query = "";

const save = () => N.save(JSON.stringify(state));
function refresh() {
  bank = JSON.parse(N.transactions(state.owner));
  takeReplies();
  tx = L.merge(bank, state);
}
/* Answers typed into notifications are saved like any other correction. */
function takeReplies() {
  const replies = N.takeReplies ? JSON.parse(N.takeReplies()) : [];
  for (const r of replies) {
    const list = L.merge(bank, state), t = list.find(x => x.key === r.key);
    if (!t) continue;
    const change = L.reply(r.text, t);
    const pairOf = change.own && L.otherSide(list, t);
    if (pairOf) state.fix[pairOf.key] = { ...state.fix[pairOf.key], own: true };
    state.fix[r.key] = { ...state.fix[r.key], ...change };
    if (change.cat) for (const who of [t.who, change.who]) if (who && !L.placeholder(who)) state.rules[who.toLowerCase()] = change.cat;
    state.answered = [{ key: r.key, text: r.text, at: r.at }, ...(state.answered || [])].slice(0, 30);
  }
  if (replies.length) save();
}
function toast(s) {
  $("toast").textContent = s;
  $("toast").classList.add("on");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $("toast").classList.remove("on"), 2200);
}

/* ---------- charts ---------- */
let charts = {}, picked = {}, slice = null;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const paid = list => list.filter(t => t.out && !t.own);

/* A bar chart that answers to a tap or a sideways slide. c: values, names, axis, hi, h, more, open */
function bars(id, c) {
  const { values, axis, hi, h = 110 } = c, max = Math.max(...values, 1), n = values.length, w = 320 / n;
  charts[id] = c;
  const on = picked[id] ?? hi;
  return `<div class="readout" id="read-${id}">${readout(id)}</div><svg viewBox="0 0 320 ${h + 16}" data-chart="${id}">` + values.map((v, i) => {
    const bh = v ? Math.max(3, v / max * h) : 2;
    return `<rect class="bar ${on === -1 || i === on ? "" : "dim"}" style="animation-delay:${i * (0.4 / n)}s" x="${i * w + w * 0.18}" y="${h - bh}" width="${w * 0.64}" height="${bh}" rx="${Math.min(4, w * 0.3)}"/>` +
      (axis[i] ? `<text x="${i * w + w / 2}" y="${h + 13}" text-anchor="middle">${axis[i]}</text>` : "");
  }).join("") + "</svg>";
}
function readout(id) {
  const c = charts[id], i = picked[id];
  if (i === undefined) return '<span class="soft">Tap or slide across the bars</span>';
  return `<div><b>${money(c.values[i])}</b><span class="soft">${esc(c.names[i])}</span></div>${c.values[i] ? `<button class="chip" data-act="chartOpen" data-id="${id}">${c.more}</button>` : ""}`;
}
function scrub(svg, x) {
  const id = svg.dataset.chart, box = svg.getBoundingClientRect(), n = charts[id].values.length;
  const i = Math.max(0, Math.min(n - 1, Math.floor((x - box.left) / box.width * n)));
  if (picked[id] === i) return;
  picked[id] = i;
  svg.querySelectorAll(".bar").forEach((r, k) => r.classList.toggle("dim", k !== i));
  $("read-" + id).innerHTML = readout(id);
}

/* The donut: the five largest categories and one arc for the rest. */
function ring(cats, total) {
  const R = 58, C = 2 * Math.PI * R;
  const parts = cats.slice(0, 5).map(c => c[1]), rest = total - parts.reduce((s, v) => s + v, 0);
  if (rest > 0.5) parts.push(rest);
  const chosen = cats.findIndex(c => c[0] === slice), arc = chosen < 0 ? -1 : Math.min(chosen, 5);
  let off = 0;
  const arcs = parts.map((v, i) => {
    const len = total ? v / total * C : 0, gap = parts.length > 1 ? 2.5 : 0;
    const s = `<circle class="arc ${arc < 0 ? "" : i === arc ? "sel" : "faded"}" data-act="slice" data-i="${i}" r="${R}" cx="75" cy="75" opacity="${Math.max(0.18, 1 - i * 0.17)}" stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 75 75)"/>`;
    off += len;
    return s;
  }).join("");
  const [name, value] = chosen < 0 ? ["spent", total] : cats[chosen];
  return `<svg viewBox="0 0 150 150" style="max-width:210px;margin:auto"><circle r="${R}" cx="75" cy="75" fill="none" stroke="var(--fill)" stroke-width="14"/>${arcs}
    <text x="75" y="74" text-anchor="middle" style="fill:var(--ink);font-size:19px;font-weight:700" class="money">₹${short(value)}</text>
    <text x="75" y="91" text-anchor="middle">${esc(name)}${chosen < 0 ? "" : " · " + Math.round(value / total * 100) + "%"}</text></svg>`;
}
const track = f => `<div class="track"><i style="width:${Math.min(100, f * 100)}%"></i></div>`;

/* ---------- rows ---------- */
const bankName = raw => L.bankOf(raw).name;
const logo = (raw, size = "") => { const { slug } = L.bankOf(raw); return slug ? `<i class="logo b-${slug} ${size}"></i>` : ""; };
function row(t) {
  const name = t.toBank ? `${bankName(t.bank)} → ${bankName(t.toBank)}` : t.own ? (t.out ? "To own account" : "From own account") : t.who;
  return `<div class="item tap" data-act="open" data-key="${esc(t.key)}">
    <span class="dot ${!t.out && !t.own ? "in" : ""}">${t.own ? "⇄" : esc((t.cat || "?")[0])}</span>
    <div><b>${esc(name)}</b><span class="soft meta">${date(t.time)} · ${t.own ? "Transfer" : esc(t.cat)} · ${logo(t.bank, "tiny")}${esc(bankName(t.bank))}</span></div>
    <em class="${t.own ? "own" : ""}">${money(t.amt, t.own ? "" : t.out ? "−" : "+")}</em></div>`;
}
const empty = () => `<div class="card empty"><h2>No transactions yet</h2>
  ${N.canReadSms() && !N.hasSms() ? '<button class="btn" data-act="allow">Allow bank SMS</button>' : ""}
  <button class="btn ghost" data-act="paste">Paste a bank alert</button><button class="btn ghost" data-act="add">Add by hand</button></div>`;

/* ---------- calendar ---------- */
/* The app's own date chooser: one day, or a range by tapping its two ends. */
let cal = null;
const dayStart = ms => new Date(ms).setHours(0, 0, 0, 0);
const openCal = (from, to, isRange) => { const d = new Date(from ?? Date.now()); cal = { from, to, isRange, y: d.getFullYear(), m: d.getMonth() }; };
const fullDate = ms => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const rangeText = (from, to) => from === to ? fullDate(from) : `${fullDate(from)} – ${fullDate(to)}`;
function calendar() {
  const first = new Date(cal.y, cal.m, 1), days = new Date(cal.y, cal.m + 1, 0).getDate(), today = dayStart(Date.now());
  const cells = Array.from({ length: first.getDay() }, () => "<span></span>");
  for (let d = 1; d <= days; d++) {
    const t = new Date(cal.y, cal.m, d).getTime(), end = t === cal.from || t === cal.to;
    // looking back at payments stops at today; a coming payment may be any day
    cells.push(`<button class="${end ? "on" : cal.to && t > cal.from && t < cal.to ? "mid" : ""} ${t === today ? "today" : ""}" data-act="calDay" data-t="${t}" ${cal.isRange && t > today ? "disabled" : ""}>${d}</button>`);
  }
  const hint = cal.from == null ? "Tap a day" : !cal.isRange ? fullDate(cal.from) : cal.to == null ? `${fullDate(cal.from)} · tap another day for a range` : rangeText(cal.from, cal.to);
  return `<div id="cal"><div class="years"><button class="round" data-act="calMove" data-d="-1" aria-label="Previous month">‹</button><b>${first.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</b><button class="round" data-act="calMove" data-d="1" aria-label="Next month">›</button></div>
    <div class="week">${["S", "M", "T", "W", "T", "F", "S"].map(d => `<i>${d}</i>`).join("")}${cells.join("")}</div><p class="soft" id="calHint">${hint}</p></div>`;
}
function dateSheet() {
  openCal(range?.from, range?.to, true);
  sheet("Filter by date", `${calendar()}<button class="btn" data-act="applyDates">Show transactions</button>`, null, range ? '<button class="btn ghost" data-act="clearDates">Clear dates</button>' : "");
}

/* ---------- recurring payments ---------- */
function recurringSheet(id) {
  const item = state.recurring.find(r => r.id === id);
  openCal(item ? L.due(item, Date.now()) : dayStart(Date.now()), null, false);
  sheet(item ? "Edit recurring payment" : "Add recurring payment", `<input id="rname" placeholder="What is it? Rent, gym, Netflix" maxlength="60" value="${esc(item?.who ?? "")}">
    <input id="ramt" inputmode="decimal" placeholder="Amount in ₹" value="${item?.amt ?? ""}">
    ${picker("revery", "How often", ["Monthly", "Weekly", "Yearly"], item?.every ?? "Monthly")}<div class="label">Next payment on</div>${calendar()}`,
    () => {
      if (!val("rname")) return toast("Give it a name");
      if (!amount("ramt")) return toast("Enter an amount");
      // an unchanged date keeps the original one, so the 31st does not slide to the 30th
      const first = item && cal.from === L.due(item, Date.now()) && val("revery") === item.every ? item.first : cal.from;
      const made = { id: item?.id ?? "r" + Date.now(), who: val("rname"), amt: amount("ramt"), every: val("revery"), first };
      state.recurring = [...state.recurring.filter(r => r.id !== made.id), made];
      done();
    }, item ? `<button class="btn ghost" data-act="dropRecurring" data-id="${esc(item.id)}">Delete</button>` : "");
}

/* ---------- bank filter ---------- */
/* Pills under the search box. Any number can be on; none on means every bank. */
function bankPills() {
  const list = L.byBank(tx, state.profile.banks);
  onlyBanks = onlyBanks.filter(n => list.some(a => a.name === n));
  return list.length ? `<div class="chips pills">${list.map(a => `<button class="chip ${onlyBanks.includes(a.name) ? "on" : ""}" data-act="bankFilter" data-b="${esc(a.name)}" aria-pressed="${onlyBanks.includes(a.name)}">${logo(a.name)}${esc(a.name)}</button>`).join("")}</div>` : "";
}

const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.2V21h3.8L17.9 9.9l-3.8-3.8zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7z"/></svg>';
const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"/></svg>';

/* ---------- screens ---------- */
/* The profile is kept with everything else on this phone and is never part of what Finny can query. */
const AVATARS = ["🙂", "😎", "🤓", "🧑‍💻", "👩‍💼", "👨‍🎓", "🦊", "🐼", "🐯", "🦉", "🚀", "⚡"];
const CALENDAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2zM5 10v9h14v-9zm2 2h4v4H7z"/></svg>';
const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.4-8 5.3V21h16v-1.7c0-2.9-3.6-5.3-8-5.3z"/></svg>';
const face = (p = state.profile) => AVATARS.includes(p.avatar) ? `<span class="emoji">${p.avatar}</span>` : PERSON;
/* What is being edited. It becomes the profile only on Save. */
let draft = null;
const filled = p => JSON.stringify(Object.keys(p).sort().filter(k => String(p[k]).length).map(k => [k, p[k]]));
const unsaved = () => Boolean(draft) && filled(draft) !== filled(state.profile);
const markSave = () => { const b = $("saveProfile"); if (b) { b.disabled = !unsaved(); b.textContent = unsaved() ? "Save changes" : "Saved"; } };
const myBanks = () => (draft.banks || []).map(n => `<div class="item">${logo(n) || `<span class="dot">${esc(n[0])}</span>`}<div><b>${esc(n)}</b></div><button class="drop-x" data-act="bank" data-b="${esc(n)}" aria-label="Remove ${esc(n)}">×</button></div>`).join("")
  || '<p class="soft">No bank added yet.</p>';
function bankOptions(q) {
  const wanted = q.trim().toLowerCase(), mine = draft.banks || [];
  return L.banks.filter(n => { const { slug } = L.bankOf(n); return !wanted || n.toLowerCase().includes(wanted) || slug.startsWith(wanted) || n.split(" ").map(w => w[0]).join("").toLowerCase().startsWith(wanted); })
    .map(n => `<button class="item ${mine.includes(n) ? "on" : ""}" data-act="bank" data-b="${esc(n)}">${logo(n) || `<span class="dot">${esc(n[0])}</span>`}<div><b>${esc(n)}</b></div><em>${mine.includes(n) ? "✓" : ""}</em></button>`).join("")
    || '<p class="soft">No bank by that name.</p>';
}
const bankDrop = open => { $("banklist").hidden = !open; if (open) $("banklist").innerHTML = bankOptions($("bankq").value); };
function field([key, text, type = "text"]) {
  const value = draft[key] ?? (key === "email" && N.account ? N.account() : "");
  const num = type === "money" || type === "number";
  return `<label class="field"><span>${text}${type === "money" ? " (₹)" : ""}</span><input data-p="${key}" ${type === "money" ? 'class="money"' : ""} type="${type === "date" || type === "email" || type === "tel" ? type : "text"}" ${num ? 'inputmode="numeric"' : ""} maxlength="80" autocomplete="off" value="${esc(value)}"></label>`;
}
const FIELDS = {
  "About you": [["name", "Full name"], ["email", "Email", "email"], ["phone", "Phone", "tel"], ["born", "Date of birth", "date"], ["city", "City"], ["work", "Occupation"], ["org", "Company or college"], ["dependents", "People who depend on you", "number"]],
  "Income": [["salary", "Monthly income", "money"], ["payday", "Day of the month it arrives", "number"], ["otherIncome", "Other monthly income", "money"]],
  "Commitments": [["rent", "Rent", "money"], ["emi", "Loan EMIs", "money"], ["insurance", "Insurance premiums a month", "money"], ["fixed", "Other fixed bills a month", "money"]],
  "Savings and loans": [["savings", "Savings today", "money"], ["invested", "Investments today", "money"], ["loans", "Loans still to repay", "money"], ["target", "Want to save each month", "money"], ["aim", "What you are saving for"]],
};
const screens = {
  profile() {
    draft ||= { ...state.profile, banks: [...(state.profile.banks || [])] };
    return `<div class="note"><b>All your data is stored on this phone only.</b><span>Your profile is not sent to any server or to Finny. Asking Finny does send the transaction records it needs to answer, and sign-in uses your email.</span></div>
      <div class="card"><div class="portrait">${face(draft)}</div><h2>Choose an avatar</h2><div class="avatars">${AVATARS.map(a => `<button class="${a === draft.avatar ? "on" : ""}" data-act="avatar" data-a="${a}" aria-label="Avatar ${a}">${a}</button>`).join("")}</div></div>
      <div class="card"><h2>Your bank accounts</h2><div id="mybanks">${myBanks()}</div>
        <input id="bankq" placeholder="Search banks to add ▾" autocomplete="off" aria-label="Search banks"><div id="banklist" class="drop" hidden></div></div>
      ${Object.entries(FIELDS).map(([title, fields]) => `<div class="card"><h2>${title}</h2>${fields.map(field).join("")}</div>`).join("")}
      <p class="soft foot">Bank account, card, PAN and Aadhaar numbers are not needed, so leave them out.</p>
      <button class="btn savebar" id="saveProfile" data-act="saveProfile" ${unsaved() ? "" : "disabled"}>${unsaved() ? "Save changes" : "Saved"}</button>`;
  },
  home() {
    const m = L.month(tx, at, Date.now()), prev = L.month(tx, at - 1, Date.now());
    const change = prev.spent ? Math.round((m.spent - prev.spent) / prev.spent * 100) : null;
    const left = state.budget - m.spent, daysLeft = m.days - m.gone + 1;
    return `<div class="card hero"><div class="label">Spent this month</div><div class="big money" data-count="${m.spent}">${inr(m.spent)}</div>
      <div class="soft">${change === null ? "No earlier month to compare" : `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}% against all of last month`}</div></div>
    <div class="pair"><div class="card"><div class="label">Income</div><div class="mid">${money(m.income)}</div></div>
      <div class="card"><div class="label">Net saved</div><div class="mid">${money(m.saved, m.saved < 0 ? "−" : "")}</div><div class="soft">${m.rate === null ? "" : m.rate + "% of income"}</div></div></div>
    ${state.budget ? `<div class="card tap" data-act="budget"><div class="split"><h2>Budget</h2><span class="soft">${money(m.spent)} of ${money(state.budget)}</span></div>${track(m.spent / state.budget)}
      <div class="soft" style="margin-top:10px">${left < 0 ? `Over by ${money(left)}` : m.current ? `Safe to spend ${money(left / daysLeft)} a day` : `${money(left)} unused`}</div></div>`
      : `<button class="btn ghost" style="margin:0 0 12px" data-act="budget">Set a monthly budget</button>`}
    <div class="card"><div class="split"><h2>Daily spend</h2><span class="soft">avg ${money(m.perDay)}</span></div>
      ${bars("daily", { values: m.daily, axis: m.daily.map((_, i) => (i % 5 === 0 ? i + 1 : "")), hi: m.current ? m.gone - 1 : -1, more: "See payments",
        names: m.daily.map((_, i) => `${i + 1} ${label(at)}`),
        open: i => listSheet(`${i + 1} ${label(at)}`, paid(m.list).filter(t => new Date(t.time).getDate() === i + 1)) })}</div>
    ${m.list.length ? `<div class="card"><div class="split"><h2>Recent</h2><span class="soft tap" data-act="tab" data-tab="activity">See all</span></div>${m.list.slice(0, 5).map(row).join("")}</div>` : empty()}`;
  },
  activity() {
    return `<div class="search"><input id="q" placeholder="Search payee, category, amount or note" value="${esc(query)}"><button data-act="dates" class="${range ? "on" : ""}" aria-label="Filter by date">${CALENDAR}</button></div>
      ${bankPills()}
      ${range ? `<div class="chips"><button class="chip on" data-act="clearDates" aria-label="Clear dates">${rangeText(range.from, range.to)} ×</button></div>` : ""}
      <div class="chips">${["All", "Expense", "Income", "Transfer"].map(f => `<button class="chip ${f === filter ? "on" : ""}" data-act="filter" data-f="${f}">${f}</button>`).join("")}</div>
      <div id="list">${history()}</div>`;
  },
  insights() {
    const m = L.month(tx, at, Date.now()), six = L.trend(tx, at, 6, Date.now());
    return `<div class="card"><h2>Where it went</h2>${ring(m.cats, m.spent)}${m.cats.some(c => c[0] === slice) ? `<button class="btn" data-act="seeCat">See ${esc(slice)} payments</button>` : ""}
        ${m.cats.map(([c, v]) => `<div class="item tap ${slice === c ? "picked" : ""}" data-act="cat" data-c="${esc(c)}"><div><div class="split"><b>${esc(c)}</b><span>${money(v)} · ${Math.round(v / m.spent * 100)}%</span></div>${track(v / m.cats[0][1])}</div></div>`).join("") || '<p class="soft">Nothing spent this month.</p>'}</div>
      <div class="card"><h2>Six months of spending</h2>${bars("six", { values: six.map(x => x.spent), axis: six.map(x => label(x.key).split(" ")[0]), names: six.map(x => label(x.key)), hi: 5, more: "Open month",
        open: i => { at = six[i].key; picked = {}; slice = null; scrollTo(0, 0); render(true); } })}</div>
      <div class="pair"><div class="card"><div class="label">${m.current ? "Month-end forecast" : "Month total"}</div><div class="mid">${money(m.forecast)}</div></div>
        <div class="card"><div class="label">Biggest spend</div><div class="mid">${m.biggest ? money(m.biggest.amt) : "–"}</div><div class="soft">${esc(m.biggest?.who.slice(0, 22) || "")}</div></div></div>
      <div class="card"><h2>By weekday</h2>${bars("week", { values: m.weekday, axis: DAYS.map(d => d.slice(0, 3)), names: DAYS.map(d => `${d}s in ${label(at)}`), hi: m.weekday.indexOf(Math.max(...m.weekday)), h: 80, more: "See payments",
        open: i => listSheet(`${DAYS[i]}s`, paid(m.list).filter(t => new Date(t.time).getDay() === i)) })}</div>
      <div class="card"><h2>Top payees</h2>${m.merchants.slice(0, 5).map(x => `<div class="item tap" data-act="payee" data-name="${esc(x.name)}"><div><b>${esc(x.name)}</b><span class="soft">${x.n} payment${x.n > 1 ? "s" : ""}</span></div><em>${money(x.total)}</em></div>`).join("") || '<p class="soft">None yet.</p>'}</div>`;
  },
  plan() {
    const m = L.month(tx, at, Date.now()), spent = Object.fromEntries(m.cats), rec = L.subscriptions(tx, state.recurring, Date.now());
    const budgets = Object.entries(state.catBudget);
    return `<div class="card"><div class="split"><h2>Category budgets</h2><button class="chip" data-act="catBudget">Add</button></div>
        ${budgets.map(([c, b]) => `<div class="item tap" data-act="catBudget" data-cat="${esc(c)}"><div><div class="split"><b>${esc(c)}</b><span class="soft">${money(spent[c] || 0)} / ${money(b)}</span></div>${track((spent[c] || 0) / b)}${(spent[c] || 0) > b ? '<span class="soft">Over budget</span>' : ""}</div></div>`).join("") || '<p class="soft">Cap what you spend on food, shopping and so on.</p>'}</div>
      <div class="card"><div class="split"><h2>Savings goals</h2><button class="chip" data-act="goal">Add</button></div>
        ${state.goals.map((g, i) => `<div class="item tap" data-act="goal" data-i="${i}"><div><div class="split"><b>${esc(g.name)}</b><span class="soft">${money(g.saved)} / ${money(g.target)}</span></div>${track(g.saved / g.target)}</div></div>`).join("") || '<p class="soft">Name a goal and track what you put aside.</p>'}</div>
      <div class="card"><div class="split"><h2>Recurring payments</h2><button class="chip" data-act="recurring">Add</button></div>${rec.map(r => `<div class="item ${r.id ? `tap" data-act="recurring" data-id="${esc(r.id)}` : ""}"><div><b>${esc(r.who)}</b><span class="soft">${r.id ? r.every + " · next " : "Expected about "}${date(r.next)}</span></div><em>${money(r.amt)}</em></div>`).join("") || '<p class="soft">Add rent, a subscription or an EMI. Payments that repeat a month apart also show up here.</p>'}</div>`;
  },
  settings() {
    const acc = L.byBank(tx, state.profile.banks);
    const sw = (k, text) => `<div class="item tap" data-act="toggle" data-k="${k}"><div><b>${text}</b></div><em>${state[k] ? "On" : "Off"}</em></div>`;
    return `<div class="card"><h2>Accounts</h2>${acc.map(a => `<div class="item">${logo(a.name) || `<span class="dot">${esc(a.name[0])}</span>`}<div><b>${esc(a.name)}</b><span class="soft">In ${money(a.in)} · Out ${money(a.out)}</span></div></div>`).join("") || '<p class="soft">Accounts appear with your first alert.</p>'}</div>
      <div class="card"><h2>Preferences</h2>${sw("light", "Light theme")}${sw("hide", "Hide amounts")}${sw("lock", "Lock with phone PIN or fingerprint")}
        <div class="item tap" data-act="owner"><div><b>My name on bank alerts</b><span class="soft">${esc(state.owner) || "Not set: used to spot own transfers"}</span></div></div></div>
      ${N.account && N.account() ? `<div class="card"><h2>Account</h2><p class="soft">${esc(N.account())}</p><button class="btn ghost" data-act="signOut">Sign out</button></div>` : ""}
      <div class="card"><h2>Data</h2><button class="btn ghost" data-act="paste">Paste a bank alert</button><button class="btn ghost" data-act="csv">Export to spreadsheet (CSV)</button>
        <button class="btn ghost" data-act="backup">Share a backup</button><button class="btn ghost" data-act="restore">Restore a backup</button></div>
      <div class="card"><h2>Updates</h2><p class="soft">Version ${esc(N.version())}</p><button class="btn" data-act="update">Check for updates</button></div>`;
  },
};

function history() {
  const q = query.trim().toLowerCase();
  const list = tx.filter(t => (range ? t.time >= range.from && t.time < new Date(range.to).setHours(24) : q ? true : L.monthKey(t.time) === at) &&
    (filter === "All" || filter === (t.own ? "Transfer" : t.out ? "Expense" : "Income")) &&
    (!onlyBanks.length || [t.bank, t.toBank].some(b => b && onlyBanks.includes(L.bankOf(b).name))) &&
    (!q || `${t.who} ${t.cat} ${t.amt} ${t.note} ${t.bank} ${bankName(t.bank)}`.toLowerCase().includes(q)));
  const sum = out => money(list.filter(t => t.out === out && !t.own).reduce((s, t) => s + t.amt, 0));
  const total = (range || onlyBanks.length) && list.length ? `<p class="soft total">${list.length} transaction${list.length === 1 ? "" : "s"} · ${sum(true)} spent · ${sum(false)} received</p>` : "";
  if (!list.length) return q || range || onlyBanks.length || filter !== "All" ? '<div class="empty">Nothing matches</div>' : empty();
  const days = new Map();
  for (const t of list.slice(0, 200)) { const d = new Date(t.time).toDateString(); (days.get(d) || days.set(d, []).get(d)).push(t); }
  return total + [...days].map(([d, l]) => `<div class="day soft"><span>${esc(d.slice(0, 10))}</span><span>${money(l.filter(t => t.out && !t.own).reduce((s, t) => s + t.amt, 0))} spent</span></div><div class="card">${l.map(row).join("")}</div>`).join("");
}

const TABS = [["home", "Home"], ["activity", "Activity"], ["insights", "Insights"], ["plan", "Plan"], ["settings", "Settings"]];
function render(animate) {
  document.documentElement.className = (state.light ? "light " : "") + (state.hide ? "hide" : "");
  N.theme(state.light);
  const title = tab === "profile" ? "Profile" : TABS.find(t => t[0] === tab)[1];
  const open = tab === "home" ? waiting().length : 0;
  const months = `<div class="months"><button data-act="month" data-d="-1">‹</button><button class="when" data-act="pickMonth" aria-label="Choose month and year">${label(at)}</button><button data-act="month" data-d="1">›</button></div>`;
  $("top").innerHTML = `${tab === "profile" ? '<button class="round" data-act="tab" data-tab="home" aria-label="Back">‹</button>' : ""}<div class="grow"><small>Spend Tracker</small><h1>${tab === "home" ? "Overview" : title}</h1></div>
    <div class="tools">${tab === "home" ? `<button class="bell" data-act="notices" aria-label="Notifications">${BELL}${open ? `<i>${open > 9 ? "9+" : open}</i>` : ""}</button><button class="bell" data-act="profile" aria-label="Profile">${face()}</button>` : tab === "settings" || tab === "profile" ? "" : months}</div>${tab === "home" ? months : ""}`;
  $("view").className = "";
  $("fab").hidden = tab === "insights" || tab === "settings" || tab === "profile";
  $("finny").hidden = tab === "profile";
  charts = {};
  $("view").innerHTML = screens[tab]();
  if (animate) { void $("view").offsetWidth; $("view").className = "in"; countUp(); }
  $("nav").innerHTML = TABS.map(([k, n]) => `<button class="${k === tab ? "on" : ""}" data-act="tab" data-tab="${k}">${n}</button>`).join("");
}
function countUp() {
  for (const el of document.querySelectorAll("[data-count]")) {
    const to = +el.dataset.count, from = performance.now();
    const step = now => {
      const p = Math.max(0, Math.min(1, (now - from) / 800));
      el.textContent = inr(to * (1 - (1 - p) ** 3));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

/* ---------- Finny ---------- */
/* What Finny is doing right now, shown while it works. The steps follow the real stage of the request. */
const TABLE_STEP = { transactions: "Fetching your transactions", accounts: "Checking your accounts", subscriptions: "Tracking your subscriptions", budgets: "Looking at your budgets" };
function stage(...steps) {
  ai.steps = steps;
  ai.since = Date.now();
  clearInterval(stage.timer);
  stage.timer = setInterval(() => {
    if (!ai.busy) return clearInterval(stage.timer);
    const el = $("status"), text = step();
    if (el && el.textContent !== text) el.outerHTML = status(text);
  }, 300);
}
const step = () => ai.steps?.[Math.min(ai.steps.length - 1, Math.floor((Date.now() - ai.since) / 1600))] || "Thinking";
const status = text => `<span id="status">${text}</span>`;

/* The model asks for data with queries; they run here and only their results are sent back. */
function sendJob() {
  const { question, earlier, rounds } = ai.job;
  const today = new Date();
  N.ai("/ask", JSON.stringify({ question, rounds, final: rounds.length >= 4,
    db: { today: today.toDateString(), thisMonth: L.db([{ time: +today, amt: 0, who: "", bank: "Cash" }]).transactions[0].month, earlierChat: earlier, tables: L.SCHEMA } }));
}
const SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3l1.9 5.1L17 10l-5.1 1.9L10 17l-1.9-5.1L3 10l5.1-1.9zM18 14l.9 2.6 2.6.9-2.6.9L18 21l-.9-2.6-2.6-.9 2.6-.9z"/></svg>';
const STARTERS = [["Review this month", "Totals and where it went"], ["What was my biggest expense?", "The largest single payment"], ["Where can I save?", "Spot spending to trim"], ["What changed from last month?", "Compare the two months"]];
const CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v5.3l3.5 2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
let shown = 0; // messages already on screen, so only new ones animate

const rich = text => esc(text).replace(/₹\s?\d[\d,]*(\.\d+)?/g, "<b>$&</b>");
/* The payments an answer is about, as the same rows the rest of the app uses. */
function payments(keys, fresh) {
  const list = (keys || []).map(k => tx.find(t => t.key === k)).filter(Boolean);
  return list.length ? `<div class="card cards ${fresh ? "fresh" : ""}">${list.map(row).join("")}</div>` : "";
}
function bars_(chart, fresh) {
  if (!chart) return "";
  const top = Math.max(...chart.map(r => r.value), 1);
  return `<div class="card breakdown ${fresh ? "fresh" : ""}">${chart.map(r => `<div><div class="split"><span>${esc(r.label)}</span><b>${r.count ? Math.round(r.value) : money(r.value)}</b></div>${track(r.value / top)}</div>`).join("")}</div>`;
}
/* The model names a grouped query; the figures drawn come from the phone, not from the model. */
function chartOf(data, q) {
  const group = q?.group_by?.[0], agg = q?.aggregate?.[0];
  if (!group || !agg) return null;
  const name = agg[2] || (agg[0] === "count" ? "count" : `${agg[0]}_${agg[1]}`);
  const rows = (L.query(data, { ...q, group_by: [group], limit: 8 }).rows || []).filter(r => typeof r[name] === "number" && r[name] > 0);
  return rows.length > 1 ? rows.map(r => ({ label: String(r[group]), value: r[name], count: agg[0] === "count" })) : null;
}
/* Replies appear one character at a time, a long one no slower than 2.5 seconds. */
function type() {
  if (type.on) return;
  let last = performance.now();
  const step = now => {
    const i = ai.log.findIndex(m => !m.me && m.pos < Array.from(m.text).length);
    if (i < 0) { type.on = false; return; }
    const m = ai.log[i], chars = Array.from(m.text), log = $("log");
    const near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    m.pos = Math.min(chars.length, m.pos + (now - last) * Math.max(0.06, chars.length / 2500));
    last = now;
    const el = log.querySelector(`.msg[data-i="${i}"]`);
    if (el) el.innerHTML = rich(chars.slice(0, Math.floor(m.pos)).join(""));
    if (m.pos >= chars.length) drawChat();
    if (near) log.scrollTop = log.scrollHeight;
    requestAnimationFrame(step);
  };
  type.on = true;
  requestAnimationFrame(step);
}

/* Chats are saved on the phone with everything else the app stores; the newest 30 are kept. */
function keep() {
  if (!ai.log.length) return;
  const log = ai.log.map(({ me, text, keys, chart, looked }) => ({ me, text, keys, chart, looked }));
  state.chats = [{ id: ai.id, at: Date.now(), log: log.slice(-60) }, ...state.chats.filter(c => c.id !== ai.id)].slice(0, 30);
  save();
}
function load(chat) {
  ai.id = chat?.id || Date.now();
  ai.log = (chat?.log || []).map(m => ({ ...m, pos: Array.from(m.text).length }));
  ai.job = null;
  ai.history = false;
  shown = ai.log.length;
}
const when = t => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
function drawHistory() {
  $("chat").innerHTML = `<header><button class="round" data-act="history" aria-label="Back">‹</button><div class="grow"><div class="titlepill plain"><div><h1>History</h1><small>Saved on this phone</small></div></div></div></header>
    <div id="log">${state.chats.length ? state.chats.map(c => `<div class="card past ${c.id === ai.id ? "on" : ""}"><button class="grow" data-act="openChat" data-id="${c.id}"><b>${esc(c.log[0]?.text || "Chat")}</b><span class="soft">${when(c.at)} · ${c.log.length} message${c.log.length === 1 ? "" : "s"}</span></button><button class="round" data-act="dropChat" data-id="${c.id}" aria-label="Delete chat">×</button></div>`).join("") : '<p class="soft">No chats yet.</p>'}</div>`;
}

function drawChat() {
  if (ai.history) return drawHistory();
  const typed = $("question")?.value || "";
  const message = (m, i) => {
    if (m.me) return `<div class="msg me ${i < shown ? "" : "new"}">${esc(m.text)}</div>`;
    const chars = Array.from(m.text), typing = m.pos < chars.length;
    const extra = typing ? "" : `${bars_(m.chart, m.fresh)}${payments(m.keys, m.fresh)}${m.looked ? `<small class="looked">✓ Checked your records · ${m.looked} ${m.looked === 1 ? "query" : "queries"}</small>` : ""}`;
    if (!typing) m.fresh = false;
    return `<div class="turn ${i < shown ? "" : "new"}"><span class="avatar">${SPARK}</span><div class="grow"><div class="msg" data-i="${i}">${rich(chars.slice(0, m.pos).join(""))}</div>${extra}</div></div>`;
  };
  const welcome = `<div class="welcome"><span class="avatar big-avatar">${SPARK}</span><h2>Ask me about your money</h2>
      <p class="soft">I look up what I need on your phone. Only those results go to the AI model.</p>
      <div class="starters">${STARTERS.map(([q, hint]) => `<button data-act="ask" data-q="${q}"><b>${q}</b><span class="soft">${hint}</span></button>`).join("")}</div>
      <button class="chip" data-act="sortAi">Sort "Other" payees with AI</button></div>`;
  $("chat").innerHTML = `<header><button class="round" data-act="leaveChat" aria-label="Back">‹</button><div class="grow"><h1 class="chat-title">Finny AI</h1></div>
      ${ai.busy ? "" : `${state.chats.length ? `<button class="round" data-act="history" aria-label="Chat history">${CLOCK}</button>` : ""}${ai.log.length ? '<button class="round" data-act="newChat" aria-label="New chat">+</button>' : ""}`}</header>
    <div id="log">${ai.log.length ? ai.log.map(message).join("") : welcome}${ai.busy ? `<div class="turn"><span class="avatar">${SPARK}</span><div class="working" role="status">${status(step())}</div></div>` : ""}</div>
    <div class="composer"><input id="question" placeholder="Ask Finny anything" maxlength="300" value="${esc(typed)}" autocomplete="off"><button class="send" data-act="ask" aria-label="Send" ${ai.busy ? "disabled" : ""}>↑</button></div>`;
  shown = ai.log.length;
  $("log").scrollTop = $("log").scrollHeight;
  type();
}

/* ---------- bottom sheet ---------- */
let onSubmit = null;
const listSheet = (title, list) => sheet(title, `<p class="soft">${list.length} payment${list.length === 1 ? "" : "s"} · ${money(list.reduce((s, t) => s + t.amt, 0))}</p>${list.map(row).join("")}`);
function sheet(title, body, submit, buttons = "") {
  $("sheet").innerHTML = `<h2>${esc(title)}</h2>${body}${submit ? '<button class="btn" data-act="submit">Save</button>' : ""}${buttons}<button class="btn ghost" data-act="close">Close</button>`;
  onSubmit = submit;
  $("sheet").className = "";
  $("sheet").scrollTop = 0;
  document.body.classList.add("open");
}
const close = () => document.body.classList.remove("open");
/* Jump to any month: a year stepper over twelve months. A dot marks the months that have payments. */
function monthSheet(year) {
  const now = L.monthKey(Date.now()), used = new Set(tx.map(t => L.monthKey(t.time)));
  const cells = Array.from({ length: 12 }, (_, m) => {
    const k = year * 12 + m;
    return `<button class="${k === at ? "on" : ""} ${used.has(k) ? "has" : ""}" data-act="goMonth" data-k="${k}" ${k > now ? "disabled" : ""}>${new Date(year, m, 1).toLocaleDateString("en-IN", { month: "short" })}</button>`;
  }).join("");
  sheet("Choose month", `<div class="years"><button class="round" data-act="pickYear" data-y="${year - 1}" aria-label="Previous year">‹</button><b>${year}</b><button class="round" data-act="pickYear" data-y="${year + 1}" aria-label="Next year" ${(year + 1) * 12 > now ? "disabled" : ""}>›</button></div>
    <div class="grid12">${cells}</div>${at === now ? "" : `<button class="btn" data-act="goMonth" data-k="${now}">This month</button>`}`);
}
const val = id => $(id).value.trim();
const amount = id => Math.round(Math.max(0, Number(val(id).replace(/,/g, "")) || 0) * 100) / 100;
/* A dropdown in the app's own style, instead of the phone's picker. val(id) reads the choice. */
const picker = (id, label, choices, chosen) => `<input type="hidden" id="${id}" value="${esc(chosen)}">
  <button class="pick" data-act="openPick" aria-label="${label}" aria-expanded="false"><span>${esc(chosen)}</span><i>▾</i></button>
  <div class="drop" hidden>${choices.map(c => `<button class="item ${c === chosen ? "on" : ""}" data-act="choose" data-for="${id}" data-v="${esc(c)}"><div><b>${esc(c)}</b></div><em>${c === chosen ? "✓" : ""}</em></button>`).join("")}</div>`;
function showPick(button, open) {
  button.nextElementSibling.hidden = !open;
  button.setAttribute("aria-expanded", open);
}
const done = () => { save(); refresh(); close(); render(false); if (document.body.classList.contains("chatting")) drawChat(); };
const fix = (key, change) => { state.fix[key] = { ...state.fix[key], ...change }; };

/* The app makes its own secret for your AI service the first time: nothing to type. */
function pair() {
  if (!N.aiReady()) N.setAi("", Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join(""));
}

const BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v4l-2 3.5h16L18 13V9a6 6 0 0 0-6-6zm-2.2 15a2.3 2.3 0 0 0 4.4 0z"/></svg>';
/* Payments of the last 30 days that still need a name or a category. */
const waiting = () => tx.filter(t => t.time > Date.now() - 30 * 86400000 && L.needsDetail(t) && !["cat", "who", "note"].some(k => state.fix[t.key]?.[k]));

const actions = {
  profile() { tab = "profile"; scrollTo(0, 0); render(true); },
  avatar(d) { draft.avatar = d.a; render(false); },
  bank(d) {
    const mine = draft.banks || [];
    draft.banks = mine.includes(d.b) ? mine.filter(n => n !== d.b) : [...mine, d.b];
    $("mybanks").innerHTML = myBanks();
    if (!$("banklist").hidden) { const top = $("banklist").scrollTop; bankDrop(true); $("banklist").scrollTop = top; }
    markSave();
  },
  saveProfile() { state.profile = { ...draft }; draft = null; save(); render(false); toast("Profile saved"); },
  notices() {
    const list = waiting(), done = (state.answered || []).map(a => ({ ...a, t: tx.find(t => t.key === a.key) })).filter(a => a.t);
    const off = N.alertsOn && N.canReadSms() && !N.alertsOn();
    sheet("Notifications", `${off ? '<p class="soft">Get asked about unnamed payments as they happen, and answer from the notification.</p><button class="btn" data-act="alerts">Turn on</button>' : ""}
      <h3>Need a name or category</h3>${list.length ? list.map(row).join("") : '<p class="soft">Nothing waiting.</p>'}
      ${done.length ? `<h3>Answered from notifications</h3>${done.map(a => `<div class="item tap" data-act="open" data-key="${esc(a.key)}"><div><b>${esc(a.text)}</b><span class="soft">${money(a.t.amt)} · ${when(a.at)}</span></div></div>`).join("")}` : ""}`);
  },
  alerts() { N.askAlerts(); close(); },
  chartOpen(d) { charts[d.id].open(picked[d.id]); },
  slice(d) {
    const cats = L.month(tx, at, Date.now()).cats, c = cats[+d.i][0];
    slice = slice === c ? null : c;
    render(false);
  },
  cat(d) { slice = slice === d.c ? null : d.c; render(false); },
  seeCat() { listSheet(slice, paid(L.month(tx, at, Date.now()).list).filter(t => t.cat === slice)); },
  payee(d) { listSheet(d.name, paid(L.month(tx, at, Date.now()).list).filter(t => t.who.toLowerCase() === d.name.toLowerCase())); },
  dates() { dateSheet(); },
  calMove(d) { const x = new Date(cal.y, cal.m + +d.d, 1); cal.y = x.getFullYear(); cal.m = x.getMonth(); $("cal").outerHTML = calendar(); },
  calDay(d) {
    const t = +d.t;
    if (!cal.isRange) cal.from = t;
    else if (cal.from == null || cal.to != null) { cal.from = t; cal.to = null; }
    else { cal.to = Math.max(t, cal.from); cal.from = Math.min(t, cal.from); }
    $("cal").outerHTML = calendar();
  },
  applyDates() {
    if (cal.from == null) return toast("Tap a day first");
    range = { from: cal.from, to: cal.to ?? cal.from };
    close(); render(true);
  },
  clearDates() { range = null; close(); render(false); },
  recurring(d) { recurringSheet(d.id); },
  dropRecurring(d) { state.recurring = state.recurring.filter(r => r.id !== d.id); done(); },
  bankFilter(d) { onlyBanks = onlyBanks.includes(d.b) ? onlyBanks.filter(n => n !== d.b) : [...onlyBanks, d.b]; render(false); },
  tab(d) { onlyBanks = []; range = null; picked = {}; slice = null; tab = d.tab; scrollTo(0, 0); render(true); },
  month(d) { range = null; picked = {}; slice = null; at += +d.d; render(true); },
  pickMonth() { monthSheet(Math.floor(at / 12)); },
  pickYear(d) { monthSheet(+d.y); },
  goMonth(d) { range = null; picked = {}; slice = null; at = +d.k; close(); render(true); },
  filter(d) { filter = d.f; render(false); },
  open(d) {
    const t = tx.find(x => x.key === d.key);
    if (!t) return;
    const when = new Date(t.time), kind = t.own ? "Transfer" : t.out ? "Expense" : "Income";
    const pill = (text, mark = "") => `<span class="pill">${mark}${esc(text)}</span>`;
    sheet(t.who, `<div class="who">${logo(t.bank) || `<span class="dot">${esc((t.cat || "?")[0])}</span>`}<div><b>${esc(t.who)}</b><span class="soft">${kind}</span></div>
        <button class="round small" data-act="edit" data-key="${esc(t.key)}" aria-label="Edit">${PENCIL}</button>
        <button class="round small" data-act="askRemove" data-key="${esc(t.key)}" aria-label="Delete">${TRASH}</button>
        <button class="round small" data-act="close" aria-label="Close">×</button></div>
      <div class="big">${money(t.amt, t.own ? "" : t.out ? "−" : "+")}</div>
      <div class="pills">${pill(when.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }))}
        ${pill(when.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }))}
        ${pill(t.toBank ? `${bankName(t.bank)} → ${bankName(t.toBank)}` : bankName(t.bank), logo(t.bank, "tiny"))}
        ${t.acct ? pill("A/c ··" + t.acct) : ""}${t.ref ? pill("Ref " + t.ref) : ""}${t.copies > 1 ? pill(`${t.copies} alerts, counted once`) : ""}</div>
      <div class="label">Category</div>
      <div class="cats">${[...new Set([...L.NAMES, t.cat])].map(c => `<button class="chip ${c === t.cat ? "on" : ""}" data-act="pick" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
      <input type="hidden" id="cat" value="${esc(t.cat)}"><input id="note" placeholder="Add a note" value="${esc(t.note)}">`,
      () => {
        if (val("cat") !== t.cat) { fix(t.key, { cat: val("cat") }); if (!L.placeholder(t.who)) state.rules[t.who.toLowerCase()] = val("cat"); }
        fix(t.key, { note: val("note") });
        done();
      },
      `<button class="btn ghost" data-act="own" data-key="${esc(t.key)}">${t.own ? "Count it" : "Own transfer"}</button>`);
    $("sheet").classList.add("detail");
  },
  openPick(d, button) {
    const open = button.nextElementSibling.hidden;
    for (const other of document.querySelectorAll("#sheet .pick")) showPick(other, false);
    showPick(button, open);
    if (open) button.nextElementSibling.scrollIntoView({ block: "nearest" });
  },
  choose(d) {
    const input = $(d.for), button = input.nextElementSibling, list = button.nextElementSibling;
    input.value = d.v;
    button.firstElementChild.textContent = d.v;
    for (const item of list.children) {
      const on = item.dataset.v === d.v;
      item.classList.toggle("on", on);
      item.querySelector("em").textContent = on ? "✓" : "";
    }
    showPick(button, false);
  },
  pick(d) {
    $("cat").value = d.c;
    for (const b of document.querySelectorAll("#sheet .cats .chip")) b.classList.toggle("on", b.dataset.c === d.c);
  },
  own(d) { const t = tx.find(x => x.key === d.key); fix(d.key, { own: !t.own }); done(); },
  edit(d) {
    const t = tx.find(x => x.key === d.key);
    if (!t) return;
    sheet("Edit payment", `<input id="amt" inputmode="decimal" placeholder="Amount in ₹" value="${t.amt}"><input id="who" placeholder="Paid to or received from" value="${esc(t.who)}">
      ${t.own ? "" : picker("kind", "Expense or income", ["Expense", "Income"], t.out ? "Expense" : "Income")}${picker("cat", "Category", [...new Set([...L.NAMES, t.cat])], t.cat)}<input id="note" placeholder="Add a note" value="${esc(t.note)}">`, () => {
      if (!amount("amt")) return toast("Enter an amount");
      const who = val("who") || t.who, cat = val("cat"), change = { amt: amount("amt"), who, cat, note: val("note") };
      if (!t.own) change.out = val("kind") === "Expense";
      fix(t.key, change);
      if (cat !== t.cat && !L.placeholder(who)) state.rules[who.toLowerCase()] = cat;
      done(); toast("Saved");
    });
  },
  askRemove(d) {
    const t = tx.find(x => x.key === d.key);
    if (!t) return;
    sheet("Delete this payment?", `<p class="soft">${esc(t.who)} · ${money(t.amt)} · ${date(t.time)}</p><button class="btn" data-act="remove" data-key="${esc(t.key)}">Delete</button>`);
  },
  remove(d) { fix(d.key, { gone: true }); done(); toast("Deleted"); },
  add() {
    sheet("Add by hand", `<input id="amt" inputmode="decimal" placeholder="Amount in ₹"><input id="who" placeholder="Paid to or received from">
      ${picker("kind", "Expense or income", ["Expense", "Income"], "Expense")}${picker("cat", "Category", L.NAMES, "Other")}`, () => {
      if (!amount("amt")) return toast("Enter an amount");
      state.manual.push({ key: "m" + Date.now(), time: Date.now(), amt: amount("amt"), out: val("kind") === "Expense", who: val("who") || "Cash", cat: val("cat"), bank: "Cash", acct: "", balance: -1, copies: 1 });
      at = L.monthKey(Date.now());
      done();
    });
  },
  paste() {
    sheet("Paste a bank alert", '<textarea id="text" rows="5" placeholder="The whole SMS or mail text"></textarea>', () => {
      if (!N.addText(val("text"))) return toast("No money movement found");
      done(); toast("Added");
    });
  },
  budget() { sheet("Monthly budget", `<input id="amt" inputmode="numeric" placeholder="Amount in ₹" value="${state.budget || ""}">`, () => { state.budget = amount("amt"); done(); }); },
  catBudget(d) {
    sheet("Category budget", `${picker("cat", "Category", L.NAMES, d.cat || "Food")}<input id="amt" inputmode="numeric" placeholder="Monthly cap in ₹ (0 removes)" value="${state.catBudget[d.cat] || ""}">`, () => {
      if (amount("amt")) state.catBudget[val("cat")] = amount("amt"); else delete state.catBudget[val("cat")];
      done();
    });
  },
  goal(d) {
    const g = state.goals[d.i];
    sheet(g ? "Edit goal" : "New goal", `<input id="name" placeholder="Goal name" value="${esc(g?.name)}"><input id="target" inputmode="numeric" placeholder="Target in ₹" value="${g?.target || ""}">
      <input id="saved" inputmode="numeric" placeholder="Saved so far in ₹" value="${g?.saved || ""}">`, () => {
      if (!val("name") || !amount("target")) return toast("Give a name and a target");
      const next = { name: val("name"), target: amount("target"), saved: amount("saved") };
      if (g) state.goals[d.i] = next; else state.goals.push(next);
      done();
    }, g ? `<button class="btn ghost" data-act="dropGoal" data-i="${d.i}">Delete goal</button>` : "");
  },
  dropGoal(d) { state.goals.splice(d.i, 1); done(); },
  owner() { sheet("Name as your bank writes it", `<input id="name" value="${esc(state.owner)}">`, () => { state.owner = val("name"); done(); }); },
  toggle(d) {
    if (d.k === "lock" && !state.lock && !N.canLock()) return toast("Set a screen lock on the phone first");
    state[d.k] = !state[d.k]; save(); render(false);
  },
  allow() { N.askSms(); },
  csv() { N.shareText("Spend Tracker export", L.csv(tx)); },
  backup() { N.shareText("Spend Tracker backup", JSON.stringify({ state, shared: JSON.parse(N.shared()) })); },
  restore() {
    sheet("Restore a backup", '<textarea id="text" rows="6" placeholder="Paste the backup text"></textarea>', () => {
      try {
        const b = JSON.parse(val("text"));
        if (!b.state || !Array.isArray(b.shared) || !Array.isArray(b.state.manual)) throw 0;
        Object.assign(state, b.state);
        N.setShared(JSON.stringify(b.shared));
        done(); toast("Restored");
      } catch (e) { toast("That is not a backup"); }
    });
  },
  update() { toast("Checking…"); N.checkUpdate(); },
  finny() { drawChat(); document.body.classList.add("chatting"); },
  newChat() { load(); drawChat(); },
  history() { ai.history = !ai.history; shown = ai.log.length; drawChat(); },
  openChat(d) { load(state.chats.find(c => c.id === +d.id)); drawChat(); },
  dropChat(d) {
    state.chats = state.chats.filter(c => c.id !== +d.id);
    save();
    if (ai.id === +d.id) { load(); ai.history = state.chats.length > 0; }
    drawChat();
  },
  leaveChat() { document.body.classList.remove("chatting"); },
  ask(d) {
    const q = d.q || val("question");
    if (!q || ai.busy) return;
    if (!d.q && $("question")) $("question").value = "";
    pair();
    const earlier = ai.log.slice(-6).map(m => [m.me ? "user" : "Finny", m.text.slice(0, 500)]);
    ai.log.push({ me: true, text: q });
    keep();
    ai.busy = true;
    stage("Opening your records", "Reading your question", "Tracking down the data", "Still working");
    drawChat();
    const data = L.db(tx, state.budget, state.catBudget, state.recurring);
    // the latest payments go with the question, so that most answers need one trip to the model, not two
    const latest = { table: "transactions", select: ["id", "date", "payee", "amount", "type", "category", "bank"], order_by: [["date", "desc"]], limit: 15 };
    // and today's spending by itself: a small model mixes up dates, an empty result it cannot
    const now = L.db([{ time: Date.now(), amt: 0, who: "", bank: "Cash" }]).transactions[0].date;
    const todays = { ...latest, where: [["date", "=", now], ["type", "=", "expense"]], order_by: [["amount", "desc"]] };
    ai.job = { question: q, earlier, rounds: [{ queries: [latest, todays], results: [L.query(data, latest), L.query(data, todays)] }], data, keys: tx.map(t => t.key) };
    sendJob();
  },
  sortAi() {
    if (ai.busy) return;
    pair();
    const payees = [...new Set(tx.filter(t => t.out && !t.own && t.cat === "Other" && !/\d{5,}|@/.test(t.who)).map(t => t.who))].slice(0, 60);
    if (!payees.length) return toast("Nothing left in Other");
    ai.busy = true;
    stage("Reading payee names", "Sorting them into categories", "Still working");
    drawChat();
    N.ai("/categorize", JSON.stringify({ payees }));
  },
  submit() { onSubmit && onSubmit(); },
  close,
};

document.addEventListener("click", e => {
  if (e.target.id === "shade") return close();
  if (e.target.id === "fab") return actions.add();
  if (e.target.closest("#finny")) return actions.finny();
  const el = e.target.closest("[data-act]");
  if (el) return actions[el.dataset.act](el.dataset, el);
  const chart = e.target.closest("[data-chart]");
  if (chart) scrub(chart, e.clientX);
});
document.addEventListener("pointermove", e => {
  const chart = e.buttons && e.target.closest("[data-chart]");
  if (chart) scrub(chart, e.clientX);
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "question") actions.ask({}); });
document.addEventListener("input", e => { const p = e.target.dataset.p; if (p) { draft[p] = e.target.value; markSave(); } else if (e.target.id === "bankq") { bankDrop(true); e.target.scrollIntoView({ block: "start", behavior: "smooth" }); } });
document.addEventListener("focusin", e => { if (e.target.id === "bankq") { bankDrop(true); e.target.scrollIntoView({ block: "start", behavior: "smooth" }); } });
document.addEventListener("click", e => { if ($("banklist") && !e.target.closest("#banklist, #bankq, [data-act=bank]")) bankDrop(false); }, true);
document.addEventListener("input", e => { if (e.target.id === "q") { query = e.target.value; $("list").innerHTML = history(); } });

/* Sign-in: Clerk emails a code. The app (not this page) talks to Clerk and keeps the device token. */
const auth = { email: "", step: "email", path: "", code: "", busy: false, error: "", jobs: new Map(), next: 0 };
const clerk = (path, fields) => new Promise((done, fail) => {
  const id = ++auth.next;
  auth.jobs.set(id, { done, fail });
  N.clerk(id, path, new URLSearchParams(fields).toString());
});
window.clerkDone = (id, status, json) => {
  const job = auth.jobs.get(id);
  if (!job) return;
  auth.jobs.delete(id);
  let r = {};
  try { r = JSON.parse(json); } catch (e) { /* not an answer from Clerk */ }
  if (status === 200 && r.response) return job.done(r.response);
  const problem = r.errors?.[0] || {};
  job.fail({ code: problem.code, message: status ? problem.long_message || problem.message || "Sign-in failed. Try again." : "No connection. Check your internet and try again." });
};
/* Sends a code: to sign in, or to sign up if this email is new. */
async function sendCode(email) {
  N.clerkReset();
  try {
    const found = await clerk("/v1/client/sign_ins", { identifier: email });
    const factor = (found.supported_first_factors || []).find(f => f.strategy === "email_code");
    if (!factor) throw { message: "This account cannot sign in with an email code." };
    auth.path = `/v1/client/sign_ins/${found.id}/attempt_first_factor`;
    await clerk(`/v1/client/sign_ins/${found.id}/prepare_first_factor`, { strategy: "email_code", email_address_id: factor.email_address_id });
  } catch (e) {
    if (e.code !== "form_identifier_not_found") throw e;
    const made = await clerk("/v1/client/sign_ups", { email_address: email });
    auth.path = `/v1/client/sign_ups/${made.id}/attempt_verification`;
    await clerk(`/v1/client/sign_ups/${made.id}/prepare_verification`, { strategy: "email_code" });
  }
}
async function authStep(work) {
  if (auth.busy) return;
  auth.busy = true; auth.error = ""; drawAuth();
  try { await work(); }
  catch (e) { auth.error = e.message || "Sign-in failed. Try again."; }
  auth.busy = false; drawAuth();
}
function drawAuth() {
  let el = $("auth");
  if (!N.account || N.account()) { el?.remove(); document.body.classList.remove("locked"); return; }
  if (!el) { el = document.createElement("section"); el.id = "auth"; document.body.append(el); }
  document.body.classList.add("locked");
  const code = auth.step === "code", off = auth.busy ? " disabled" : "";
  el.innerHTML = `<h1>Spend Tracker</h1>
    <p class="soft">${code ? `Enter the code sent to ${esc(auth.email)}` : "Sign in with your email. We send you a code."}</p>
    ${code ? `<input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" value="${esc(auth.code)}">`
      : `<input id="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" placeholder="Email address" value="${esc(auth.email)}">`}
    ${auth.error ? `<p class="problem" role="alert">${esc(auth.error)}</p>` : ""}
    <button class="btn" data-act="${code ? "verify" : "sendCode"}"${off}>${auth.busy ? "Please wait…" : code ? "Verify" : "Continue"}</button>
    ${code ? `<button class="btn ghost" data-act="resend"${off}>Send a new code</button><button class="btn ghost" data-act="otherEmail"${off}>Use another email</button>` : ""}`;
}
Object.assign(actions, {
  sendCode() {
    if (!/^\S+@\S+\.\S+$/.test(auth.email)) { auth.error = "Enter a valid email address."; return drawAuth(); }
    authStep(async () => { await sendCode(auth.email); auth.step = "code"; auth.code = ""; });
  },
  resend() { authStep(async () => { await sendCode(auth.email); auth.code = ""; toast("New code sent"); }); },
  verify() {
    if (!auth.code) return;
    authStep(async () => {
      const done = await clerk(auth.path, { strategy: "email_code", code: auth.code });
      if (done.status !== "complete") throw { message: "Clerk needs another step for this account (" + done.status + ")." };
      N.signedIn(auth.email);
      auth.step = "email"; auth.code = "";
      render(true);
    });
  },
  otherEmail() { auth.step = "email"; auth.error = ""; drawAuth(); },
  signOut() {
    N.signOut();
    auth.step = "email"; auth.email = ""; auth.error = "";
    render(false);
    drawAuth();
  },
});
document.addEventListener("input", e => {
  if (e.target.id === "email") auth.email = e.target.value.trim();
  if (e.target.id === "otp") auth.code = e.target.value.trim();
});
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.id === "email") actions.sendCode();
  if (e.key === "Enter" && e.target.id === "otp") actions.verify();
});

/* called by the app */
// Redrawing while a profile box is being filled would close the keyboard.
window.reload = () => { refresh(); if (!document.activeElement?.dataset?.p && document.activeElement?.id !== "bankq") render(false); };
window.aiDone = (path, status, json) => {
  let r = {};
  try { r = JSON.parse(json); } catch (e) { /* not from our service */ }
  if (path === "/ask" && status === 200 && Array.isArray(r.queries) && ai.job && ai.job.rounds.length < 4) {
    const queries = r.queries.slice(0, 4);
    ai.job.rounds.push({ queries, results: queries.map(q => L.query(ai.job.data, q)) });
    const tables = [...new Set(queries.map(q => TABLE_STEP[q?.table]).filter(Boolean))];
    stage(...(tables.length ? tables : ["Fetching records"]), "Reading the data", "Writing your answer");
    drawChat();
    return sendJob();
  }
  /* A dropped connection gets one more try before the chat shows an error. */
  if (status === 0 && path === "/ask" && ai.job && !ai.job.retried) {
    ai.job.retried = true;
    stage("Reconnecting", "Trying again", "Still working");
    drawChat();
    return setTimeout(sendJob, 1500);
  }
  ai.busy = false;
  const say = (text, extra) => { ai.log.push({ me: false, text, ...extra, pos: 0, fresh: true, looked: path === "/ask" && ai.job ? ai.job.rounds.reduce((n, x) => n + x.queries.length, 0) : 0 }); keep(); };
  if (status !== 200) say(r.error || "Could not reach the AI service");
  else if (path === "/ask") say(String(r.answer || "I could not work that out. Try asking it another way."), {
    keys: (Array.isArray(r.show) ? r.show : []).slice(0, 10).map(id => ai.job?.keys[String(id).slice(1)]).filter(Boolean),
    chart: ai.job && chartOf(ai.job.data, r.chart),
  });
  else {
    let n = 0;
    for (const [who, cat] of Object.entries(r.categories || {})) if (L.NAMES.includes(cat) && cat !== "Other") { state.rules[who.toLowerCase()] = cat; n++; }
    save(); refresh(); say(`Sorted ${n} payee${n === 1 ? "" : "s"} into categories.`);
  }
  render(false);
  drawChat();
};
window.back = () => { if (document.body.classList.contains("locked")) auth.step === "code" ? actions.otherEmail() : N.exit(); else if (document.body.classList.contains("open")) close(); else if (tab === "profile" && !document.body.classList.contains("chatting")) { tab = "home"; render(true); } else if (document.body.classList.contains("chatting")) ai.history ? actions.history() : actions.leaveChat(); else if (tab !== "home") actions.tab({ tab: "home" }); else N.exit(); };
window.update = (code, tag) => {
  if (code < 0) return toast("Could not check for updates");
  if (!tag) return toast("You have the latest version");
  sheet("Update available", `<p class="soft">Version ${esc(tag)} is ready. It installs from here; tap Install if Android asks. The app may close when it is done.</p>`, null, '<button class="btn" data-act="install">Update</button>');
};
actions.install = () => { N.install(); close(); toast("Downloading the update…"); };
actions.download = () => { N.download(); close(); };
// The install inside the app did not work: the browser download still does.
window.updateFailed = () => sheet("Update did not install", `<p class="soft">Download the file instead, then open it.</p>`, null, '<button class="btn" data-act="download">Download</button>');

refresh();
load(state.chats[0]);
render(true);
drawAuth();
if (N.ready) N.ready();
