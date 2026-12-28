// Screenshots of every screen with made-up data: node test/shots.js <folder>
const { chromium } = require("playwright");
const path = require("path");
const out = process.argv[2] || "shots";
(async () => {
  const browser = await chromium.launch({ args: ["--allow-file-access-from-files"] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    const now = Date.now(), day = 864e5;
    const names = ["Swiggy", "Uber", "Amazon", "Chai Point", "Airtel recharge", "Netflix", "Apollo Pharmacy", "Zepto"];
    const list = [];
    for (let i = 0; i < 70; i++) list.push({ key: "k" + i, time: now - i * day * 2.4, amt: 60 + (i * 137) % 1400, out: true, own: false, who: names[i % 8], bank: i % 3 ? "HDFC" : "SBI", acct: i % 3 ? "1111" : "2222", ref: "", balance: i < 3 ? 18250 + i : -1, copies: 1 });
    for (let i = 0; i < 6; i++) list.push({ key: "s" + i, time: now - i * day * 30 - day, amt: 30000, out: false, own: false, who: "Salary", bank: "HDFC", acct: "1111", balance: -1, copies: 1 });
    list.push({ key: "t", time: now - 3 * day, amt: 5000, out: true, own: true, who: "Self", bank: "HDFC", acct: "1111", toBank: "SBI", toAcct: "2222", balance: -1, copies: 2 });
    let state = JSON.stringify({ budget: 20000, catBudget: { Food: 3000, Shopping: 2500 }, goals: [{ name: "New laptop", target: 90000, saved: 34000 }], light: location.hash === "#light" });
    window.Native = { load: () => state, save: s => (state = s), transactions: () => JSON.stringify([...list,
        { key: "u1", time: Date.now() - 60000, amt: 320, out: true, own: false, bank: "SBI", acct: "2222", ref: "", who: "Payment", balance: -1, copies: 1 },
        { key: "u2", time: Date.now() - 120000, amt: 150, out: true, own: false, bank: "SBI", acct: "2222", ref: "", who: "Payment", balance: -1, copies: 1 }]),
      alertsOn: () => false, askAlerts() {},
      takeReplies: () => { const r = window.replied ? "[]" : JSON.stringify([{ key: "u2", text: "Food, lunch", at: Date.now() }]); window.replied = true; return r; }, canReadSms: () => true, hasSms: () => true, theme() {}, version: () => "2", canLock: () => true, aiReady: () => true, aiUrl: () => "https://example.com", ai: (p, body) => setTimeout(() => {
      const b = JSON.parse(body);
      if (b.question === "And food?" && !window.dropped) { window.dropped = true; return window.aiDone(p, 0, "{}"); }
      if (!b.rounds.length) return window.aiDone(p, 200, JSON.stringify({ queries: [{ table: "transactions", where: [["type", "=", "expense"]], order_by: [["amount", "desc"]], limit: 1 }] }));
      const top = b.rounds[0].results[0].rows[0];
      window.aiDone(p, 200, JSON.stringify({ answer: `Your highest single expense was ₹${top.amount} to ${top.payee}.`, show: [top.id], chart: { table: "transactions", where: [["type", "=", "expense"]], group_by: ["category"], aggregate: [["sum", "amount", "total"]], order_by: [["total", "desc"]], limit: 5 } }));
    }, 1200) };
  });
  const url = "file://" + path.resolve(__dirname, "../assets/index.html");
  await page.goto(url);
  for (const tab of ["home", "activity", "insights", "plan", "settings"]) {
    await page.click(`nav [data-tab="${tab}"]`);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${tab}.png` });
  }
  await page.click('nav [data-tab="home"]');
  await page.screenshot({ path: `${out}/bell.png` });
  await page.click(".bell");
  await page.waitForTimeout(500);
  console.log("waiting:", await page.$$eval("#sheet .item", e => e.length));
  await page.screenshot({ path: `${out}/notices.png` });
  await page.click('#sheet .btn:has-text("Close")');
  await page.waitForTimeout(400);
  await page.click('[data-act="profile"]');
  await page.waitForTimeout(800);
  await page.fill('[data-p="name"]', "Asha Rao");
  await page.fill('[data-p="salary"]', "30000");
  await page.click('[data-a="🦊"]');
  await page.screenshot({ path: `${out}/profile.png`, fullPage: true });
  console.log("profile kept:", await page.inputValue('[data-p="name"]'), await page.inputValue('[data-p="salary"]'));
  await page.evaluate(() => window.back());
  await page.screenshot({ path: `${out}/home-avatar.png` });
  await page.setViewportSize({ width: 360, height: 760 });
  await page.screenshot({ path: `${out}/home-narrow.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('[data-act="pickMonth"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/months.png` });
  const before = await page.textContent(".months .when");
  await page.click('.grid12 button.has:not(.on):not([disabled])');
  console.log("month:", before, "->", await page.textContent(".months .when"));
  await page.click('[data-act="pickMonth"]');
  await page.click('#sheet .btn:has-text("This month")');
  console.log("back to:", await page.textContent(".months .when"));
  await page.waitForTimeout(400);
  await page.click('nav [data-tab="insights"]');
  await page.click("#finny");
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/chat-empty.png` });
  await page.click('[data-q="Review this month"]');
  await page.waitForTimeout(500);
  console.log("status:", await page.$eval("#status", e => e.textContent));
  await page.screenshot({ path: `${out}/working.png` });
  await page.waitForTimeout(1200);
  console.log("status:", await page.$eval("#status", e => e.textContent));
  await page.waitForTimeout(1000);
  console.log("typing:", JSON.stringify(await page.$eval("#log .turn .msg", e => e.textContent)));
  await page.waitForTimeout(3000);
  console.log("cards:", await page.$$eval("#log .cards .item", e => e.length), "bars:", await page.$$eval("#log .breakdown .track", e => e.length));
  await page.screenshot({ path: `${out}/ai.png` });
  await page.click("#log .cards .item");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/chat-sheet.png` });
  await page.click('#sheet .round');
  await page.waitForTimeout(400);
  await page.click('#chat [data-act="history"]');
  await page.waitForTimeout(400);
  console.log("history:", await page.$$eval("#log .past", e => e.length));
  await page.screenshot({ path: `${out}/history.png` });
  await page.click('#log [data-act="openChat"]');
  await page.click('#chat [data-act="newChat"]');
  console.log("after new chat, welcome:", await page.$$eval("#log .welcome", e => e.length));
  await page.click('#chat [data-act="history"]');
  await page.click('#log [data-act="openChat"]');
  console.log("reopened messages:", await page.$$eval("#log .msg", e => e.length), "cards:", await page.$$eval("#log .cards .item", e => e.length));
  await page.screenshot({ path: `${out}/chat-bubble.png` });
  console.log("own bubble width:", await page.$eval("#log .msg.me", e => e.offsetWidth));
  await page.fill("#question", "And food?");
  await page.press("#question", "Enter");
  await page.waitForTimeout(6000);
  console.log("after a dropped connection:", await page.$$eval("#log .turn .msg", e => e.at(-1).textContent));
  console.log("messages:", await page.$$eval("#log .msg", m => m.length));
  await page.click('[data-act="leaveChat"]');
  await page.click('nav [data-tab="home"]');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/home2.png` });
  await page.click('nav [data-tab="settings"]');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/settings.png` });
  await page.click('nav [data-tab="insights"]');
  await page.waitForTimeout(400);
  await page.waitForTimeout(500);
  const chart = await page.$('svg[data-chart="six"]');
  await chart.scrollIntoViewIfNeeded();
  const b = await chart.boundingBox();
  await page.mouse.move(b.x + 5, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.75, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  console.log("slide:", await page.textContent("#read-six"));
  await page.waitForTimeout(400);
  console.log("selected bar opacity:", await page.$eval('svg[data-chart="six"] .bar:not(.dim)', e => getComputedStyle(e).opacity));
  await page.screenshot({ path: `${out}/scrub.png` });
  await page.click('[data-act="cat"]');
  await page.screenshot({ path: `${out}/slice.png` });
  await page.click('[data-act="seeCat"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/list.png` });
  await page.click('[data-act="close"]');
  await page.waitForTimeout(400);
  await page.click('nav [data-tab="activity"]');
  await page.click("#list .item");
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/sheet.png` });
  await page.goto("about:blank");
  await page.goto(url + "#light");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/light.png` });
  await page.click(`nav [data-tab="activity"]`);
  await page.click("#list .item");
  await page.click(`#sheet .cats [data-c="Shopping"]`);
  console.log("picked:", await page.$eval("#cat", e => e.value));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/sheet-light.png` });
  console.log(errors.length ? errors : "no page errors");
  const gate = await browser.newPage({ viewport: { width: 390, height: 844 } });
  gate.on("pageerror", e => errors.push(e.message));
  await gate.addInitScript(() => {
    let account = "", calls = window.calls = [];
    window.Native = { load: () => "{}", save() {}, transactions: () => "[]", shared: () => "[]", canReadSms: () => false, hasSms: () => false, theme() {}, version: () => "2", canLock: () => false, aiReady: () => false,
      account: () => account, signedIn: e => (account = e), signOut: () => (account = ""), clerkReset() {},
      clerk: (id, path, form) => setTimeout(() => {
        calls.push(path + " " + form);
        const say = (status, body) => window.clerkDone(id, status, JSON.stringify(body));
        const no = (code, message) => say(422, { errors: [{ code, long_message: message }] });
        if (path.endsWith("/sign_ins")) return form.includes("new%40") ? no("form_identifier_not_found", "Couldn't find your account.")
          : say(200, { response: { id: "sia_1", supported_first_factors: [{ strategy: "email_code", email_address_id: "idn_1" }] } });
        if (path.includes("/attempt_")) return form.includes("code=111111") ? say(200, { response: { status: "complete" } }) : no("form_code_incorrect", "Incorrect code");
        say(200, { response: { id: "sua_1" } });
      }, 50) };
  });
  await gate.goto(url);
  await gate.screenshot({ path: `${out}/signin.png` });
  for (const email of ["new@example.com", "old@example.com"]) {
    await gate.fill("#email", email);
    await gate.click('[data-act="sendCode"]');
    await gate.fill("#otp", "000000");
    await gate.click('[data-act="verify"]');
    await gate.waitForSelector(".problem");
    await gate.screenshot({ path: `${out}/code.png` });
    await gate.fill("#otp", "111111");
    await gate.click('[data-act="verify"]');
    await gate.waitForSelector("#auth", { state: "detached" });
    await gate.click('nav [data-tab="settings"]');
    await gate.click('[data-act="signOut"]');
    await gate.waitForSelector("#email");
    await gate.evaluate(() => document.querySelector('nav [data-tab="home"]').click());
  }
  console.log("sign-in:", (await gate.evaluate(() => window.calls.map(c => c.split(" ")[0].replace("/v1/client/", "")))).join(", "));
  await browser.close();
})();
