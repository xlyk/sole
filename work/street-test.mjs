import { scoopReach, flickReach } from './gesture.js';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
try {
  // Use actual two-thumb input for all routes. "touch" isolates launch and
  // catch checks. "balance" tests grip failures and two lines with replays.
  // Add --nollie to test the same routes, catches and replays from the nose.
  const look = process.argv.includes('look');
  const touch = process.argv.includes('touch');
  const balance = process.argv.includes('balance');
  const creative = process.argv.includes('creative');
  const fisheye = process.argv.includes('--fisheye');
  const nollie = process.argv.includes('--nollie');
  const callName = name => !nollie ? name : name === 'Ollie' ? 'Nollie' :
    name === 'Pop shove-it' ? 'Nollie shove-it' : 'Nollie ' + name.toLowerCase();
  const fullSpeed = process.argv.includes('--full-speed');
  const wide = process.argv.includes('--wide');
  const fullRun = !look && !touch && !balance && !creative;
  const p = await b.newPage({
    viewport: { width: 812, height: 375 },
    offline: true,
    hasTouch: true,
    isMobile: true,
  });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const wait = (t) => p.waitForTimeout(t);
  const tap = (id) => p.locator(id).tap({ timeout: 5000 });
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
    await tap('#modeMenu #street');
    await p.waitForSelector('#modeMenu', { state: 'hidden' });
    await p.waitForSelector('#launch');
    if (nollie) {
      await tap('#settings');
      const nose = p.locator('#nollie');
      if (await nose.getAttribute('aria-pressed') !== 'true') await nose.tap();
      assert.equal(await nose.getAttribute('aria-pressed'), 'true');
      await tap('#settingsDone');
    }
  };
  const ready = async () => {
    await p.goto(file);
    await enterStreet();
    if (fisheye && await p.locator('#fisheye').getAttribute('aria-pressed') === 'false') {
      await tap('#graphics');
      await tap('#fisheye');
      await tap('#graphics');
    }
    assert.equal(await p.locator('#fisheye').getAttribute('aria-pressed'), String(fisheye));
  };
  const shot = async (n) => p.screenshot({ path: (nollie ? 'street-nollie-' : 'street-') + n + '.jpg', type: 'jpeg', quality: 94 });
  await ready();
  const state = () => p.evaluate(() => document.body.dataset.scene);
  if (!look) {
    // Chrome's touch input goes through the same projected pads as both thumbs.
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
      const [tail, front, snap, slide, mid, stance] = await p.evaluate(() => {
        const point = (name, id, arrow = false) => {
          const node = document.getElementById(name);
          if (node.hasAttribute('hidden')) throw Error('Hidden control ' + name);
          const x = Number(node.getAttribute(arrow ? 'x2' : 'cx'));
          const y = Number(node.getAttribute(arrow ? 'y2' : 'cy'));
          if (document.elementFromPoint(x, y)?.id !== 'ride') throw Error('Blocked control ' + name);
          return { id, x, y };
        };
        const scoop = document.getElementById('scoopArrow');
        return [
          point('tailPad', 1),
          point('frontPad', 2),
          point('scoopArrow', 1, true),
          point('thumbArrow', 2, true),
          scoop.hasAttribute('data-mid-x') ? { id: 1, x: +scoop.dataset.midX, y: +scoop.dataset.midY } : null,
          document.querySelector('#runStance span').textContent,
        ];
      });
      assert.equal(tail.x > front.x, (stance === 'Regular') !== nollie, 'Unexpected pop foot');
      assert.equal(!!mid, /shove-it|Tre flip|Varial kickflip/.test(name), 'Wrong scoop guide for ' + name);
      assert.equal(await p.locator('#lineTrick').textContent(), creative ? 'Own line' : callName(name));
      assert.equal(await p.locator('#hit').isVisible(), false);
      const solo = attempt === 'tail only';
      const still = attempt === 'hold and slide';
      await send('touchStart', tail, ...(solo ? [] : [front]));
      await p.waitForFunction(() => document.getElementById('runHint').textContent === 'Pop now');
      if (attempt === 'Hardflip') {
        // Keep the gap's kickflip arrow, but curve the pop toward the toe edge.
        // Derive the pop reach from the board. In a Nollie the flick
        // guide can be shorter to leave room near the screen edge.
        const span = Math.hypot(front.x - tail.x, front.y - tail.y);
        const scale = scoopReach * Math.min(85, Math.max(48, span * 0.786 / 0.444 * 0.21)) / span;
        const side = nollie ? -1 : 1;
        const dx = (front.x - tail.x) * scale, dy = (front.y - tail.y) * scale;
        snap.x = tail.x - side * dy;
        snap.y = tail.y + side * dx;
        await send('touchMove', {
          id: 1, x: (tail.x + snap.x) / 2 - 0.38 * dx, y: (tail.y + snap.y) / 2 - 0.38 * dy,
        }, front);
      } else if (attempt === 'wrong trick') {
        // Flick out through the heel edge on an obstacle calling for an Ollie.
        const dx = slide.x - front.x,
          dy = slide.y - front.y;
        // The ollie arrow is one slide unit. Use a full kickflip at the
        // configured sensitivity so the wrong trick can still be caught.
        const side = nollie ? -1 : 1;
        slide.x = front.x + (dx + side * dy) * flickReach / Math.SQRT2;
        slide.y = front.y + (dy - side * dx) * flickReach / Math.SQRT2;
      }
      if (mid) await send('touchMove', mid, front);
      if (!still) await send('touchMove', snap, ...(solo ? [] : [front]));
      if (!solo) await send('touchMove', still ? tail : snap, slide);
      await send('touchEnd');
    }
    async function watchMiss(directRetry = false) {
      const reason = await p.locator('#endTitle').textContent();
      assert.equal(await p.locator('#review').textContent(), 'Watch miss');
      await tap('#review');
      await p.waitForFunction(() => Number(document.getElementById('tape').value) > 0);
      assert.equal(await state(), 'replay');
      assert.equal(await p.locator('#filmDetail').textContent(), reason);
      assert.equal(await p.locator('#filmRate').textContent(), '0.5×');
      assert.equal(await p.locator('#instants button').count(), 0);
      assert.ok(await p.locator('#filmRetry').isVisible());
      const seek = async (fromEnd) => {
        await p.locator('#tape').evaluate((slider, n) => {
          slider.value = Number(slider.max) - n;
          slider.dispatchEvent(new Event('input'));
        }, fromEnd);
        await p.evaluate(() => new Promise(requestAnimationFrame));
      };
      await seek(0);
      if (reason === 'Missed the catch') {
        await seek(0.7);
        await p.waitForSelector('#replayTouches i:not([hidden])', { timeout: 2000 });
        await shot('one-thumb');
      }
      await tap(directRetry ? '#filmRetry' : '#doneFilm');
      assert.equal(await state(), directRetry ? 'ride' : 'miss');
      if (!directRetry) assert.equal(await p.locator('#endTitle').textContent(), reason);
    }
    async function catchTargets(call) {
      const points = await p.waitForFunction((call) => {
        if (document.body.dataset.scene === 'miss')
          throw Error(document.getElementById('endTitle').textContent);
        const grip = document.querySelector('#onGrip[data-ready="true"]');
        if (!grip) return false;
        if (call === 'Double kickflip' && grip.dataset.roll !== '2') return false;
        if (call === '360 shove-it' && grip.dataset.spin !== '2') return false;
        if (!document.getElementById('gauge').hidden) throw Error('Catch gauge visible');
        return ['frontCatchPad', 'tailCatchPad'].map((name, i) => {
          const pad = document.getElementById(name);
          const x = Number(pad.getAttribute('cx')),
            y = Number(pad.getAttribute('cy'));
          if (document.elementFromPoint(x, y)?.id !== 'ride') throw Error('Blocked catch target ' + name);
          return { id: i + 3, x, y };
        });
      }, call);
      const [frontBolt, tailBolt] = await points.jsonValue();
      assert.ok(Math.hypot(frontBolt.x - tailBolt.x, frontBolt.y - tailBolt.y) > 40);
      return [frontBolt, tailBolt];
    }
    const attempts = ['tail only', 'hold and slide', 'wrong trick', 'one bolt', 'Ollie', 'Kickflip'];
    for (const attempt of touch ? attempts : []) {
      const next = attempt === 'Kickflip';
      if (!next && attempt !== 'Ollie') await tap(attempt === 'tail only' ? '#launch' : '#tryRun');
      if (next) {
        await launch('Kickflip');
        const [front] = await catchTargets();
        const points = await p.locator('#totalPoints').textContent();
        const chain = await p.locator('#combo').textContent();
        await send('touchStart', front);
        await send('touchCancel');
        await p.waitForSelector('body[data-scene="pause"] #tryRun', { timeout: 5000 });
        assert.equal(await p.locator('#endTitle').textContent(), 'Touch interrupted');
        assert.ok(await p.locator('#review').isHidden());
        await tap('#tryRun');
        await p.waitForSelector('#thumbPads');
        assert.equal(await p.locator('#totalPoints').textContent(), points);
        assert.equal(await p.locator('#combo').textContent(), chain);
      }
      await launch(next ? 'Kickflip' : 'Ollie', attempt);
      const solo = attempt === 'tail only';
      const still = attempt === 'hold and slide';
      if (solo || still) await waitMiss('Missed the pop');
      else if (attempt === 'wrong trick') {
        const bolts = await catchTargets();
        await send('touchStart', ...bolts);
        await send('touchEnd');
        await waitMiss('Wrong trick');
        assert.match(await p.locator('#endCopy').textContent(), new RegExp('catch .*' + callName('Kickflip') + '.*' + callName('Ollie')));
      }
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
      if (!next && attempt !== 'Ollie') await watchMiss(attempt === 'one bolt');
      console.log('PASS Street touch', attempt);
    }
    if (balance || fullRun || creative) {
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
        // Exercise regrips between rendered frames as well as at native refresh.
        if (balance) {
          const fps = stance === 'Regular' ? '30' : '120';
          await p.locator('#fpsLimit').getByRole('button', { name: fps, exact: true }).tap();
          assert.equal(await p.locator('#fpsLimit .active').textContent(), fps);
        }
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
        if (balance && move === '50-50 grind') {
          const size = p.viewportSize();
          await send('touchEnd');
          await p.setViewportSize({ width: size.height, height: size.width });
          await p.waitForSelector('#deviceGate:modal');
          await wait(500);
          await p.setViewportSize(size);
          await p.waitForSelector('#deviceGate', { state: 'hidden' });
          const paused = await sample();
          assert.ok(paused.active && paused.engaged === 'false');
          await wait(550); // Longer than the normal lost-contact grace period.
          s = await sample();
          assert.ok(s.active && s.tilt === paused.tilt, 'Rail moved before regripping');
          bolts = s.bolts;
          await send('touchStart', ...bolts);
          await p.waitForSelector('#onGrip[data-engaged="true"]', { state: 'attached', timeout: 900 });
          s = await sample();
          console.log('PASS rotate and replant on rail', label);
        }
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
          let bolts = await catchTargets(trick);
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
        assert.deepEqual([...new Set(directions)].sort(), ['left', 'right']);
        await p.waitForSelector('body[data-scene="result"] #splits button:first-child', { timeout: 6500 });
        assert.deepEqual(
          await p.locator('#splits button b').allTextContents(),
          calls.map(([trick]) => callName(trick)),
        );
        await shot('balance-' + label + '-result');
        for (const [gate, [trick, move]] of calls.entries()) {
          if (!move) continue;
          await tap('#splits button:nth-child(' + (gate + 1) + ')');
          await p.waitForFunction((trick) => document.getElementById('filmMove').textContent === trick, callName(trick));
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
        if (fullRun) {
          await tap('#splits button:nth-child(3)');
          await p.waitForFunction(trick => document.querySelector('#filmMove').textContent === trick, callName(calls[2][0]));
          const at = Number(await p.locator('#tape').inputValue());
          await tap('#freezeRun');
          await p.waitForFunction(t => Number(document.querySelector('#tape').value) > t, at);
          await tap('#freezeRun');
          await shot('review-' + label);
          await tap('#doneFilm');
          assert.equal(await state(), 'result');
        }
        console.log('PASS Street', label, name, '5 landings and', directions.length, 'balance replays');
      }
      // Each course needs both left and right corrections. The second one
      // puts the manual before the grind and reverses each obstacle's drift.
      await phone(812, 375, 'Regular');
      if (creative) {
        assert.equal(await p.locator('#calledLine').getAttribute('aria-pressed'), 'true');
        await tap('#ownLine');
        await line(
          'First Light',
          [['Ollie'], ['Hardflip'], ['Pop shove-it', '50-50 grind'], ['Heelflip'], ['Tre flip', 'Manual']],
          'own-line',
        );
        const record = await p.evaluate(() => localStorage.getItem('sole-street-v1-own-0'));
        const tape = JSON.parse(record);
        assert.equal(tape.creative, true);
        assert.deepEqual(tape.results.map((r) => r.idx), [4, -1, 3, 1, 2]);
        assert.equal(tape.results[1].move.key, nollie ? 'n:-1:1' : '-1:1');
        assert.ok(tape.cues.some(([, name]) => /^plant(Front|Back)$/.test(name)));
        assert.ok(tape.cues.some(([, name]) => /^catch(Front|Back)$/.test(name)));
        await p.reload();
        await enterStreet();
        assert.ok(await p.locator('#bestFilm').isHidden());
        await tap('#ownLine');
        await tap('#bestFilm');
        await tap('#instants button:nth-child(2)');
        await p.waitForFunction(trick => document.getElementById('filmMove').textContent === trick, callName('Hardflip'));
        assert.match(await p.locator('#filmDetail').textContent(), /FS 180°.*1 kickflip/);
        for (const kind of ['plant', 'catch']) {
          const [time, name] = tape.cues.find(([, name]) => name.startsWith(kind));
          const cue = name.endsWith('Front') ? 'cueFront' : 'cueBack';
          await p.locator('#tape').evaluate((slider, t) => {
            slider.value = t + 0.014;
            slider.dispatchEvent(new Event('input'));
          }, time);
          await p.waitForFunction(id => !document.getElementById('studyCues').hasAttribute('hidden') &&
            Number(document.getElementById(id).style.opacity) > 0, cue, {timeout: 2500});
        }
        await tap('#doneFilm');
        await tap('#launch');
        await waitMiss('Missed the pop');
        await watchMiss();
        assert.equal(await p.evaluate(() => localStorage.getItem('sole-street-v1-own-0')), record);
        assert.equal(await p.evaluate(() => localStorage.getItem('sole-street-v1-0')), null);
        console.log('PASS Street own line, alternate trick on gap, separate best preserved across miss');
      } else {
        if (balance) {
          await start('Midnight Run');
          for (const kind of ['drop front', 'drop back', 'outside']) {
            if (kind !== 'drop front') await tap('#tryRun');
            await loseBalance(kind);
            await watchMiss();
          }
          await tap('#returnHome');
        } else {
          await start('First Light');
          await waitMiss('Missed the pop');
          await tap('#tryRun');
          await tap('#holdRun');
          assert.equal(await state(), 'pause');
          await tap('#returnHome');
        }
        await line(
          'First Light',
          [['Ollie'], ['Kickflip'], ['Pop shove-it', '50-50 grind'], ['Heelflip'], ['Tre flip', 'Manual']],
          'regular-812',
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
        if (fullRun) {
          await phone(1024, 768, 'Regular');
          await line(
            'Midnight Run',
            [
              ['Varial kickflip', '50-50 grind'],
              ['Tre flip'],
              ['360 shove-it', 'Manual'],
              ['Double kickflip'],
              ['Kickflip', '50-50 grind'],
            ],
            'regular-1024',
          );
          await p.reload();
          await enterStreet();
          await tap('#bestFilm');
          assert.equal(await state(), 'replay');
          await tap('#instants button:nth-child(5)');
          await p.waitForFunction(trick=>document.querySelector('#filmMove').textContent === trick, callName('Tre flip'));
          await shot('best');
        }
      }
    }
  } else {
    for (let n = 1; n <= 3; n++) {
      await tap('#courses button:nth-child(' + n + ')');
      await wait(330);
      await shot('ready' + n);
    }
    await tap('#runStance');
    for (const [w, h] of [[844, 390], [640, 360], [1024, 704], [568, 320], [480, 270], [800, 610], [932, 430]]) {
      await p.setViewportSize({ width: w, height: h });
      await wait(250);
      await shot('menu' + w);
    }
    await tap('#courses button:first-child');
    await tap('#launch');
    await wait(810);
    await shot('approach');
    await p.waitForSelector('body[data-scene="miss"] #runEnd', { timeout: 10000 });
    await shot('fail');
    await tap('#tryRun');
    await tap('#holdRun');
    assert.equal(await state(), 'pause');
    await shot('paused');
    await tap('#changeMode');
    await tap('#modeMenu #practice');
    await p.waitForSelector('#modeMenu', { state: 'hidden' });
    await tap('#choose');
    await tap('#trickList button:last-child');
    await wait(410);
    await shot('practice');
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
