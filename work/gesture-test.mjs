// Run the actual controller and angular flight at exact grip poses between
// frames. Browser tests in touch-test.mjs cover trusted multitouch events.
import assert from 'node:assert/strict';
import { Object3D } from 'three';
import { tricks, catchGrade } from './motion.js';
import { flickSensitivity, sweepSensitivity } from './controls.config.js';
import { stroke, sampleStroke, launchImpulse, setSensitivity, flickReach, doubleReach, scoopReach, sweepReach } from './gesture.js';
import { createFlight, updateImpulse, checkFoot, releaseFoot, secureFlight, advanceFlight } from './flight.js';

const nodes = new Map();
const classList = { toggle() {}, contains: () => false };
function node(id) {
  if (!nodes.has(id)) nodes.set(id, {
    dataset: {}, classList, parentNode: { classList },
    toggleAttribute(key, value) { this[key] = !!value; },
    setAttribute(key, value) { this[key] = value; },
    querySelector: () => node(id + '-text'),
  });
  return nodes.get(id);
}
globalThis.navigator ??= { maxTouchPoints: 2 };
globalThis.matchMedia = () => ({ matches: true });
globalThis.document = { getElementById: node, body: { classList } };
const { boardControls, catchAdvice, moveHint } = await import('./thumbs.js');
const pad = (id) => [node(id).cx, node(id).cy];
const tip = (id) => [node(id).x2, node(id).y2];
const between = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, a + ' vs ' + b);
const touch = (pointerId, [clientX, clientY], timeStamp) => ({
  pointerId, clientX, clientY, timeStamp, pointerType: 'touch',
  currentTarget: { setPointerCapture() {} }, preventDefault() {},
});

function ride(idx = 0, { goofy, nollie, fisheye, reverse, creative, free, scale = 440 } = {}) {
  let phase = 'setup';
  const s = { idx, goofy, nollie, fisheye, reverse, free, line: creative ? { creative } : null, t: 0 };
  const view = {
    deck: new Object3D(),
    project: ([x, , z]) => [420 + x * scale, 195 + z * scale],
  };
  const controls = boardControls(s, {
    phase: () => phase, street: () => creative,
    prepare() {}, load() {}, hint() {},
    launch(input) {
      s.flight = createFlight(input);
      phase = 'air';
    },
    impulse: input => updateImpulse(s.flight, input),
    plant: () => checkFoot(s.flight),
    unplant: () => releaseFoot(s.flight),
    catchBoard() {
      if (!secureFlight(s.flight)) return false;
      phase = '';
      return true;
    },
  });
  function draw() {
    const turns = Number(!!goofy) + Number(!!reverse) + Math.round(s.flight?.spin || 0);
    view.deck.matrix.makeRotationY(turns * Math.PI + (fisheye ? 0 : 0.26));
    controls.draw(view);
  }
  draw();
  const tail = pad('tailPad'), front = pad('frontPad');
  const snap = tip('scoopArrow'), flick = tip('thumbArrow');
  assert.equal(front[0] > tail[0], !!goofy !== !!nollie);
  for (const id of ['thumbArrow', 'scoopArrow']) assert.equal(node(id).hidden, !!free && !creative);
  const arrow = node('scoopArrow');
  const mid = !arrow.hidden && arrow.dataset.midX != null && [arrow.dataset.midX, arrow.dataset.midY];
  if (!arrow.hidden) {
    assert.equal(!!mid, !!tricks[idx].spin);
    assert.equal(arrow.d.includes('Q'), !!mid);
    if (mid) {
      const bend = between(tail, snap, 0.5);
      const offset = mid.map((v, i) => v - bend[i]);
      assert.ok(offset[0] * (front[0] - tail[0]) + offset[1] * (front[1] - tail[1]) < 0);
      near(Math.hypot(...offset), 0.38 * Math.hypot(snap[0] - tail[0], snap[1] - tail[1]));
    }
  }
  function pop(factor = 1, samples = 1, frontFirst = false, ms) {
    controls.down(touch(1, tail));
    controls.down(touch(2, front));
    if (mid) samples = Math.max(samples, 2);
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      const chord = between(tail, snap, t);
      const pt = mid ? chord.map((v, j) => v + 4 * t * (1 - t) * (mid[j] - (tail[j] + snap[j]) / 2)) : chord;
      const a = touch(1, pt, i * ms);
      const b = touch(2, between(front, flick, i / samples * factor), i * ms);
      controls.move(frontFirst ? b : a);
      controls.move(frontFirst ? a : b);
    }
  }
  function lift(factor = 1) {
    controls.up(touch(1, snap));
    controls.up(touch(2, between(front, flick, factor)));
  }
  function pose(t) {
    s.t = t;
    s.flight = createFlight(s.flight.input, t);
    draw();
  }
  function opening(pass = -1) {
    const p = s.flight.passes.at(pass);
    assert.ok(p, JSON.stringify(s.flight.input));
    pose(p.center);
    assert.equal(node('onGrip').dataset.ready, 'true');
    const a = pad('frontCatchPad'), b = pad('tailCatchPad');
    assert.equal(a[0] > b[0], !!goofy);
    return [a, b];
  }
  return { s, controls, pop, lift, pose, draw, opening, tail, front, snap, flick, mid };
}

