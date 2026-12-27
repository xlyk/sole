import { chromium } from 'playwright-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, offline: true, isMobile: true, hasTouch: true });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const error = [];
  p.on('console', (m) => {
    if (m.type() === 'error') error.push(m.text().slice(0, 400));
  });
  p.on('pageerror', (e) => {
    console.error(e);
    error.push(e.message);
  });
  const key = (k) => p.keyboard.press(k),
    wait = (n) => p.waitForTimeout(n),
    pic = async (name) => {
      await wait(250);
      await p.screenshot({ path: name + '.jpg', type: 'jpeg', quality: 95 });
    };
  async function enterPractice() {
    await p.waitForSelector('#load', { state: 'hidden', timeout: 24000 });
    await p.click('#modeMenu #practice');
    await p.waitForSelector('#modeMenu', { state: 'hidden' });
    await p.waitForSelector('#graphics');
  }
  const snap = async (name) => {
    const down = p.waitForEvent('download', { timeout: 18000 });
    await key('p');
    await (await down).saveAs(name + '.png');
    const data = fs.readFileSync(name + '.png');
    console.log(name, data.readUInt32BE(16), data.readUInt32BE(20), data.length);
    assert.equal(data.readUInt32BE(16), 3840);
    assert.equal(data.readUInt32BE(20), 2400);
    assert.ok(data.length > 1000000);
  };
  await p.goto(new URL('../outputs/SOLE.html', import.meta.url).href);
  await enterPractice();
  await pic('after-hud');
  await p.click('#graphics');
  await pic('after-menu');
  await p.click('#detail button:nth-child(2)');
  await key('Escape');
  await key('h');
  await pic('after');
  await key('h');
  await p.click('#graphics');
  for (let n = 1; n <= 4; n++) await p.click('#prints button:nth-child(' + n + ')');
  await p.click('#skies button:nth-child(4)');
  await key('Escape');
  await key('h');
  await key('v');
  await wait(750);
  await pic('after-rain');
  await key('v');
  await wait(770);
  await key('h');
  await p.click('#graphics');
  await p.click('#prints button:nth-child(2)');
  await p.click('#skies button:nth-child(1)');
  await key('Escape');
  await key('h');
  await snap('v2-shoes');
  await key('v');
  await wait(790);
  await pic('after-harbor');
  await snap('v2-harbor');
  await key('b');
  await wait(450);
  await pic('after-dayharbor');
  await key('b');
  await wait(450);
  await pic('after-blueharbor');
  await key('v');
  await wait(800);
  await pic('after-blue');
  await key('h');
  await p.click('#graphics');
  await p.click('#skies button:nth-child(2)');
  await p.click('#detail button:nth-child(3)');
  await key('Escape');
  await pic('after-fast');
  await p.click('#graphics');
  await p.click('#detail button:nth-child(1)');
  await key('Escape');
  await key('3');
  await p.press('body', 'ArrowRight');
  await p.click('#labels button:nth-child(5)');
  await pic('after-flight');
  await snap('v2-tre');
  await key('b');
  await key('b');
  await key('b');
  await key('1');
  await p.press('body', 'ArrowRight');
  await p.click('#labels button:nth-child(5)');
  await pic('after-sole');
  await snap('v2-flip');
  await key('b');
  await key('Escape');
  await p.reload();
  await enterPractice();
  assert.equal(await p.locator('#skies .active').textContent(), 'Daylight');
  for (const width of [1024, 844, 815, 731, 667, 640, 568]) {
    await p.setViewportSize({ width, height: width >= 1024 ? 768 : width >= 800 ? 390 : 320 });
    await wait(80);
    console.log(
      width,
      await p.evaluate(() => {
        const a = document.querySelector('#changeMode').getBoundingClientRect(),
          b = document.querySelector('.tools').getBoundingClientRect();
        return Math.round(b.left - a.right);
      }),
    );
    if (width === 844 || width === 640) {
      await p.click('#graphics');
      await pic('after-' + width);
      await key('Escape');
    }
  }
  console.log(error);
  assert.deepEqual(error, []);
} finally {
  await browser.close();
}
