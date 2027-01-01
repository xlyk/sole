// Run after building SOLE.html. Default: both phones, full gesture matrix and
// consecutive line. --quick: smoke test. --line or line: Watch and line only.
// --nollie: nose-pop setup, catches and calls in both stances. Add --fisheye for the rolling lens.
// Use actual Chrome touch contacts throughout, without game hooks or a fake clock.
import { flickSensitivity, sweepSensitivity } from './controls.config.js';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));

const fisheye = process.argv.includes('--fisheye');
const nollie = process.argv.includes('--nollie');
const lesson = process.argv.includes('--lesson');
const quick = process.argv.includes('--quick');
const onlyLine = process.argv.some((a) => ['line', '--line'].includes(a));
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const url = new URL('../outputs/SOLE.html', import.meta.url).href;
const failures = [];
const landed = /Perfect|Clean|Solid|Sketchy/i;

async function check(width, height, nativeStance) {
  const size = width + 'x' + height;
  const page = await browser.newPage({
    viewport: { width, height },
    screen: { width, height },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
    offline: true,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const errors = [];
  let label = 'initial';
  const capture = (name) =>
    page.screenshot({
      path: (nollie ? 'touch-nollie-' : 'touch-') + size + '-' + name.replaceAll(' ', '-') + '.jpg',
      quality: 92,
    });
  const text = async (selector) => (await page.locator(selector).textContent()).trim();
  const tap = (selector) => page.locator(selector).tap({ timeout: 4500 });
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  const waitUntil = (fn, arg, timeout = 8500) => page.waitForFunction(fn, arg, { timeout });
  const progress = (ms) => waitUntil((target) => +document.querySelector('#seek').value >= target, ms);
  const state = () =>
    page.evaluate(() => ({
      name: document.querySelector('#name')?.textContent,
      phase: document.querySelector('#phase')?.textContent,
      tip: document.querySelector('#tip')?.textContent,
      ms: +document.querySelector('#seek')?.value,
      mode: document.body.classList.contains('challenge') ? 'challenge' : 'practice',
      planted: document.querySelector('#onGrip')?.dataset.planted,
      ready: document.querySelector('#onGrip')?.dataset.ready === 'true',
      fingers: window.thumbLog?.active.size,
      events: window.thumbLog?.events.slice(-12),
      plants: window.thumbLog?.plants.slice(-12),
    }));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  function point(id, x, y) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y), 'Missing projected touch coordinates');
    assert.ok(x > 0 && x < width && y > 0 && y < height, 'Touch outside viewport ' + [x, y]);
    return { id, x, y, radiusX: 6, radiusY: 6, force: 0.62 };
  }
  const send = (type, touchPoints = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const down = (...points) => send('touchStart', points);
  const up = () => send('touchEnd');
  const move = (...points) => send('touchMove', points);
  const cancel = () => send('touchCancel');
  const pair = (tail, front, first) => (first === 'front' ? [front, tail] : [tail, front]);
  async function noGauge() {
    assert.ok(!(await page.locator('#timeline').isVisible()), 'Timeline must stay in Watch');
    assert.ok(!(await page.locator('#zone').isVisible()), 'Catch should use the projected grip');
  }
  async function padsFor(stance, name, wide = fisheye) {
    await waitUntil(
      (name) =>
        document.querySelector('#name').textContent.trim() === name &&
        +document.querySelector('#seek').value === 0 &&
        document.querySelector('#thumbPads:not([hidden])') &&
        ['scoopArrow', 'thumbArrow'].every((id) => {
          const a = document.getElementById(id);
          return a && !a.hasAttribute('hidden') && +a.getAttribute('x2') > 0;
        }),
      name,
    );
    await frame();
    await noGauge();
    const projected = await page.evaluate(() => {
      const xy = (id, x, y) => [x, y].map((attr) => Number(document.getElementById(id).getAttribute(attr)));
      const read = (role, arrow) => {
        const start = xy(role + 'Pad', 'cx', 'cy');
        const end = xy(arrow, 'x2', 'y2');
        const el = document.getElementById(arrow);
        return {
          start,
          end,
          mid: el.hasAttribute('data-mid-x') ? xy(arrow, 'data-mid-x', 'data-mid-y') : null,
          path: el.getAttribute('d'),
          hit: document.elementFromPoint(...start)?.id,
          visible: el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden',
        };
      };
      return [read('tail', 'scoopArrow'), read('front', 'thumbArrow')];
    });
    for (const pad of projected) {
      assert.equal(pad.hit, 'ride', 'Thumb pad blocked ' + JSON.stringify(pad));
      assert.ok(pad.visible, 'Both arrows must be visible in setup');
      assert.ok(
        Math.hypot(pad.end[0] - pad.start[0], pad.end[1] - pad.start[1]) > 10,
        'Missing movement cue',
      );
    }
    const [tail, front] = projected.map((p, i) => point(i + 1, ...p.start));
    const [snap, flick] = projected.map((p, i) => point(i + 1, ...p.end));
    const mid = projected[0].mid && point(1, ...projected[0].mid);
    assert.equal(!!mid, /shove-it|varial kickflip|tre flip/i.test(name), 'Only scoops should curve: ' + name);
    if (mid) {
      assert.match(projected[0].path, /[QC]/i, 'Scoop must visibly bend');
      const dx = snap.x - tail.x, dy = snap.y - tail.y;
      const bend = Math.abs(dx * (mid.y - tail.y) - dy * (mid.x - tail.x)) / Math.hypot(dx, dy);
      assert.ok(bend > 5, 'Scoop midpoint sits on the straight chord');
    }
    // The pad ids describe the pop and slide roles. The nose is the
    // popping end for Nollie, but the lead foot still catches in front.
    assert.equal(tail.x > front.x, (stance === 'Regular') !== name.startsWith('Nollie'), 'Pop end changed');
    if (wide) assert.ok(Math.abs(tail.x - front.x) > Math.abs(tail.y - front.y), 'Board must roll across the screen');
    return { tail, front, snap, flick, mid };
  }
  async function chooseMode(mode, initial = false) {
    if (!initial) await tap('#changeMode');
    const menu = page.locator('#modeMenu');
    await menu.waitFor({ state: 'visible' });
    for (const name of ['practice', 'street', 'challenge'])
      assert.ok(await menu.locator('#' + name).isVisible(), 'Missing mode ' + name);
    await tap('#' + mode);
    await menu.waitFor({ state: 'hidden' });
    assert.equal((await state()).mode, mode);
  }
  async function settingsChecks() {
    label = 'practice-settings';
    const panel = page.locator('#settingsPanel');
    const close = async () => {
      await tap('#settingsDone');
      await panel.waitFor({ state: 'hidden' });
    };
    for (const sel of ['#guides', '#drawFoot', '#rate', '#rates'])
      assert.equal(await page.locator(sel).isVisible(), false, sel + ' should stay off the HUD');
    await tap('#settings');
    const rate = panel.locator('#rates button.active');
    assert.equal(await rate.textContent(), '0.5×');
    await panel.locator('#rates button').last().tap();
    assert.equal(await rate.textContent(), '1×');
    await tap('#guides');
    await close();
    await page.locator('#paths #flickRing').waitFor();
    await tap('#settings');
    assert.equal(await rate.textContent(), '1×');
    await panel.locator('#rates button').filter({ hasText: /^0\.5×$/ }).tap();
    await tap('#drawFoot');
    await close();
    await page.locator('#trackInstructions').waitFor();
    await page.locator('#paths polyline').first().waitFor();
    await tap('#settings');
    assert.equal(await panel.locator('#guides').getAttribute('aria-pressed'), 'false');
    await tap('#drawFoot');
    await close();
    await page.locator('#thumbPads').waitFor();
    console.log('PASS', size, label);
  }
  async function setup(stance, mode, name) {
    const current = await state();
    if (current.mode === 'challenge') await chooseMode('practice');
    else if (current.ms !== 0) {
      await chooseMode('challenge');
      await chooseMode('practice');
    }
    if (!(await text('#stance')).includes(stance)) await tap('#stance');
    assert.ok((await text('#stance')).includes(stance), 'Expected ' + stance);
    if ((await text('#name')) !== name) {
      await tap('#choose');
      await page
        .locator('#trickList button')
        .filter({ hasText: new RegExp('^' + name + '(?:[0-9]|$)', 'i') })
        .first()
        .tap({ timeout: 4500 });
    }
    if (mode === 'challenge') await chooseMode('challenge');
    if (mode === 'challenge')
      assert.ok(!(await page.locator('#play').isVisible()), 'Desktop pop button visible');
    else assert.match(await text('#play'), /Watch/i);
    return padsFor(stance, name);
  }
  async function pressPair({ tail, front }, first) {
    const order = pair(tail, front, first);
    await down(order[0]);
    await page.waitForTimeout(55);
    await down(...order);
    await page.waitForTimeout(195);
    const current = await state();
    assert.equal(current.fingers, 2, 'Both trusted touch pointers must reach #ride');
    assert.ok(current.ms < 290, 'Two motionless fingers launched the trick');
  }
  async function idle(message) {
    // Incomplete strokes unload over multiple rendered frames. Keep watching
    // for an invalid launch while allowing slower devices to settle.
    await page.waitForTimeout(265);
    await waitUntil(() => {
      const time = +document.querySelector('#seek').value;
      return time === 0 || time > 362;
    }, null, 1600);
    const current = await state();
    assert.equal(current.ms, 0, message);
    assert.equal(current.fingers, 0, 'Leaked contact after release or cancellation');
    assert.equal(await page.locator('body.live').count(), 0, 'Stuck in live mode after rejected input');
    assert.doesNotMatch(current.phase, landed);
  }
  async function rejectInvalid(stance, mode) {
    await setup(stance, mode, 'Kickflip');
    const cases = quick
      ? ['still', 'static-rear', 'cancel']
      : [
          'tail-only',
          'front-only',
          'still',
          'static-rear',
          'static-front',
          'old-slide',
          'old-snap',
          'wrong-way',
          'cancel',
        ];
    for (const test of cases) {
      label = [stance, mode, test].join('-');
      const p = await padsFor(stance, 'Kickflip');
      if (test === 'tail-only' || test === 'front-only') {
        const rear = test === 'tail-only';
        await down(rear ? p.tail : p.front);
        await move(rear ? p.snap : p.flick);
        await up();
      } else {
        await pressPair(p, 'tail');
        if (test === 'static-rear') await move(p.tail, p.flick);
        if (test === 'wrong-way')
          await move(point(1, 2 * p.tail.x - p.snap.x, 2 * p.tail.y - p.snap.y), p.flick);
        if (test === 'old-slide') {
          await move(p.tail, p.flick);
          await page.waitForTimeout(350);
          await move(p.snap, p.flick);
        }
        if (test === 'old-snap') {
          await move(p.snap, p.front);
          await page.waitForTimeout(740);
          await move(p.snap, p.flick);
        }
        if (test === 'static-front' || test === 'cancel') await move(p.snap, p.front);
        if (test === 'cancel') await cancel();
        else await up();
      }
      await idle('Invalid launch accepted: ' + test);
      if (test === 'cancel') {
        // A cancelled snap must not be reusable by the next front swipe.
        const next = await padsFor(stance, 'Kickflip');
        await down(next.front);
        await move(next.flick);
        await up();
        await idle('Cancelled tail snap remained armed');
      }
      console.log('PASS', size, label);
    }
  }
  async function launch(p, first, name, shots, hold) {
    await pressPair(p, first);
    if (p.mid) await move(...pair(p.mid, p.front, first));
    await move(...pair(p.snap, p.front, first));
    await frame();
    if (shots) await page.waitForTimeout(125);
    const loading = await state();
    const loaded = loading.ms;
    if (loading.mode === 'challenge') {
      assert.ok(await page.locator('#rideCue #name').isVisible(), 'Trick call lost on first touch');
    }
    assert.ok(
      loaded > (shots ? 345 : 226) && loaded <= 362,
      'The pop stroke should rock the deck without taking off: ' + loaded,
    );
    if (shots) await capture('snap');
    // Keep the pop contact at the tip of its own projected arrow.
    await move(...pair(p.snap, p.flick, first));
    await progress(420);
    const current = await state();
    assert.equal(current.fingers, 2, 'Expected a launch before either finger lifted');
    assert.equal(current.name, name);
    if (current.mode === 'challenge') {
      assert.ok(await page.locator('#rideCue #name').isVisible(), 'Trick call lost during flight');
    }
    assert.doesNotMatch(current.phase, /Perfect|Clean|Solid|Sketchy|Too early|Too late/i);
    if (!hold) await up();
    if (shots) {
      await progress(490);
      await capture('airborne');
    }
    await noGauge();
  }
  let targetPass = null;
  async function targets() {
    // Return the two positions directly on the first matching frame so
    // retrieving a remote handle doesn't delay the first touchdown.
    const snapshotData = await page.evaluate(async (want) => {
      const signal = document.querySelector('#onGrip');
      const deadline = performance.now() + 4200;
      while (signal.dataset.ready !== 'true' ||
             (want && (+signal.dataset.spin !== want[0] || +signal.dataset.roll !== want[1]))) {
        if (performance.now() > deadline) throw new Error('Timed out waiting for the requested catch');
        await new Promise(requestAnimationFrame);
      }
      const circle = (id) => {
        const pad = document.getElementById(id);
        if (!pad || !pad.hasAttribute('cx') || !pad.hasAttribute('cy')) return null;
        const x = +pad.getAttribute('cx'),
          y = +pad.getAttribute('cy');
        return [x, y, document.elementFromPoint(x, y)?.id];
      };
      const front = circle('frontCatchPad'),
        back = circle('tailCatchPad');
      if (!front || !back) throw new Error('Missing catch targets');
      window.thumbLog.plants.length = 0;
      const regular = document.querySelector('#stance').textContent.includes('Regular');
      return { front, back, regular, planted: signal.dataset.planted, fingers: window.thumbLog.active.size };
    }, targetPass);
    const { front, back } = snapshotData;
    assert.equal(front[0] < back[0], snapshotData.regular,
      'The front catch must stay under the lead foot after a flip or spin');
    assert.equal(front[2], 'ride', 'Blocked front catch target');
    assert.equal(back[2], 'ride', 'Blocked rear catch target');
    assert.ok(Math.hypot(front[0] - back[0], front[1] - back[1]) > 42, 'Catch pads overlap');
    assert.equal(snapshotData.planted, 'none', 'Board caught before any fresh touchdown');
    return {
      front: point(3, front[0], front[1]),
      back: point(4, back[0], back[1]),
      fingers: snapshotData.fingers,
    };
  }
  async function catchBoard(kind, first, setupPads) {
    if (kind === 'early') {
      assert.equal((await state()).ready, false);
      await down(point(3, width / 2, height / 2));
      await up();
      return;
    }
    const targetsNow = await targets();
    const a = targetsNow[first],
      b = targetsNow[first === 'front' ? 'back' : 'front'];
    if (setupPads && kind === 'landed' && targetPass?.[0] === 2) {
      // A full spin is still turning when the grip first lights up. Aim
      // for the returning setup angle instead of chasing a stale bolt.
      const dx = setupPads.tail.x - setupPads.front.x;
      const dy = setupPads.tail.y - setupPads.front.y;
      const span = Math.hypot(a.x - b.x, a.y - b.y);
      const side = Math.sign((a.x - b.x) * dx + (a.y - b.y) * dy);
      const scale = side * span / Math.hypot(dx, dy);
      a.x = (a.x + b.x + dx * scale) / 2;
      a.y = (a.y + b.y + dy * scale) / 2;
    }
    assert.equal(targetsNow.fingers, kind === 'held' ? 2 : 0);
    if (kind === 'late') {
      await capture('catch');
    } else if (kind === 'held') {
      // Original contacts remain active, even if dragged over the bolts.
      await move(
        point(1, targetsNow.back.x, targetsNow.back.y),
        point(2, targetsNow.front.x, targetsNow.front.y),
      );
    } else if (kind === 'offboard') {
      const outside = point(3, width * 0.07, height * 0.37);
      assert.equal(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, outside), 'ride');
      await down(outside);
      await up();
      assert.equal((await state()).planted, 'none');
    } else {
      // Read the free truck on the first planted frame. Extra browser round
      // trips here can outlast the two-thumb overlap on a slower machine.
      const firstPlant = page.evaluate(async (side) => {
        const grip = document.querySelector('#onGrip');
        const deadline = performance.now() + 1200;
        while (grip.dataset.planted !== side) {
          if (performance.now() > deadline) throw new Error('Timed out waiting for the first thumb');
          await new Promise(requestAnimationFrame);
        }
        const pad = document.getElementById(side === 'front' ? 'tailCatchPad' : 'frontCatchPad');
        return {
          fingers: window.thumbLog.active.size,
          phase: document.querySelector('#phase').textContent,
          xy: [+pad.getAttribute('cx'), +pad.getAttribute('cy')],
        };
      }, first);
      const [partial] = await Promise.all([firstPlant, down(a)]);
      assert.equal(partial.fingers, 1);
      assert.doesNotMatch(partial.phase, landed, 'One thumb completed the catch');
      if (kind === 'landed') {
        await down(a, point(b.id, ...partial.xy));
        await waitUntil(
          () =>
            window.thumbLog.plants.includes('both') ||
            document.querySelector('#onGrip').dataset.planted === 'both',
          null,
          1800,
        );
        assert.equal((await state()).fingers, 2);
        await up();
      } else if (kind === 'same-side') {
        await down(a, point(b.id, a.x + 9, a.y + 5));
        const same = await state();
        assert.equal(same.fingers, 2);
        assert.notEqual(same.planted, 'both', 'Same-side contacts claimed both bolts');
        assert.doesNotMatch(same.phase, landed);
      } else if (kind === 'drift') {
        const away = point(a.id, width * 0.3, height * 0.22);
        await move(away);
        await waitUntil(() => document.querySelector('#onGrip').dataset.planted === 'none', null, 1200);
        await down(away, b);
      } else if (kind === 'nonoverlap') {
        await up();
        await down(b);
        assert.doesNotMatch((await state()).phase, landed, 'Separated taps completed a catch');
      } else if (kind === 'cancel-catch') {
        await cancel();
        await down(b);
      } else {
        assert.equal(kind, 'partial');
        await page.waitForTimeout(90);
        await capture('one-planted');
      }
    }
    if (kind !== 'landed') {
      await progress(930);
      const miss = await state();
      if (miss.fingers) await up();
      assert.ok(!miss.plants.includes('both'), 'Invalid catch planted both feet: ' + kind);
    }
  }
  async function attempt(stance, mode, name, first, kind = 'landed', lineIndex = 0) {
    label = [stance, mode, name, first, kind].join('-');
    const p = lineIndex > 1 ? await padsFor(stance, name) : await setup(stance, mode, name);
    const shots = kind === 'landed' && stance === nativeStance &&
      ((name === 'Kickflip' && mode === 'challenge') || name === 'Nollie tre flip');
    if (shots) await capture('setup');
    if (lineIndex) await capture(name + '-pads');
    const base = name.replace(/^Nollie /, '');
    targetPass = { 'double kickflip': [0, 2], '360 shove-it': [2, 0], 'tre flip': [2, 1] }[base.toLowerCase()] || null;
    await launch(p, first, name, shots, kind === 'held');
    await catchBoard(kind, first === 'tail' ? 'front' : 'back', p);
    const expected = {
      landed: /Perfect|Clean/i, early: /Too early/, late: /Too late/, held: /Lift both/,
      'same-side': /Same half/, partial: /One thumb/, drift: /Slipped off/,
      nonoverlap: /Separate taps/, 'cancel-catch': /Interrupted/, offboard: /Off board/,
    }[kind];
    await progress(960);
    const final = await state();
    assert.match(final.phase, expected);
    assert.equal(final.fingers, 0);
    if (kind === 'landed' && name.startsWith('Nollie')) {
      assert.equal(final.name, name);
      assert.ok(final.phase.startsWith(name + ' · '), 'Recognized the wrong nose-pop trick: ' + final.phase);
    }
    if (shots) await capture('landed');
    if (kind !== 'landed') await capture('missed-' + kind);
    if (lineIndex) await capture(name + '-landed');
    await progress(1240);
    if (lineIndex) {
      const goal = lineIndex === 5 ? 'Line complete' : lineIndex + ' of 5 landed';
      await waitUntil((goal) => document.querySelector('#goal').textContent === goal, goal, 1200);
    }
    if (kind === 'cancel-catch') {
      await padsFor(stance, name);
      assert.match((await state()).phase, /Interrupted/);
      assert.equal(await page.locator('#fivePanel').isVisible(), false);
    } else if (mode === 'challenge' && kind !== 'landed') {
      const cue = await text('#tip');
      await page.locator('#fivePanel').waitFor({timeout: 3000});
      assert.equal(await text('#fiveHint'), cue);
      await tap('#fiveRetry');
    }
    console.log('PASS', size, label, final.phase, lineIndex ? 'line ' + lineIndex : '');
  }
  // Sample in projected truck coordinates, including lateral and
  // lengthwise hits outside the bolt guides. Never feed the game a grade.
  async function placementChecks() {
    let center, tips;
    for (const [kind, u, v, rating] of [
      ['center', 1, 0, /Perfect/],
      ['inside', 0.43, 0, /Solid|Sketchy/],
      ['pockets', 1.85, 0, /Sketchy/],
      ['rail', 1, 0.455, /Solid|Sketchy/],
      ['off-side', 1, 0.93, /Off board/],
    ]) {
      label = nativeStance + '-' + kind;
      const pads = await setup(nativeStance, 'challenge', 'Kickflip');
      await launch(pads, 'tail', 'Kickflip', false, false);
      await progress(790);
      const { front, back } = await targets();
      const dx = (front.x - back.x) / 2,
        dy = (front.y - back.y) / 2;
      const deltaX = (u - 1) * dx - v * dy,
        deltaY = (u - 1) * dy + v * dx;
      if (kind !== 'center') assert.ok(Math.hypot(deltaX, deltaY) > 19);
      await down(point(3, front.x + deltaX, front.y + deltaY), point(4, back.x - deltaX, back.y - deltaY));
      await frame();
      await up();
      await progress(963);
      const { phase } = await state();
      assert.match(phase, rating);
      const score = parseInt(await text('#points'), 10);
      if (kind === 'center') center = score;
      if (kind === 'pockets') tips = score;
      if (kind === 'off-side') assert.equal(score, 0);
      else assert.ok(score > 0 && (kind === 'center' || score < center));
      console.log('PASS', size, label, phase);
      await progress(1240);
    }
    assert.ok(center > tips && tips > 0);
  }
  async function lessonChecks() {
    label = 'first-ollie';
    if (nativeStance === 'Goofy') await tap('#stance');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => {
      window.buzzes = [];
      navigator.vibrate = ms => { window.buzzes.push(ms); return true; };
    });
    await tap('#lesson');
    await tap('#lesson');
    await freePads();
    assert.equal(await page.locator('#lesson').isVisible(), false);
    await tap('#settings');
    await tap('#audioSetting');
    await tap('#haptics');
    await tap('#learnOllie');
    await capture('lesson');
    let pads = await padsFor(nativeStance, 'Ollie');
    // An imperfect snap must still trigger the guided pause on an ollie.
    const dx = pads.front.x - pads.tail.x, dy = pads.front.y - pads.tail.y;
    const offset = (nativeStance === 'Regular' ? 9 : -9) / Math.hypot(dx,dy);
    pads.snap.x += dy * offset;
    pads.snap.y -= dx * offset;
    await launch(pads, 'tail', 'Ollie', false, true);
    await targets();
    assert.match((await state()).phase, /Lift both/);
    await up();
    const held = (await state()).ms;
    await page.waitForTimeout(1100);
    assert.equal((await state()).ms, held);
    assert.match((await state()).phase, /Catch/);
    await capture('lesson-pause');
    await catchBoard('landed', 'front');
    await progress(966);
    assert.equal((await state()).phase, 'Guided');
    assert.equal(await page.locator('#impact').isVisible(), true);
    assert.equal(await page.locator('#impact').evaluate(el => getComputedStyle(el).animationName), 'none');
    assert.deepEqual(await page.evaluate(() => window.buzzes), []);
    pads = await padsFor(nativeStance, 'Ollie');
    assert.match((await state()).phase, /Your ollie/);
    assert.equal(await page.locator('#impact').isVisible(), false);
    await launch(pads, 'front', 'Ollie', false, false);
    await catchBoard('partial', 'front');
    pads = await padsFor(nativeStance, 'Ollie');
    assert.match((await state()).phase, /One thumb/);
    assert.match(await text('#tip'), /tail half/);
    await launch(pads, 'front', 'Ollie', false, false);
    await catchBoard('landed', 'back');
    pads = await padsFor(nativeStance, 'Kickflip');
    assert.match((await state()).phase, /Kickflip/);
    assert.deepEqual(await page.evaluate(() => window.buzzes), [16]);
    await launch(pads, 'front', 'Kickflip', false, false);
    await catchBoard('landed', 'back');
    await freePads();
    assert.deepEqual(await page.evaluate(() => window.buzzes), [16,16]);
    assert.equal(await page.locator('body.lesson').count(), 0);
    await tap('#play');
    await waitUntil(() => document.querySelector('#cueBack').style.opacity > 0);
    await waitUntil(() => document.querySelector('#cueFront').style.opacity > 0);
    await progress(1000);
    assert.deepEqual(await page.evaluate(() => window.buzzes), [16,16]);
    await tap('#rideAgain');
    console.log('PASS', size, label, held, 'ms freeze, unassisted retry, transfer, muted demo and haptics');
  }
  async function freePads() {
    await waitUntil(() => document.querySelector('#name').textContent === 'Free skate' &&
      +document.querySelector('#seek').value === 0 && document.querySelector('#thumbPads:not([hidden])') &&
      ['scoopArrow','thumbArrow'].every(id => document.getElementById(id).hasAttribute('hidden')));
    await frame();
    await noGauge();
    const positions = await page.evaluate(() => ['tailPad','frontPad'].map(id =>
      ['cx','cy'].map(attr => +document.getElementById(id).getAttribute(attr))));
    return positions.map((xy, i) => point(i + 1, ...xy));
  }
  async function freeChecks() {
    const goofy = nativeStance === 'Goofy';
    if (!(await text('#stance')).includes(nativeStance)) await tap('#stance');
    await freePads();
    label = 'swipe-preview';
    const hintActive = () => page.locator('#showSwipes').getAttribute('aria-pressed');
    if (await hintActive() === 'true') await tap('#showSwipes');
    await tap('#showSwipes');
    await waitUntil(() => document.querySelector('#swipeDemo:not([hidden])') &&
      document.querySelector('#previewScoop').dataset.midX && document.querySelector('#frontMark text').textContent === 'FLICK');
    // Take both strokes directly from the hint, including the bend of
    // the scoop. The very first real contact must clear the overlay.
    const [tail, front] = await freePads();
    const [mid, end, flick] = await page.evaluate(() => {
      const read = (id, x, y) => [x,y].map(k => +document.getElementById(id).getAttribute(k));
      return [read('previewScoop','data-mid-x','data-mid-y'), read('previewScoop','x2','y2'),
        read('previewFlick','x2','y2')];
    });
    await down(tail, front);
    assert.equal(await hintActive(), 'false');
    assert.equal(await page.locator('#swipeDemo').isVisible(), false);
    // Send the two halves of the simultaneous stroke in one burst. A
    // browser round trip between them can outlast the end of the pop.
    await Promise.all([
      move(point(1, ...mid), point(2, (front.x + flick[0]) / 2, (front.y + flick[1]) / 2)),
      move(point(1, ...end), point(2, ...flick)),
    ]);
    await up();
    targetPass = [1,1];
    await catchBoard('landed', 'front');
    await progress(980);
    assert.equal(await text('#name'), 'Varial kickflip');
    assert.match(await text('#phase'), /Perfect|Clean/);
    console.log('PASS', size, label, 'flick and scoop together, caught varial kickflip');
    await freePads();
    await capture('free');
    const first = goofy ? 'front' : 'tail';
    // Use only the two neutral contact positions. No tutorial arrow or trick ID.
    for (const [scoop, flick, spin, roll, expected] of [
      [1, 1.34, 1, 1, 'Varial kickflip'],
      [0, 1.86, 0, 1, 'Kickflip'], [0, 1.86, 0, 2, 'Double kickflip'],
      [-0.55, 1, -1, 1, 'Hardflip'], [0.55, -1, 1, -1, 'Inward heelflip'],
      [-1.50, -1.16, -2, -1, 'Laser flip'], [0, -1.86, 0, -2, 'Double heelflip'],
      [2.12, 1.16, 3, 1, 'BS 540 flip'], [0, 2.48, 0, 3, 'Triple kickflip'],
      [0, 0.64, 0, 0, 'Under-rotated'],
    ]) {
      label = 'free-' + expected;
      const [tail, front] = await freePads();
      assert.equal(tail.x < front.x, goofy);
      const dx = front.x - tail.x, dy = front.y - tail.y;
      const distance = Math.hypot(dx, dy);
      const unit = Math.min(85, Math.max(48, distance * 0.786 / 0.444 * 0.21));
      const stroke = (pad, x, y, strength) => {
        const k = strength * unit / distance / Math.hypot(x, y);
        if (goofy) y *= -1;
        const travelY = k * (x * dy - y * dx);
        // At 50 sensitivity a double heel or 540 can run out of room.
        // Start on the opposite edge of the pad and keep the full stroke.
        const end = pad.y + travelY;
        const shift = Math.max(8, Math.min(height - 8, end)) - end;
        assert.ok(Math.abs(shift) <= 39, 'Swipe must start within the thumb pad');
        pad.y += shift;
        return point(pad.id, pad.x + k * (x * dx + y * dy), pad.y + travelY);
      };
      const snap = scoop ? stroke(tail, 0, scoop, Math.abs(scoop) * 0.67 / sweepSensitivity) : stroke(tail, -1, 0.38, 0.83);
      const edge = stroke(front, 1, Math.sign(flick) * 0.92, Math.abs(flick) * 0.72 / flickSensitivity);
      // Pull out toward the end of the board before bringing the
      // thumb across the heel or toe side. The chord alone cannot pop.
      const outward = 0.38 * Math.hypot(snap.x - tail.x, snap.y - tail.y) / distance;
      const mid = scoop && point(1, (tail.x + snap.x) / 2 - outward * dx, (tail.y + snap.y) / 2 - outward * dy);
      if (expected === 'Varial kickflip') {
        await pressPair({tail, front}, first);
        await move(...pair(snap, edge, first));
        await up();
        await idle('A straight lateral swipe launched without a scoop');
      }
      await launch({tail, front, snap, flick:edge, mid}, first, 'Free skate', false, false);
      if (expected === 'Under-rotated') {
        await progress(980);
        assert.match(await text('#phase'), /Under-rotated/);
        assert.match(await text('#tip'), /0\.\d+ kickflip/);
        assert.equal(await text('#name'), 'Free skate');
      } else {
        if (expected === 'Double kickflip') {
          // Check the first turn, lift without securing, then catch the second.
          targetPass = [0,1];
          const check = await targets();
          await down(check.back);
          await waitUntil(() => document.querySelector('#onGrip').dataset.planted === 'back', null, 1200);
          await up();
        }
        targetPass = [spin,roll];
        await catchBoard('landed', 'front');
        await progress(980);
        assert.equal(await text('#name'), expected);
        assert.equal(await text('#impact small'), expected);
        assert.match(await text('#phase'), /Perfect|Clean/);
        if (expected === 'Hardflip') await capture('free-result');
      }
      console.log('PASS', size, label, await text('#phase'), await text('#tip'));
    }
    // A correct launch does not grant the call before the board is caught.
    label = 'challenge-single-on-double';
    const guided = await setup(nativeStance, 'challenge', 'Double kickflip');
    await launch(guided, first, 'Double kickflip', false, false);
    targetPass = [0,1];
    await catchBoard('landed', 'back');
    await progress(980);
    assert.equal(await text('#name'), 'Kickflip');
    assert.match(await text('#phase'), /Landed Kickflip/);
    assert.match(await text('#points'), /^0 pts/);
    await page.locator('#fivePanel').waitFor({timeout:5000});
    assert.match(await text('#fiveHint'), /Called Double kickflip.*Catch the second/);
    assert.equal(await text('#fiveTitle'), 'Line broken');
    console.log('PASS', size, label, 'actual trick shown, zero points');
  }
  async function nollieChecks() {
    label = 'nollie-setup';
    if (!(await text('#stance')).includes(nativeStance)) await tap('#stance');
    const first = nativeStance === 'Regular' ? 'tail' : 'front';
    const toggle = async (on) => {
      await tap('#settings');
      await tap('#nollie');
      assert.equal(await page.locator('#nollie').getAttribute('aria-pressed'), String(on));
      await tap('#settingsDone');
    };
    await toggle(true);
    const [nose, slide] = await freePads();
    assert.equal(nose.x < slide.x, nativeStance === 'Regular', 'Free skate must pop from the nose');
    await capture('free');
    for (const name of ['Nollie', 'Nollie kickflip', 'Nollie tre flip']) {
      await attempt(nativeStance, 'practice', name, first);
    }
    await attempt(nativeStance, 'challenge', 'Nollie shove-it', first, 'landed', 1);
    await tap('#setOpener');
    const order = await page.locator('#fiveCalls b').allTextContents();
    assert.equal(order.length, 5);
    assert.equal(order[0], 'Nollie shove-it');
    assert.ok(order.every(name => name.startsWith('Nollie')));
    await tap('#fiveResume');
    await chooseMode('practice');
    await toggle(false);
    await setup(nativeStance, 'practice', 'Kickflip');
    console.log('PASS', size, 'Nollie mode, calls, catches and return to a tail pop');
  }
  async function watch() {
    label = 'watch-exit';
    await tap('#play');
    await progress(170);
    assert.ok(await page.locator('#timeline').isVisible());
    await tap('#rideAgain');
    assert.equal((await state()).ms, 0);
    await noGauge();
    console.log('PASS', size, label);
  }
  try {
    await page.goto(url);
    await page.waitForSelector('#load', { state: 'hidden', timeout: 24000 });
    await chooseMode('practice', true);
    assert.equal(await page.locator('#fisheye').getAttribute('aria-pressed'), 'false');
    if (fisheye) {
      await setup('Regular', 'practice', 'Kickflip');
      // Test a live lens change in both stances as well as the saved setting.
      for (const stance of ['Regular', 'Goofy']) {
        if (!(await text('#stance')).includes(stance)) await tap('#stance');
        for (const enabled of [false, true, false]) {
          if ((await page.locator('#fisheye').getAttribute('aria-pressed')) !== String(enabled)) {
            await tap('#graphics');
            await tap('#fisheye');
            await tap('#graphics');
          }
          assert.ok((await text('#stance')).includes(stance));
          const { front, tail, flick } = await padsFor(stance, 'Kickflip', enabled);
          assert.equal(front.x < tail.x, stance === 'Regular');
          const cross = (front.x - tail.x) * (flick.y - front.y) - (front.y - tail.y) * (flick.x - front.x);
          assert.equal(cross < 0, stance === 'Regular', 'Heel-side direction changed with the lens');
        }
      }
      await tap('#graphics');
      await tap('#fisheye');
      await tap('#graphics');
      await page.reload();
      await page.waitForSelector('#load', { state: 'hidden', timeout: 24000 });
      await chooseMode('practice', true);
      assert.equal(await page.locator('#fisheye').getAttribute('aria-pressed'), 'true');
    }
    await page.evaluate(() => {
      const log = { active: new Set(), events: [], plants: [] };
      window.thumbLog = log;
      for (const type of ['pointerdown', 'pointerup', 'pointercancel']) {
        document.querySelector('#ride').addEventListener(
          type,
          (e) => {
            if (!e.isTrusted || e.pointerType !== 'touch') return;
            if (type === 'pointerdown') log.active.add(e.pointerId);
            else log.active.delete(e.pointerId);
            log.events.push([type, e.pointerId, Math.round(e.clientX), Math.round(e.clientY)]);
          },
          { capture: true, passive: true },
        );
      }
      const grip = document.querySelector('#onGrip');
      new MutationObserver((records) => {
        for (const rec of records) log.plants.push(rec.oldValue);
        log.plants.push(grip.dataset.planted);
      }).observe(grip, { attributes: true, attributeOldValue: true, attributeFilter: ['data-planted'] });
    });
    if (nollie) {
      await nollieChecks();
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--free')) {
      await freeChecks();
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--coaching')) {
      const first = nativeStance === 'Regular' ? 'tail' : 'front';
      for (const kind of ['partial','held','same-side','nonoverlap','late','early','landed']) {
        await attempt(nativeStance, 'practice', 'Kickflip', first, kind);
        const message = await text('#tip');
        await padsFor(nativeStance, 'Kickflip');
        if (kind !== 'landed') assert.equal(await text('#tip'), message);
        else assert.match((await state()).phase, /Two thumbs/);
      }
      // Deliberately slide to the nose in a kickflip drill. Grade and
      // correction must both survive the automatic return to setup.
      const pads = await padsFor(nativeStance, 'Kickflip');
      const {front, tail} = pads;
      pads.flick = point(2, front.x + (front.x-tail.x)*0.45, front.y + (front.y-tail.y)*0.45);
      await launch(pads, first, 'Kickflip', false, false);
      await catchBoard('landed', 'front');
      await progress(1000);
      await padsFor(nativeStance, 'Kickflip');
      assert.match((await state()).phase, /Ollie · (Perfect|Clean)/);
      assert.match(await text('#tip'), /front thumb off the heel edge/);
      await capture('straight');
      await down(pads.front);
      assert.doesNotMatch(await text('#phase'), /Ollie/);
      await up();
      console.log('PASS', size, 'Wrong trick, preserved grade and correction until next touch');
      assert.deepEqual(errors, []);
      return;
    }
    if (lesson) {
      await lessonChecks();
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--placement')) {
      await placementChecks();
      assert.deepEqual(errors, []);
      return;
    }
    await settingsChecks();
    await capture('initial');
    await watch();
    if (!onlyLine) {
      const stances = quick ? [nativeStance] : ['Regular', 'Goofy'];
      for (const stance of stances) {
        const first = stance === 'Regular' ? 'tail' : 'front';
        await rejectInvalid(stance, 'practice');
        await attempt(stance, 'practice', 'Ollie', first);
        if (!quick) {
          await attempt(stance, 'practice', 'Kickflip', first);
          await rejectInvalid(stance, 'challenge');
          await attempt(stance, 'challenge', 'Ollie', first);
          await attempt(
            stance,
            nativeStance === 'Goofy' ? 'challenge' : 'practice',
            'Heelflip',
            first === 'tail' ? 'front' : 'tail',
          );
        }
        if (stance === nativeStance) {
          const misses = quick
            ? ['partial', 'late']
            : [
                'early',
                'held',
                'late',
                'same-side',
                'partial',
                'drift',
                'nonoverlap',
                'cancel-catch',
                'offboard',
              ];
          for (const kind of misses) await attempt(stance, 'challenge', 'Kickflip', first, kind);
        }
        await attempt(stance, 'challenge', 'Kickflip', first);
      }
    }
    if (!quick || onlyLine) {
      await attempt(nativeStance, 'practice', 'Tre flip', 'front');
      const order = [];
      for (let i = 0; i < 5; i++) {
        if (i) await waitUntil(() => +document.querySelector('#seek').value === 0);
        const name = i ? await text('#name') : 'Pop shove-it';
        order.push(name);
        await attempt(nativeStance, 'challenge', name, i % 2 ? 'front' : 'tail', 'landed', i + 1);
      }
      assert.equal(new Set(order).size, 5);
      await page.locator('#fivePanel').waitFor({timeout: 3000});
      await capture('five');
      assert.deepEqual(await page.locator('#fiveCalls .made b').allTextContents(), order);
      await tap('#fiveRetry');
      assert.equal(await text('#name'), order[0]);
      await tap('#setOpener');
      assert.deepEqual(await page.locator('#fiveCalls b').allTextContents(), order);
      await tap('#fiveNew');
      assert.notEqual(await text('#name'), order[0]);
      await tap('#setOpener');
      await tap('#fiveDaily');
      await tap('#setOpener');
      assert.equal(await page.locator('#fiveDaily').isVisible(), false);
      await tap('#fiveResume');
    }
    assert.deepEqual(errors, []);
  } catch (err) {
    const details = await state().catch(() => null);
    console.error('FAIL', size, label, details, errors, err.message);
    await capture('failed-' + label).catch(() => {});
    failures.push(new Error(size + ' ' + label + ': ' + err.message));
  } finally {
    await page.context().close();
  }
}
try {
  await check(812, 375, 'Regular');
  await check(844, 390, 'Goofy');
  if (process.argv.includes('--placement')) {
    await check(667, 375, 'Regular');
    await check(568, 320, 'Goofy');
  }
  if (failures.length) throw new AggregateError(failures, 'Touch regression failures');
  console.log('Touch verification passed.');
} finally {
  await browser.close();
}