// A custom build can disable an axis. Use playable gains for tests that
// follow every guide to a completed trick, including doubles and 360s.
const testFlick = Math.max(0.5, flickSensitivity), testSweep = Math.max(0.5, sweepSensitivity);
setSensitivity(testFlick, testSweep);
for (const [idx, tr] of tricks.entries()) for (const nollie of [false, true]) {
  assert.ok(moveHint(tr, nollie).includes(nollie ? 'nose' : 'tail'));
  for (const goofy of [false, true]) for (const fisheye of [false, true]) {
    for (const creative of [false, true]) for (const samples of [1, 12]) {
      for (const ms of [undefined, 3, 30]) {
        const r = ride(idx, { goofy, nollie, fisheye, creative, reverse: samples > 1, scale: samples > 1 ? 330 : 610 });
        // Change the call after rendering. Only physical movements count.
        const call = (idx + 3) % tricks.length;
        r.s.idx = call;
        r.pop(1, samples, goofy, ms);
        assert.ok(r.controls.launchHeld(), tr.name);
        r.lift();
        assert.equal(r.s.idx, call);
        const { input } = r.s.flight;
        near(input.spin, tr.spin || 0, ms ? 0.04 : 1e-6);
        near(input.roll, tr.roll || 0, ms ? 0.04 : 1e-6);
        assert.equal(r.controls.launchHeld(), false);
        assert.equal(r.s.catchIssue, null);
        const [a, b] = r.opening();
        r.controls.down(touch(3, a));
        assert.ok(r.s.flight.checked);
        r.controls.down(touch(4, b));
        assert.ok(r.s.flight.caught);
        assert.equal(r.s.flight.caughtSpin, tr.spin || 0);
        assert.equal(r.s.flight.caughtRoll, tr.roll || 0);
        assert.equal(r.s.placement.last, 'back');
        assert.equal(r.controls.issue(), null);
      }
    }
  }
}

// The same endpoint only scoops when the thumb travels around the pocket.
// One intermediate sample may arrive bundled with the final position.
for (const nollie of [false, true]) for (const wide of [false, true]) {
  const idx = tricks.findIndex(t => t.spin === (wide ? 2 : 1) && t.roll);
  for (const curved of [false, true]) {
    const { s, controls, tail, front, snap, flick, mid } = ride(idx, { nollie });
    controls.down(touch(1, tail));
    controls.down(touch(2, front));
    const end = touch(1, snap, 48);
    if (curved) end.getCoalescedEvents = () => [touch(1, mid, 24), end];
    controls.move(end);
    controls.move(touch(2, flick));
    controls.up(touch(1, snap, 52));
    controls.up(touch(2, flick));
    assert.equal(!!s.flight, curved);
    if (curved) near(s.flight.input.spin, tricks[idx].spin, 0.04);
  }
}

