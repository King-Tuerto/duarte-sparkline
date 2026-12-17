// End-to-end smoke test: node scripts/smoke.mjs [baseUrl] [screenshotPath]
// Needs a running server (npm run build && npm start) and a local Chrome (set CHROME_PATH if needed).
import { chromium } from "playwright-core";

const base = process.argv[2] || "http://localhost:3000";
const shot = process.argv[3] || "smoke-output/preview.png";
const exe = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const errors = [];
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
const bad = [];
page.on("response", (r) => { if (r.status() >= 400) bad.push(r.status() + " " + r.url()); });

const ok = (cond, msg) => { if (!cond) throw new Error("FAIL: " + msg); console.log("ok -", msg); };

await page.goto(base, { waitUntil: "networkidle" });
ok((await page.title()).includes("Sparkline Coach"), "page loads");
ok(await page.getByText("King Tuerto").first().isVisible(), "King Tuerto credit visible");
ok(await page.getByText("Nancy Duarte").first().isVisible(), "Nancy Duarte credit visible");

await page.click('[data-sample="pitch"]');
ok((await page.inputValue("#script")).includes("ShelfLife"), "sample loads into the script box");
await page.click('[data-testid="analyze"]');
await page.waitForSelector('[data-testid="sparkline"] path');
const nodes = await page.locator("[data-beat-node]").count();
ok(nodes >= 6, "sparkline renders " + nodes + " beat nodes");
ok(await page.locator('[data-testid="sparkline"] >> text=S.T.A.R. Moment').count() > 0, "S.T.A.R. marker labeled");
ok(await page.locator('[data-testid="sparkline"] >> text=Call to Adventure').count() > 0, "Call to Adventure labeled");
const box = await page.locator('[data-testid="sparkline"]').boundingBox();
ok(box && box.width > 900 && box.height > 400, "sparkline is large (" + Math.round(box.width) + "x" + Math.round(box.height) + ")");

await page.click('[data-beat-node="2"]');
ok(await page.locator('[data-beat="2"].beat-selected').count() === 1, "clicking a node highlights the script passage");
ok((await page.locator('[data-testid="beat-detail"]').innerText()).toLowerCase().includes("beat 2 of"), "beat detail shows why");

const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download SVG" }).click()]);
ok(dl.suggestedFilename().endsWith(".svg"), "SVG export downloads " + dl.suggestedFilename());
const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PNG" }).click()]);
ok(dl2.suggestedFilename().endsWith(".png"), "PNG export downloads " + dl2.suggestedFilename());

ok(await page.getByText("Big Idea check").isVisible(), "critique renders");

// AI mode without keys falls back gracefully
await page.getByRole("radio", { name: /AI Deep Coaching/ }).click();
await page.click('[data-testid="analyze"]');
await page.waitForSelector("text=Showing the Quick Local Analysis instead", { timeout: 15000 });
ok(true, "AI mode without a key falls back to local analysis with a clear notice");
await page.getByRole("radio", { name: /Quick Local Analysis/ }).click();

// Bad YouTube link gives a friendly message
await page.fill("#yt", "https://example.com/not-youtube");
await page.getByRole("button", { name: "Get transcript" }).click();
await page.waitForSelector("text=doesn't look like a YouTube link");
ok(true, "bad YouTube link gives a friendly message");

// Final screenshot: library sample, star beat selected
await page.click('[data-sample="library"]');
await page.click('[data-testid="analyze"]');
await page.waitForSelector('[data-testid="sparkline"] path');
await page.waitForTimeout(800);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: shot.replace(/\.png$/, "-full.png"), fullPage: true });
const clip = await page.evaluate(() => {
  const head = document.querySelector(".masthead").getBoundingClientRect();
  const end = document.querySelector(".beat-layout").getBoundingClientRect();
  const res = document.querySelector(".results").getBoundingClientRect();
  return { headTop: head.top + scrollY, headBottom: head.bottom + scrollY, top: res.top + scrollY, bottom: end.bottom + scrollY };
});
// Preview = results (Sparkline + beat detail + script), the most useful single image to share.
await page.screenshot({ path: shot, fullPage: true, clip: { x: 0, y: clip.top - 24, width: 1440, height: clip.bottom - clip.top + 48 } });
ok(true, "screenshots saved to " + shot + " (and -full.png)");

const real = errors.filter((e) => !/Failed to load resource.*(400|422)/.test(e));
ok(real.length === 0, "no console errors" + (real.length ? ": " + real.join(" | ") + " [" + bad.join(", ") + "]" : ""));
await browser.close();
