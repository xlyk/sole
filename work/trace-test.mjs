import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
process.chdir(new URL('.', import.meta.url).pathname);
const b = await chromium.launch({ channel: 'chrome', headless: true });
const nollie = process.argv.includes('--nollie');
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 850 }, offline: true, isMobile: true, hasTouch: true });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const key = (k) => p.keyboard.press(k),
    wait = (t) => p.waitForTimeout(t);
  const errors = [];
  p.on('pageerror', (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  await p.goto(new URL('../outputs/SOLE.html', import.meta.url).href);
  await p.waitForSelector('#load', { state: 'hidden', timeout: 14000 });
  await p.click('#modeMenu #practice');
  await p.waitForSelector('#modeMenu', { state: 'hidden' });
  await p.click('#settings');
  if (nollie) {
    await p.setViewportSize({ width: 812, height: 375 });
    await p.click('#nollie');
  }
  await p.click('#settingsPanel #drawFoot');
  await p.click('#settingsDone');
  await p.waitForSelector('#settingsPanel', { state: 'hidden' });
  await p.waitForSelector('#paths polyline');
  const pic = (n) => p.screenshot({ path: (nollie ? 'trace-nollie-' : 'trace-') + n + '.jpg', quality: 94 });
  for (let n = 0; n < 2; n++) {
    if (n) await key('x');
    for (let j = 1; j <= 8; j++) {
      for (const foot of [3,6].includes(j) ? ['back','front'] : ['auto']) {
        if (foot === 'front') await p.tap('#traceFoot');
        else await key(String(j));
        await wait(95);
        if (foot !== 'auto') {
          assert.ok(await p.locator('#traceFoot').isVisible());
          assert.match(await p.locator('#traceVerb').textContent(), foot === 'front' ? /Flick/ : /Scoop/);
          assert.ok(await p.locator('#paths g[opacity] circle').count());
        }
        const move = async (init) => {
          let pts = await p.evaluate(() =>
            [...document.querySelectorAll('#paths polyline')]
              .at(-1)
              ?.getAttribute('points')
              .split(' ')
              .map((q) => q.split(',').map(Number)),
          );
          if (!pts) return;
          if (init) {
            assert.equal(await p.evaluate(([x,y]) => document.elementFromPoint(x,y)?.id, pts[0]), 'ride',
              'Trace start is covered for guide ' + j + ' ' + foot);
            await p.mouse.move(...pts[0]);
            await p.mouse.down();
          }
          await p.evaluate((points) => {
            for (const [clientX, clientY] of points)
              document
                .querySelector('#ride')
                .dispatchEvent(new PointerEvent('pointermove', { clientX, clientY }));
          }, pts);
          await wait(90);
        };
        if (!n && [1, 2, 3, 8].includes(j)) await pic(j + 'A');
        await move(true);
        if (!n && [1, 2, 3].includes(j)) await pic(j + 'B');
        await move(false);
        await p.mouse.up();
        await wait(80);
        assert.equal(await p.locator('#traceVerb').textContent(), 'Trace complete');
        console.log(
          n,
          j, foot,
          await p.locator('#traceVerb').textContent(),
          await p.locator('#tracePrompt').textContent(),
          await p.locator('#angleData').textContent(),
        );
      }
    }
  }
  await key('3');
  await p.setViewportSize({ width: 844, height: 390 });
  await wait(270);
  await pic('phone');
  await p.setViewportSize({ width: 1440, height: 900 });
  await wait(70);
  await p.click('#changeMode');
  await p.click('#modeMenu #street');
  await p.waitForSelector('#launch');
  await pic('ready');
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