// Retune an existing controller in place and check both guide distances
// against the exact same swipe before the next launch.
{
  const tre = tricks.findIndex(t => t.spin === 2 && t.roll === 1);
  const lengths = r => {
    r.draw();
    return [Math.hypot(tip('thumbArrow')[0] - r.front[0], tip('thumbArrow')[1] - r.front[1]),
      Math.hypot(tip('scoopArrow')[0] - r.tail[0], tip('scoopArrow')[1] - r.tail[1])];
  };
  const swipe = () => launchImpulse({ reach: 1 }, { reach: 1.34 });
  const r = ride(tre, { goofy: true, fisheye: true });
  setSensitivity(1, 1);
  assert.deepEqual(swipe(), { spin: 2, roll: 2 });
  const [front, tail] = lengths(r);
  setSensitivity(0.5, 1);
  near(lengths(r)[0], 2 * front);
  near(lengths(r)[1], tail);
  const reduced = swipe();
  assert.ok(reduced.roll < 1 && reduced.spin === 2);
  setSensitivity(0.5, 0.5);
  near(lengths(r)[0], 2 * front);
  near(lengths(r)[1], 2 * tail);
  assert.ok(swipe().spin < 1.1 && swipe().roll === reduced.roll);
  for (const input of [NaN, -1, 1.01, Infinity]) {
    assert.throws(() => setSensitivity(1, input), RangeError);
    assert.throws(() => setSensitivity(input, 1), RangeError);
  }
  for (const [idx, trick] of tricks.entries()) for (const goofy of [false, true]) {
    const slow = ride(idx, { goofy, fisheye: true, scale: 225 });
    slow.pop();
    slow.lift();
    near(slow.s.flight.input.spin, trick.spin || 0);
    near(slow.s.flight.input.roll, trick.roll || 0);
  }
  // Zero silences just one rotation axis. Even the lowest nonzero gain
  // still responds, and the guides stay finite through both transitions.
  for (const gain of [0, 0.01]) {
    setSensitivity(gain, 1);
    assert.equal(swipe().spin, 2);
    assert.equal(swipe().roll > 0, gain > 0);
    assert.ok([flickReach, doubleReach, ...lengths(r)].every(Number.isFinite));
    setSensitivity(1, gain);
    assert.equal(swipe().roll, 2);
    assert.equal(swipe().spin > 0, gain > 0);
    assert.ok([scoopReach, sweepReach, ...lengths(r)].every(Number.isFinite));
  }
  setSensitivity(0, 0);
  assert.deepEqual(swipe(), { spin: 0, roll: 0 });
  const ollie = ride(tricks.findIndex(t => t.name === 'Ollie'));
  ollie.pop();
  ollie.lift();
  assert.deepEqual(ollie.s.flight.input, { spin: 0, roll: 0 });
  const [a, b] = ollie.opening();
  ollie.controls.down(touch(3, a));
  ollie.controls.down(touch(4, b));
  assert.ok(ollie.s.flight.caught);
  setSensitivity(testFlick, testSweep);
}

// Replay the reference strokes at the current sensitivity. This keeps
// the expected turns fixed when only one thumb is being tuned.
const sweepScale = 0.67 / testSweep, flickScale = 0.72 / testFlick;
// The same unprompted signed strokes work in both stances with hidden paths.
for (const goofy of [false, true]) for (const nollie of [false, true])
for (const spin of [-1, 1]) for (const roll of [-1, 1]) {
  const { s, controls, tail, front, opening } = ride(4, { free: true, fisheye: true, goofy, nollie });
  const unit = 0.786 * 440 * 0.21;
  const direction = goofy !== nollie ? 1 : -1;
  const a = [tail[0], tail[1] + 0.55 * spin * unit * sweepScale];
  const b = [front[0] + 0.6 * direction * unit * flickScale, front[1] + 0.8 * roll * unit * flickScale];
  controls.down(touch(2, front));
  controls.down(touch(1, tail));
  controls.move(touch(1, [tail[0] - direction * 0.22 * unit * sweepScale, (a[1] + tail[1]) / 2]));
  controls.move(touch(1, a));
  controls.move(touch(2, b));
  controls.up(touch(1, a));
  controls.up(touch(2, b));
  // Compact strokes still land clean singles in either direction.
  near(s.flight.input.spin, spin, 0.08);
  near(s.flight.input.roll, roll, 0.08);
  const [fore, aft] = opening();
  controls.down(touch(3, aft));
  controls.down(touch(4, fore));
  assert.equal(s.flight.caughtSpin, spin);
  assert.equal(s.flight.caughtRoll, roll);
}

