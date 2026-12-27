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
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, offline: true });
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
      await wait(100);
      const { a, b } = await p.evaluate(() => {
        const ring = document.querySelector('#flickRing');
        const end = ring.parentElement.querySelector('polyline').points;
        return {
          a: [+ring.getAttribute('cx'), +ring.getAttribute('cy')],
          b: [end[end.length - 1].x, end[end.length - 1].y],
        };
      });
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
  // Respond to the same projected grip state as the rider.
  for (let i = 0; i < 5; i++) {
    await p.evaluate(
      () =>
        new Promise((r) => {
          const e = document.getElementById('play'),
            s = document.getElementById('onGrip');
          e.click();
          function frame() {
            if (s.dataset.ready === 'true') {
              e.click();
              r();
            } else requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
        }),
    );
    await p.waitForFunction(() => document.getElementById('seek').value === '1240', {}, { timeout: 3800 });
    console.log('land', i, await p.locator('#goal').textContent(), await p.locator('#points').textContent());
    assert.match(await p.locator('#phase').textContent(), /Perfect|Clean/);
  }
  await p.screenshot({ path: 'win.jpg', quality: 89 });
  await key('Space');
  await p.waitForFunction(() => document.getElementById('seek').value === '1240', {}, { timeout: 4500 });
  assert.equal(await p.locator('#phase').textContent(), 'Too late');
  await choose('practice');
  await key('1');
  await key('ArrowRight');
  assert.equal(await p.locator('#seek').inputValue(), '8');
  await key('ArrowLeft');
  assert.equal(await p.locator('#seek').inputValue(), '0');
  await key('3');
  await key('x');
  await key('g');
  await p.setViewportSize({ width: 390, height: 844 });
  await wait(300);
  await p.screenshot({ path: 'mobile-guide.jpg', quality: 90 });
  await key('g');
  await key('x');
  await key('1');
  for (let [width, height] of [
    [320, 640],
    [375, 812],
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
