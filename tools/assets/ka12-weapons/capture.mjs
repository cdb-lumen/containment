/** KA12 native in-engine weapon captures across all 5 remodeled weapons. */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright';

const out = resolve('artifacts/nextgen/ka12-final/native-weapons');
const dist = resolve('dist');
await mkdir(out, { recursive: true });

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
};

const report = {
  limitations: [
    'Staged calm room with native enemy reset, invulnerability and native weapon switching/fire; not organic campaign evidence.',
  ],
  shots: [],
  errors: [],
};

const server = createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    .replace(/^\/containment\//, '') || 'index.html';
  const filePath = resolve(dist, pathname);
  try {
    if (!filePath.startsWith(dist + '/')) return res.writeHead(404).end();
    res.setHeader('Content-Type', MIME[extname(filePath)] ?? 'application/octet-stream');
    res.end(await readFile(filePath));
  } catch {
    res.writeHead(404).end();
  }
});

let browser;
try {
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', ok);
  });
  browser = await chromium.launch({
    channel: 'chromium',
    headless: true,
    args: ['--no-sandbox', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const port = server.address().port;
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => report.errors.push(e.message));

  await page.goto(`http://127.0.0.1:${port}/containment/?debug=1&seed=1729`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__containmentDebug);
  await page.evaluate(() => document.fonts.ready);

  await page.evaluate(async () => {
    const d = window.__containmentDebug;
    await d.gotoRoom('awakening-bay', { rig: 'cryo' });
    d.invulnerable(true);
    d.game.enemies.reset();
    d.setInput({ x: 0, y: 0, fire: false, angle: 0, autoAim: false });
    d.refresh();
    d.settlePresentation(120);
  });

  for (const weapon of ['pistol', 'rifle', 'shotgun', 'plasma', 'rocket']) {
    await page.evaluate(w => {
      const d = window.__containmentDebug;
      d.setInput({ fire: false, angle: 0, autoAim: false });
      d.game.switchWeapon(w);
      d.step(500);
      d.game.enemies.reset();
      d.game.bullets.length = 0;
      d.renderer.effects.clear();
      d.refresh();
      d.settlePresentation(40);
    }, weapon);

    for (const phase of ['calm', 'fire']) {
      const receipt = await page.evaluate(ph => {
        const d = window.__containmentDebug;
        const before = d.game.stats.shotsFired;
        if (ph === 'fire') {
          d.setInput({ fire: true, angle: 0, autoAim: false });
          d.step(1000 / 60);
        }
        d.refresh();
        return {
          weapon: d.game.combat.snapshot.weaponId,
          shotsBefore: before,
          shotsAfter: d.game.stats.shotsFired,
          status: d.game.status,
        };
      }, phase);
      const file = `1920-${weapon}-${phase}.png`;
      await page.screenshot({ path: resolve(out, file) });
      report.shots.push({ width: 1920, height: 1080, weapon, phase, file, ...receipt });
    }
  }
  await context.close();
} catch (e) {
  report.errors.push(String(e));
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.close();
  await writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2));
}
console.log(`Captured ${report.shots.length} shots, ${report.errors.length} errors`);