// Continuous strength and direction, including incomplete and extra turns.
function strength(distance, ms, arc = -0.38 * Math.abs(distance)) {
  const tail = stroke(true), front = stroke(false);
  for (let i = 1; i <= 10; i++) {
    const y = distance * i / 10;
    sampleStroke(tail, arc * Math.sin(Math.PI * i / 10), y, ms * i);
    sampleStroke(front, 0, y, ms * i);
  }
  return launchImpulse(tail, front);
}
const scaled = d => ({ spin: strength(d * sweepScale).spin, roll: strength(d * flickScale).roll });
let previous = scaled(-2.61);
for (let i = -260; i <= 260; i++) {
  const input = scaled(i / 100);
  for (const name of ['spin', 'roll']) {
    assert.ok(input[name] > previous[name] && input[name] - previous[name] < 0.06);
  }
  previous = input;
}
assert.ok(previous.spin > 3 && previous.roll > 3);
// The old double and full sweep distances must stay close to singles,
// even with fast reports. Longer strokes still reach the second pass.
for (const ms of [3, 9, 24]) for (const direction of [-1, 1]) {
  const sweep = d => direction * strength(direction * d * sweepScale, ms).spin;
  const flick = d => direction * strength(direction * d * flickScale, ms).roll;
  assert.ok(sweep(1) > 1 && sweep(1) < 1.16);
  assert.ok(flick(1.34) > 1 && flick(1.34) < 1.16);
  assert.ok(sweep(1.5) > 1.95 && flick(1.86) > 1.95);
  for (const [a,b] of [[0.55,1],[0.76,1.16],[1,1.34],[1,1]]) {
    const f = createFlight({spin:sweep(a),roll:flick(b)});
    assert.equal(f.passes.length,1, 'a single must stay catchable');
  }
}
for (const d of [-2, -1, 1, 2]) {
  assert.equal(strength(d, 10, 0).spin, 0, 'straight sideways wipe');
  assert.equal(strength(d, 10, -0.03).spin, 0, 'slight jitter');
  assert.equal(strength(d, 10, 0.25).spin, 0, 'inward before outward');
  const partial = Math.abs(strength(d, 10, -0.1 * Math.abs(d)).spin);
  assert.ok(partial > 0 && partial < Math.abs(strength(d, 10).spin));
}
assert.ok(strength(0.68, 4).roll > strength(0.68, 24).roll);
{
  const tail = stroke(true), front = stroke(false);
  sampleStroke(tail, -0.76, 0.32);
  sampleStroke(front, 0.83, -0.1);
  assert.deepEqual(launchImpulse(tail, front), { spin: 0, roll: 0 });
}

// Final motion may arrive on pointerup. Neither stroke can be extended past
// the snap, or weakened by finger retraction. Both finish independently.
for (const [time, start, end, expected] of [
  [0.41, 0.70, 1.46, 1.46],
  [0.42, 0.70, 1.46, 0.70],
  [0.41, 1.46, 0.70, 1.46],
]) {
  const { s, pop, lift, pose } = ride();
  pop(start);
  pose(time);
  lift(end);
  near(s.flight.input.roll, strength(expected * flickReach).roll);
}

// One stationary thumb or a slide before the other thumb is down can't pop.
for (const first of [1, 2]) {
  const { s, controls, front, tail, flick, snap } = ride(4);
  const second = 3 - first;
  const start = [null, tail, front], end = [null, snap, flick];
  controls.down(touch(first, start[first]));
  controls.move(touch(first, end[first]));
  controls.down(touch(second, start[second]));
  controls.move(touch(second, end[second]));
  controls.up(touch(first, end[first]));
  controls.up(touch(second, end[second]));
  assert.ok(!s.flight);
}
{
  const { s, controls, front, tail, flick, snap } = ride();
  controls.down(touch(1, tail));
  controls.down(touch(2, front));
  controls.move(touch(2, flick));
  controls.update(0.19);
  controls.move(touch(1, snap));
  assert.ok(!s.flight, 'a stale slide was banked');
}

