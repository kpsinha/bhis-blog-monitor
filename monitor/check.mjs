// monitor/check.mjs
import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const TARGET_URL = 'https://www.blackhillsinfosec.com/blog/';

(async () => {
  // Launch Chromium tuned for GitHub CI
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  // Create browser context for tracing + HAR recording
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    recordHar: { path: 'artifacts/network.har' }
  });
  await context.tracing.start({ screenshots: true, snapshots: true, sources: true });

  const page = await context.newPage();

  try {
    // 1️⃣ Load the page
    const resp = await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded', timeout: 90_000 });
    if (!resp || !resp.ok()) {
      throw new Error(`Bad HTTP response for ${TARGET_URL}: ${resp ? resp.status() : 'no response'}`);
    }

    // 2️⃣ Wait for it to finish loading
    await page.waitForLoadState('networkidle', { timeout: 60_000 });

    // 3️⃣ Ensure at least one article is found
    const articleCount = await page.locator('article').count();
    if (articleCount === 0) {
      throw new Error('No <article> elements found on the blog page.');
    }

    // 4️⃣ Log top few article titles for info
    const titles = await page.locator('article h2 a, article h3 a, article h2, article h3').all();
    console.log(`✅ ${TARGET_URL} reachable, ${articleCount} articles found.`);
    console.log('Top posts:');
    for (const [i, el] of titles.slice(0, 5).entries()) {
      const text = (await el.textContent())?.trim();
      if (text) console.log(`${i + 1}. ${text}`);
    }

  } catch (err) {
    console.error('❌ Monitor failure:', err?.message || err);

    // Save useful debug artifacts
    try { await fs.mkdir('artifacts', { recursive: true }); } catch {}
    try { await page.screenshot({ path: 'artifacts/failure.png', fullPage: true }); } catch {}
    try { await fs.writeFile('artifacts/page.html', await page.content(), 'utf8'); } catch {}

    // Mark job as failed
    process.exitCode = 1;
  } finally {
    try { await context.tracing.stop({ path: 'artifacts/trace.zip' }); } catch {}
    try { await context.close(); } catch {}
    try { await browser.close(); } catch {}
  }
})();
