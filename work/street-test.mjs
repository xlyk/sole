import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
try {
  // "touch" runs the six launch and catch checks. "balance" runs the
  // on-board Street suite. Pass both to run the full mobile matrix.
  const balance = process.argv.includes('balance');
  const fisheye = process.argv.includes('--fisheye');
  const fullSpeed = process.argv.includes('--full-speed');
  const wide = process.argv.includes('--wide');
  const touch = balance || process.argv.includes('touch');
  const p = await b.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    offline: true,
    hasTouch: touch,
    isMobile: touch,
  });
  const key = (k) => p.keyboard.press(k),
    wait = (t) => p.waitForTimeout(t),
    click = (id) => p.locator(id).click();
  p.on('pageerror', (e) => {
    console.log('Exception', e.message, e.stack?.slice(0, 420));
    errors.push(e.message);
  });
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text().slice(0, 300));
      console.error(errors.at(-1));
    }
  });
  const file = new URL('../outputs/SOLE.html', import.meta.url).href;
  const enterStreet = async () => {
    await p.waitForSelector('#load', { state: 'hidden', timeout: 17000 });
    const button = p.locator('#modeMenu #street');
    if (touch) await button.tap();
    else await button.click();
    await p.waitForSelector('#modeMenu', { state: 'hidden' });
    await p.waitForSelector('#launch');
  };
  const ready = async () => {
    await p.goto(file);
    await enterStreet();
    if (fisheye && await p.locator('#fisheye').getAttribute('aria-pressed') === 'false') {
      await click('#graphics');
      await click('#fisheye');
      await click('#graphics');
    }
    assert.equal(await p.locator('#fisheye').getAttribute('aria-pressed'), String(fisheye));
  };
  const shot = async (n) => p.screenshot({ path: 'street-' + n + '.jpg', type: 'jpeg', quality: 94 });
  await ready();
  const state = () => p.evaluate(() => document.body.dataset.scene);
  if (touch) {
    // Chrome's touch input goes through the same projected pads as both thumbs.
    const cdp = await p.context().newCDPSession(p);
    const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const waitMiss = async (reason) => {
      await p.waitForFunction(
        () => document.body.dataset.scene === 'miss' || document.querySelector('#landings b.lit'),
      );
      assert.equal(await state(), 'miss', 'Unexpected landing instead of ' + reason);
      assert.equal(await p.locator('#endTitle').textContent(), reason);
    };
    async function launch(name, attempt = name) {
      await p.waitForFunction(() => {
        if (document.body.dataset.scene === 'miss')
          throw Error(document.getElementById('endTitle').textContent);
        return !document.querySelector('#thumbPads').hasAttribute('hidden');
      });
      // Read both arrows from the same pose as the fingers' start points.
      const [tail, front, snap, slide] = await p.evaluate(() => {
        const point = (name, id, arrow = false) => {
          const node = document.getElementById(name);
          if (node.hasAttribute('hidden')) throw Error('Hidden control ' + name);
          const x = Number(node.getAttribute(arrow ? 'x2' : 'cx'));
          const y = Number(node.getAttribute(arrow ? 'y2' : 'cy'));
          if (document.elementFromPoint(x, y)?.id !== 'ride') throw Error('Blocked control ' + name);
          return { id, x, y };
        };
        return [
          point('tailPad', 1),
          point('frontPad', 2),
          point('scoopArrow', 1, true),
          point('thumbArrow', 2, true),
        ];
      });
      assert.equal(await p.locator('#lineTrick').textContent(), name);
      assert.equal(await p.locator('#hit').isVisible(), false);
      const solo = attempt === 'tail only';
      const still = attempt === 'hold and slide';
      await send('touchStart', tail, ...(solo ? [] : [front]));
      await p.waitForFunction(() => document.getElementById('runHint').textContent === 'Pop now');
      if (!still) await send('touchMove', snap, ...(solo ? [] : [front]));
      if (attempt === 'wrong trick') {
        // Flick out through the heel edge on an obstacle calling for an Ollie.
        const dx = slide.x - front.x,
          dy = slide.y - front.y;
        slide.x += dy;
        slide.y -= dx;
      }
      if (!solo) await send('touchMove', still ? tail : snap, slide);
      await send('touchEnd');
    }
    async function catchTargets() {
      const points = await p.waitForFunction(() => {
        if (document.body.dataset.scene === 'miss')
          throw Error(document.getElementById('endTitle').textContent);
        if (!document.querySelector('#onGrip[data-ready="true"]')) return false;
        if (!document.getElementById('gauge').hidden) throw Error('Catch gauge visible');
        return ['frontCatchPad', 'tailCatchPad'].map((name, i) => {
          const pad = document.getElementById(name);
          const x = Number(pad.getAttribute('cx')),
            y = Number(pad.getAttribute('cy'));
          if (document.elementFromPoint(x, y)?.id !== 'ride') throw Error('Blocked catch target ' + name);
          return { id: i + 3, x, y };
        });
      });
      const [frontBolt, tailBolt] = await points.jsonValue();
      assert.ok(Math.hypot(frontBolt.x - tailBolt.x, frontBolt.y - tailBolt.y) > 40);
      return [frontBolt, tailBolt];
    }
    const attempts = ['tail only', 'hold and slide', 'wrong trick', 'one bolt', 'Ollie', 'Kickflip'];
    for (const attempt of process.argv.includes('touch') ? attempts : []) {
      const next = attempt === 'Kickflip';
      if (!next) await p.locator(attempt === 'tail only' ? '#launch' : '#tryRun').tap();
      await launch(next ? 'Kickflip' : 'Ollie', attempt);
      const solo = attempt === 'tail only';
      const still = attempt === 'hold and slide';
      if (solo || still) await waitMiss('Missed the pop');
      else if (attempt === 'wrong trick') await waitMiss('Wrong trick');
      else {
        const [frontBolt, tailBolt] = await catchTargets();
        if (attempt === 'one bolt') {
          await send('touchStart', frontBolt);
          await waitMiss('Missed the catch');
          await send('touchEnd');
        } else {
          await send('touchStart', frontBolt, tailBolt);
          await send('touchEnd');
          await p.waitForSelector(next ? '#landings b.lit:nth-child(2)' : '#landings b.lit');
          assert.equal(await state(), 'ride');
        }
      }
      console.log('PASS Street touch', attempt);
    }
    if (balance) {
      const tap = (id) => p.locator(id).tap();
      async function phone(width, height, stance) {
        await p.setViewportSize({ width, height });
        await p.reload();
        await enterStreet();
        assert.equal(await p.locator('#fisheye').getAttribute('aria-pressed'), String(fisheye));
        await p.evaluate(() => {
          // Count actual canvas pointers independently of the game's own grip state.
          const fingers = new Set();
          window.streetFingers = fingers;
          for (const type of ['pointerdown', 'pointerup', 'pointercancel']) {
            document.getElementById('ride').addEventListener(
              type,
              (e) => {
                if (!e.isTrusted || e.pointerType !== 'touch') return;
                if (type === 'pointerdown') fingers.add(e.pointerId);
                else fingers.delete(e.pointerId);
              },
              { capture: true, passive: true },
            );
          }
        });
        assert.equal(await state(), 'ready');
        const read = () => p.locator('#runStance span').textContent();
        if ((await read()) !== stance) await tap('#runStance');
        assert.equal(await read(), stance);
        assert.equal(await p.locator('#runRate').isVisible(), false);
        await tap('#settings');
        const rates = p.locator('#settingsPanel #rates');
        const target = fullSpeed ? '1×' : '0.5×';
        await rates.getByRole('button', { name: target, exact: true }).tap();
        assert.equal(await rates.locator('button.active').textContent(), target);
        await tap('#settingsDone');
        await p.waitForSelector('#settingsPanel', { state: 'hidden' });
        assert.equal(await state(), 'ready');
        console.log('Street balance', width, height, stance, target);
      }
      async function start(name) {
        await tap('#courses [aria-label="' + name + '"]');
        assert.equal(await p.locator('#lineName').textContent(), name);
        await tap('#launch');
      }
      // Read the player-facing board state once a frame. No simulation hooks,
      // fake timer or injected event handlers drive the line.
      const sample = () =>
        p.evaluate(async () => {
          await new Promise(requestAnimationFrame);
          const $ = (id) => document.getElementById(id);
          const mode = document.body.dataset.scene;
          const data = $('onGrip').dataset;
          const active = mode === 'ride' && data.balance === 'true';
          if (!active) return { active, mode, reason: $('endTitle').textContent };
          const visible = (node) =>
            node && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
          for (const id of ['gauge', 'balKeys', 'balL', 'balR']) {
            if (visible($(id))) throw Error('Off-board balance control visible: ' + id);
          }
          const bolts = ['frontCatchPad', 'tailCatchPad'].map((name, i) => {
            const pad = $(name);
            const x = Number(pad.getAttribute('cx')),
              y = Number(pad.getAttribute('cy'));
            if (!visible(pad) || document.elementFromPoint(x, y)?.id !== 'ride')
              throw Error('Lost balance target ' + name);
            return { x, y, id: 5 + i };
          });
          const tilt = Number(data.tilt);
          if (data.engaged === 'true' && Math.abs(tilt) > 0.13) {
            const arrow = $('leanArrow');
            if (!visible(arrow) || Math.sign(arrow.getScreenCTM().a) !== -Math.sign(tilt))
              throw Error('Missing or reversed on-board lean cue at tilt ' + tilt);
          }
          return {
            mode,
            active,
            bolts,
            fingers: window.streetFingers.size,
            tilt,
            planted: data.planted,
            engaged: data.engaged,
            move: $('lineTrick').textContent,
          };
        });
      async function lock(bolts, move) {
        await send('touchStart', ...bolts);
        await p.waitForFunction(
          () => {
            if (document.body.dataset.scene === 'miss')
              throw Error(document.getElementById('endTitle').textContent);
            return document.querySelector('#onGrip[data-balance="true"]');
          },
          null,
          { timeout: 4500 },
        );
        const end = Date.now() + 4500;
        while (Date.now() < end) {
          const s = await sample();
          assert.ok(s.active, s.reason || 'Balance ended before landing');
          assert.equal(s.fingers, 2);
          assert.equal(s.engaged, 'true', 'Two planted thumbs must stay engaged from the catch');
          assert.ok(Number.isFinite(s.tilt));
          if (s.move === move && Math.abs(s.tilt) > 0.02) return s;
        }
        throw Error('Never entered ' + move);
      }
      async function replant(points) {
        // CDP touchEnd takes no points. Replant the remaining thumb(s)
        // immediately, within the same grace period as a two-ring regrip.
        await send('touchEnd');
        await send('touchStart', ...points);
      }
      async function loseBalance(kind) {
        await launch('Varial kickflip');
        const s = await lock(await catchTargets(), '50-50 grind');
        let points;
        if (kind === 'outside') {
          points = await p.evaluate(
            (bolts) =>
              [0.06, 0.94].map((u, i) => {
                const x = innerWidth * u;
                for (const v of [0.36, 0.52, 0.65]) {
                  const y = innerHeight * v;
                  if (
                    document.elementFromPoint(x, y)?.id === 'ride' &&
                    bolts.every((b) => Math.hypot(x - b.x, y - b.y) > 105)
                  )
                    return { x, y, id: i + 5 };
                }
                throw Error('Cannot find free canvas outside the board');
              }),
            s.bolts,
          );
        } else {
          points = [s.bolts[kind === 'drop front' ? 1 : 0]];
        }
        await replant(points);
        const end = Date.now() + 3500;
        let unheld = 0;
        while (Date.now() < end) {
          const now = await sample();
          if (!now.active) break;
          assert.equal(now.fingers, points.length);
          assert.equal(now.engaged, 'false', kind + ' counted as a full grip');
          assert.equal(now.planted, kind === 'outside' ? 'none' : kind === 'drop front' ? 'back' : 'front');
          unheld++;
        }
        assert.ok(unheld > 0, 'Did not observe broken grip');
        assert.equal(await state(), 'miss', kind + ' failed to break balance');
        await send('touchEnd');
        assert.equal(await p.locator('#landings b.lit').count(), 0);
        const reason = await p.locator('#endTitle').textContent();
        assert.equal(reason, 'Lost contact');
        console.log('PASS Street balance', kind, reason, unheld, 'frames');
      }
      async function ride(bolts, move, label, regrip) {
        let s = await lock(bolts, move);
        if (wide) assert.match(await p.locator('#measure').textContent(), /Sketchy catch/);
        if (regrip) {
          bolts = s.bolts;
          await replant(bolts);
          s = await sample();
          assert.ok(s.active, 'Two-ring regrip lost balance');
        }
        const end = Date.now() + 6000;
        const offsets = [];
        while (s.active && Date.now() < end) {
          assert.equal(s.fingers, 2);
          assert.equal(s.engaged, 'true');
          assert.ok(Number.isFinite(s.tilt));
          const dx = Math.max(-25, Math.min(25, -s.tilt * 40));
          await send('touchMove', ...bolts.map((b) => ({ ...b, x: b.x + dx })));
          offsets.push(dx);
          if (offsets.length === 3) await shot('balance-' + label);
          s = await sample();
        }
        assert.equal(s.mode, 'ride', s.reason);
        assert.ok(!s.active && offsets.length >= 3, 'No sustained balance on ' + move);
        const lo = Math.min(...offsets),
          hi = Math.max(...offsets);
        assert.ok(Math.max(-lo, hi) > 2 && hi - lo > 1, 'No meaningful correction on ' + move);
        await send('touchEnd');
        console.log(
          'PASS',
          label,
          move,
          regrip ? 'regripped' : 'held',
          offsets.length,
          'moves, dx',
          lo.toFixed(1),
          'to',
          hi.toFixed(1),
        );
        return -lo > hi ? 'left' : 'right';
      }
      async function line(name, calls, label) {
        await start(name);
        const directions = [];
        for (const [gate, [trick, move]] of calls.entries()) {
          await launch(trick);
          let bolts = await catchTargets();
          if (wide && move) {
            const [a, b] = bolts;
            const dx = 0.41 * (a.x - b.x),
              dy = 0.41 * (a.y - b.y);
            assert.ok(Math.hypot(dx, dy) > 19);
            bolts = [
              { ...a, x: a.x + dx, y: a.y + dy },
              { ...b, x: b.x - dx, y: b.y - dy },
            ];
          }
          if (move)
            directions.push(
              await ride(bolts, move, label + '-' + (gate + 1), move === 'Manual' && name === 'Switchyard'),
            );
          else {
            await send('touchStart', ...bolts);
            await send('touchEnd');
          }
          await p.waitForFunction(
            (n) => {
              if (document.body.dataset.scene === 'miss')
                throw Error(document.getElementById('endTitle').textContent);
              return document.querySelectorAll('#landings b.lit').length === n;
            },
            gate + 1,
            { timeout: 6500 },
          );
        }
        assert.deepEqual(directions.sort(), ['left', 'right']);
        await p.waitForSelector('body[data-scene="result"] #splits button:first-child', { timeout: 6500 });
        assert.deepEqual(
          await p.locator('#splits button b').allTextContents(),
          calls.map(([trick]) => trick),
        );
        await shot('balance-' + label + '-result');
        for (const [gate, [trick, move]] of calls.entries()) {
          if (!move) continue;
          await tap('#splits button:nth-child(' + (gate + 1) + ')');
          await p.waitForFunction((trick) => document.getElementById('filmMove').textContent === trick, trick);
          assert.equal(await state(), 'replay');
          if (wide) assert.match(await p.locator('#filmDetail').textContent(), /Sketchy catch/);
          assert.equal(await p.locator('#onGrip[data-balance="true"]').count(), 0);
          assert.equal(await p.locator('#filmRate').isVisible(), false);
          await tap('#settings');
          const filmRate = p.locator('#settingsPanel #filmRate');
          assert.equal(await filmRate.textContent(), '1×');
          await filmRate.tap();
          assert.equal(await filmRate.textContent(), '0.25×');
          await tap('#settingsDone');
          await p.waitForSelector('#settingsPanel', { state: 'hidden' });
          assert.equal(await state(), 'replay');
          await tap('#doneFilm');
          assert.equal(await state(), 'result');
        }
        console.log('PASS Street', label, name, '5 landings and both balance replays');
      }
      // Each course needs both left and right corrections. The second one
      // puts the manual before the grind and reverses each obstacle's drift.
      await phone(390, 844, 'Regular');
      await start('Midnight Run');
      for (const kind of ['drop front', 'drop back', 'outside']) {
        if (kind !== 'drop front') await tap('#tryRun');
        await loseBalance(kind);
      }
      await tap('#returnHome');
      await line(
        'First Light',
        [['Ollie'], ['Kickflip'], ['Pop shove-it', '50-50 grind'], ['Heelflip'], ['Tre flip', 'Manual']],
        'regular-390',
      );
      await phone(844, 390, 'Goofy');
      await line(
        'Switchyard',
        [
          ['Kickflip'],
          ['Varial kickflip', 'Manual'],
          ['360 shove-it'],
          ['Heelflip', '50-50 grind'],
          ['Tre flip'],
        ],
        'goofy-844',
      );
    }
  } else if (process.argv.includes('look')) {
    for (let n = 0; n < 3; n++) {
      await key(String(n + 1));
      if (fisheye && await p.locator('#fisheye').getAttribute('aria-pressed') === 'false') {
      await click('#graphics');
      await click('#fisheye');
      await click('#graphics');
    }
    assert.equal(await p.locator('#fisheye').getAttribute('aria-pressed'), String(fisheye));
    await wait(330);
      await shot('ready' + n);
      await key('h');
      await wait(200);
      await shot('thumb' + n);
      await key('h');
    }
    await key('1');
    await key('3');
    await key('x');
    for (const [w, h] of [
      [390, 844],
      [640, 360],
      [1024, 704],
      [320, 620],
      [800, 610],
      [1920, 1080],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      await wait(250);
      await shot('menu' + w);
    }
    await key('1');
    await wait(300);
    await key('Space');
    await wait(810);
    await shot('approach');
    await wait(1700);
    await shot('fail');
    await key('Space');
    await wait(180);
    await key('Escape');
    await wait(100);
    await shot('paused');
    console.log(await state());
    await click('#changeMode');
    await click('#modeMenu #practice');
    await p.waitForSelector('#modeMenu', { state: 'hidden' });
    await key('8');
    await wait(410);
    await shot('practice');
  } else {
    await key('Space');
    await wait(230);
    await key('Space');
    assert.equal(await state(), 'miss');
    await key('Space');
    await key('Escape');
    assert.equal(await state(), 'pause');
    await click('#returnHome');
    for (let n = 0; n < 3; n++) {
      await key(String(n + 1));
      if (n === 1) await key('x');
      await wait(230);
      await click('#launch');
      const result = await p.evaluate(
        () =>
          new Promise((done) => {
            let shots = [],
              prev = '';
            const $ = (id) => document.getElementById(id);
            const held = new Set();
            function drive() {
              const mode = document.body.dataset.scene;
              if (mode !== 'ride') {
                done({ mode, score: $('endTitle').innerText, shots });
                return;
              }
              const phase = $('runHint').textContent,
                label = $('objective').textContent;
              const at = parseFloat($('gauge').style.getPropertyValue('--at'));
              const pop = $('hit').classList.contains('hot') && at > 69;
              const flying = $('hit').firstElementChild.textContent === 'Catch';
              if (flying && (!$('gauge').hidden || $('hit').classList.contains('hot'))) {
                done({ mode: 'catch gauge visible', shots });
                return;
              }
              const boardReady = flying && document.querySelector('#onGrip[data-ready="true"]');
              if ((pop || boardReady) && prev !== phase) {
                shots.push(label + ' ' + phase);
                $('hit').click();
                prev = phase;
              }
              const dir = $('balKeys').hidden ? null : at < 42 ? 'KeyD' : at > 58 ? 'KeyA' : null;
              for (const k of held)
                if (k !== dir) {
                  held.delete(k);
                  window.dispatchEvent(new KeyboardEvent('keyup', { code: k }));
                }
              if (dir && !held.has(dir)) {
                window.dispatchEvent(new KeyboardEvent('keydown', { code: dir }));
                held.add(dir);
              }
              requestAnimationFrame(drive);
            }
            requestAnimationFrame(drive);
          }),
      );
      console.log(result);
      await shot('finish' + n);
      assert.equal(result.mode, 'result');
      assert.equal(result.shots.length, 10);
      await click('#splits button:nth-child(3)');
      await wait(280);
      await shot('review' + n);
      assert.equal(await state(), 'replay');
      const time = Number(await p.locator('#tape').inputValue());
      await key('ArrowRight');
      await wait(125);
      assert.ok(Number(await p.locator('#tape').inputValue()) > time);
      await key('t');
      await key('Space');
      await wait(280);
      await key('Space');
      await key('Escape');
      await click('#returnHome');
    }
    await p.reload();
    await enterStreet();
    await click('#bestFilm');
    assert.equal(await state(), 'replay');
    await wait(700);
    await key('5');
    await wait(290);
    await shot('best');
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
