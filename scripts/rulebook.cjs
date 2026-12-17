// Turns docs/rulebook.html into docs/Marriage-Vandol-Edition-Rulebook.pdf.
const path = require("path");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto("file://" + path.join(__dirname, "..", "docs", "rulebook.html"));
  await page.pdf({ path: path.join(__dirname, "..", "docs", "Marriage-Vandol-Edition-Rulebook.pdf"), format: "A4", printBackground: true, preferCSSPageSize: true });
  await browser.close();
  console.log("Wrote docs/Marriage-Vandol-Edition-Rulebook.pdf");
})();
