import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, offline: true, isMobile: true, hasTouch: true });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const errors = [];
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(new URL('../outputs/SOLE.html', import.meta.url).href);
  await p.waitForSelector('#load', { state: 'hidden', timeout: 18000 });
  const wait = (n) => p.waitForTimeout(n),
    key = (k) => p.keyboard.press(k);
  async function choose(mode, initial = false) {
    if (!initial) await p.click('#changeMode');
    await p.click('#modeMenu #' + mode);
    await p.waitForSelector('#modeMenu', { state: 'hidden' });
  }
  async function settings(selector) {
    await p.click('#settings');
    await p.click('#settingsPanel ' + selector);
    await p.click('#settingsDone');
    await p.waitForSelector('#settingsPanel', { state: 'hidden' });
  }
  await choose('practice', true);
  await settings('#guides');
  for (let stance = 0; stance < 2; stance++) {
    if (stance) await key('x');
    for (let n = 1; n <= 8; n++) {
      await key('' + n);
      // Wait for a newly drawn guide, including on software-rendered frames.
      const previous = await p.evaluateHandle(() => document.querySelector('#flickRing'));
      const guide = await p.waitForFunction((old) => {
        const ring = document.querySelector('#flickRing');
        if (!ring || ring === old) return false;
        const end = ring.parentElement.querySelector('polyline').points;
        return {
          a: [+ring.getAttribute('cx'), +ring.getAttribute('cy')],
          b: [end[end.length - 1].x, end[end.length - 1].y],
        };
      }, previous, { timeout: 5000 });
      const { a, b } = await guide.jsonValue();
      await previous.dispose();
      await guide.dispose();
      console.log(stance, n, a.map(Math.round), b.map(Math.round));
      if (!stance && n <= 3) await p.screenshot({ path: 'gesture-' + n + '.jpg', quality: 88 });
      await p.mouse.move(...a);
      await p.mouse.down();
      await p.mouse.move(...b, { steps: 5 });
      await p.mouse.up();
      await wait(130);
      assert.equal(await p.locator('#play span').textContent(), 'Pause');
      await key('Escape');
    }
  }
  console.log('swipe OK');
  await settings('#guides');
  await key('x');
  await key('1');
  await choose('challenge');
  await settings('#rates button:last-child');
  assert.equal(await p.locator('#rates button.active').textContent(), '1×');
  // A keyboard on a tablet must not substitute for either thumb.
  await p.waitForSelector('#thumbPads:not([hidden])');
  await key('Space');
  await wait(160);
  assert.equal(await p.locator('#seek').inputValue(), '0');
  await choose('practice');
  await key('1');
  await key('ArrowRight');
  assert.equal(await p.locator('#seek').inputValue(), '8');
  await key('ArrowLeft');
  assert.equal(await p.locator('#seek').inputValue(), '0');
  await key('3');
  await key('x');
  await key('g');
  await p.setViewportSize({ width: 844, height: 390 });
  await wait(300);
  await p.screenshot({ path: 'mobile-guide.jpg', quality: 90 });
  await key('g');
  await key('x');
  await key('1');
  for (let [width, height] of [
    [568, 320],
    [812, 375],
    [640, 360],
    [790, 600],
    [1024, 680],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await wait(110);
    console.log(
      'labels',
      width,
      await p.evaluate(() => {
        let prev = null;
        return Array.from(document.querySelectorAll('#labels button')).map((el) => {
          const r = el.getBoundingClientRect();
          const info = prev ? r.left - prev.right : r.left;
          prev = r;
          return Math.round(info);
        });
      }),
    );
  }
  await wait(500);
  const fps = await p.evaluate(
    () =>
      new Promise((r) => {
        const a = performance.now();
        let count = 0;
        let tick = () => {
          if (++count === 100) r(Math.round((count * 1000) / (performance.now() - a)));
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  console.log('fps', fps);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