// Mobile browsers can bundle the out-and-back part of a flick into one
// pointer report. Capture the peak of both strokes, including a straight snap.
{
  const { s, controls, front, tail, flick, snap } = ride();
  controls.down(touch(1, tail));
  controls.down(touch(2, front));
  for (const [id, start, end] of [[1, tail, snap], [2, front, flick]]) {
    const e = touch(id, start, 28);
    e.getCoalescedEvents = () => [touch(id, end, 14), e];
    controls.move(e);
  }
  assert.ok(controls.launchHeld(), 'coalesced snap and flick');
  near(s.flight.input.spin, 0);
  near(s.flight.input.roll, 1);
}

for (const issue of ['held', 'partial', 'same-side', 'nonoverlap', 'drift', 'offboard', 'early', 'late', 'cancelled']) {
  const { controls, s, pop, lift, opening, pose, draw, snap } = ride();
  pop();
  if (issue !== 'held') lift();
  const [a, b] = opening();
  const off = [a[0], a[1] + 120];
  if (issue === 'early') pose(0.62);
  if (issue === 'held') {
    controls.up(touch(1, snap));
    controls.down(touch(8, a));
    controls.down(touch(9, b));
    assert.ok(!s.flight.checked);
  } else if (issue === 'offboard') controls.down(touch(3, off));
  else if (issue !== 'late') controls.down(touch(3, a));
  if (issue === 'cancelled') controls.up(touch(3, a), true);
  if (issue === 'same-side') controls.down(touch(4, between(a, b, 0.3)));
  if (issue === 'nonoverlap') controls.up(touch(3, a));
  if (issue === 'drift') controls.move(touch(3, off));
  const second = ['nonoverlap', 'drift', 'cancelled'].includes(issue);
  if (second) {
    assert.ok(!s.flight.checked);
    controls.down(touch(4, b));
  }
  assert.equal(controls.issue(), issue);
  assert.ok(catchAdvice(issue, s.placement).tip);
  assert.ok(!s.flight.caught);
  if (issue === 'early') {
    controls.up(touch(3, a));
    opening();
  }
  if (issue === 'held') lift();
  if (!['same-side', 'partial'].includes(issue)) controls.down(touch(5, a));
  if (!second) controls.down(touch(6, b));
  assert.ok(s.flight.caught);
  assert.equal(controls.issue(), null);
  draw();
  assert.equal(s.placement.label, catchGrade(s.placement.error, 0.805).label);
  controls.cancel();
  controls.clearCatch();
  assert.equal(s.catchIssue, null);
  assert.equal(s.placement, null);
}

// A tap between two passes can still be early. Once the last pass has
// closed, or no pass is possible, defer to the actual flight diagnosis.
for (const [idx, factor, time, issue] of [
  [7, 1, 0.69, 'early'],
  [7, 1, 0.87, 'late'],
  [0, 0.62, 0.72, 'late'],
]) {
  const { controls, pop, lift, pose } = ride(idx);
  pop(factor);
  lift(factor);
  pose(time);
  controls.down(touch(3, [420, 195]));
  assert.equal(controls.issue(), issue, 'catch at ' + time);
}

// A held first thumb must not ride the board into a second catch opening.
{
  const { s, controls, pop, lift, opening, draw } = ride(7);
  pop();
  lift();
  const [a, b] = opening(0);
  controls.down(touch(3, a));
  assert.ok(s.flight.checked);
  s.t = advanceFlight(s.flight, 0.11, 1);
  controls.update(0.11);
  draw();
  assert.ok(!s.flight.checked);
  assert.equal(node('onGrip').dataset.planted, 'none');
  for (let i = 0; i < 120 && (!s.flight.ready || s.flight.pass !== 1); i++) {
    s.t = advanceFlight(s.flight, 1 / 60, 1);
    controls.update(1 / 60);
    draw();
  }
  assert.equal(node('onGrip').dataset.roll, '2');
  controls.down(touch(4, b));
  assert.ok(!s.flight.caught && s.flight.checked);
  controls.up(touch(3, a));
  controls.down(touch(5, a));
  assert.ok(s.flight.caught);
  assert.equal(s.flight.caughtRoll, 2);
  assert.equal(s.placement.label, catchGrade(s.placement.error, 0.805 + s.flight.timing * 0.085).label);
}
console.log('Curved scoops, tail and Nollie launches, signed calibration, fresh catches and recovery passed');
