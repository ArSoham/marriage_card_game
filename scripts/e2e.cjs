// Plays a short game in real browsers: create a room, join, start, then draw and throw by dragging.
// Usage: npm run e2e -- 3   (BASE=https://your-site npm run e2e to test a deployment)
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3000";
const DIR = path.join(__dirname, "..", "test-results");
fs.mkdirSync(DIR, { recursive: true });
const OUT = path.join(DIR, "e2e-");
const N = Number(process.argv[2] || 3);
const names = ["Asha", "Bikash", "Chiran", "Dipa", "Esha"];
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const pages = [];
  for (let i = 0; i < N; i++) {
    const phone = i === 1;
    const ctx = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } });
    const p = await ctx.newPage();
    p.on("console", (m) => m.type() === "error" && errors.push(`[${i}] ${m.text()}`));
    p.on("pageerror", (e) => errors.push(`[${i}] pageerror ${e.message}`));
    pages.push(p);
  }
  const host = pages[0];
  await host.goto(BASE);
  await host.getByPlaceholder("Tiplu King").fill(names[0]);
  await host.getByRole("button", { name: /create a room/i }).click();
  await host.waitForURL(/\/room\/[A-Z0-9]{5}/);
  const code = host.url().split("/").pop();
  for (let i = 1; i < N; i++) {
    await pages[i].goto(`${BASE}/room/${code}`);
    await pages[i].getByPlaceholder("Tiplu King").fill(names[i]);
    await pages[i].getByRole("button", { name: /join the table/i }).click();
    await pages[i].getByText(/READY/).first().waitFor();
  }
  await host.waitForTimeout(2000);
  await host.getByRole("button", { name: /START GAME/ }).click();
  for (const p of pages) await p.waitForSelector("#hand-zone", { timeout: 15000 });
  await host.waitForTimeout(2500);
  const deck = (await pages[0].evaluate(async (code) => {
    const s = JSON.parse(localStorage.getItem("vandol.session"));
    const r = await fetch(`/api/rooms/${code}`, { headers: { Authorization: `Bearer ${s.token}` } });
    return (await r.json()).view.game.stockCount;
  }, code));
  console.log("room", code, "stock", deck, "(156 - 21*N - 1 =", 156 - 21 * N - 1, ")");
  await host.screenshot({ path: OUT + "desktop.png" });
  await pages[1].screenshot({ path: OUT + "phone.png" });

  const turnIdx = async () => {
    for (let k = 0; k < 20; k++) {
      for (let i = 0; i < N; i++) if (await pages[i].getByText(/drag a card into your hand/i).count()) return i;
      await pages[0].waitForTimeout(500);
    }
    return -1;
  };
  const drag = async (p, from, to, steps = 14) => {
    await p.mouse.move(from.x, from.y); await p.mouse.down();
    await p.mouse.move(to.x, to.y, { steps }); await p.mouse.up();
  };
  const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  for (let turn = 0; turn < N + 1; turn++) {
    const t = await turnIdx();
    const p = pages[t];
    const cards = p.locator("#hand-zone [role=img]");
    const before = await cards.count();
    // Clicking the deck must not draw any more.
    await p.locator('[aria-label="Deck: drag into your hand"]').click({ force: true });
    await p.waitForTimeout(400);
    const afterClick = await cards.count();
    const deckBox = await p.locator('[aria-label="Deck: drag into your hand"]').boundingBox();
    const handBox = await p.locator("#hand-zone").boundingBox();
    // Pull the deck just a little sideways, not into the hand.
    await drag(p, center(deckBox), { x: center(deckBox).x - 90, y: center(deckBox).y + 30 });
    await p.getByText(/onto the table|finish/i).waitFor({ timeout: 8000 });
    await p.waitForTimeout(500);
    const n = await cards.count();
    const last = await cards.nth(n - 1).boundingBox();
    // Drop on an empty part of the table, far from the pile.
    await drag(p, { x: last.x + 10, y: last.y + 30 }, { x: handBox.x + handBox.width * 0.25, y: handBox.y - 160 }, 16);
    await p.waitForTimeout(1200);
    console.log(`turn ${turn}: ${names[t]} click-draw ignored=${afterClick === before} drag-draw ${before}->${n} drag-discard ->${await cards.count()}`);
  }
  // Run / Dub / Arrange buttons
  for (const b of ["Separate dublees (pairs)", "Separate pure sequences and tunnelas", "Arrange by suit"]) {
    await host.getByRole("button", { name: b }).click({ force: true });
    await host.waitForTimeout(700);
    await host.screenshot({ path: OUT + b.split(" ")[1] + ".png" });
  }
  // Slang + emoji + history
  await host.getByRole("button", { name: "Slang, emoji and chat" }).click();
  await host.waitForTimeout(500);
  await host.screenshot({ path: OUT + "fun.png" });
  await host.getByRole("button", { name: /Maal her, jatha/ }).click();
  await pages[2 % N].waitForTimeout(2500);
  await pages[2 % N].screenshot({ path: OUT + "slang-seen.png" });
  await host.waitForTimeout(1700);
  await host.getByRole("button", { name: "Slang, emoji and chat" }).click();
  await host.getByRole("button", { name: "😂 Emoji" }).click();
  await host.getByRole("button", { name: "🔥", exact: true }).click();
  await pages[2 % N].waitForTimeout(700);
  await pages[2 % N].screenshot({ path: OUT + "emoji-seen.png" });
  await host.getByRole("button", { name: "Move history" }).click();
  await host.waitForTimeout(500);
  await host.screenshot({ path: OUT + "history.png" });
  console.log("errors:", errors.length ? errors.join("\n") : "none");
  await browser.close();
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
