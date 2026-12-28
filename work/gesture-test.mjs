// Run the actual controller and angular flight at exact grip poses between
// frames. Browser tests in touch-test.mjs cover trusted multitouch events.
import assert from 'node:assert/strict';
import { Object3D } from 'three';
import { tricks, catchGrade } from './motion.js';
import { stroke, sampleStroke, launchImpulse } from './gesture.js';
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
const { boardControls, catchAdvice } = await import('./thumbs.js');
const pad = (id) => [node(id).cx, node(id).cy];
const tip = (id) => [node(id).x2, node(id).y2];
const between = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, a + ' vs ' + b);
const touch = (pointerId, [clientX, clientY], timeStamp) => ({
  pointerId, clientX, clientY, timeStamp, pointerType: 'touch',
  currentTarget: { setPointerCapture() {} }, preventDefault() {},
});

function ride(idx = 0, { goofy, fisheye, reverse, creative, free, scale = 440 } = {}) {
  let phase = 'setup';
  const s = { idx, goofy, fisheye, reverse, free, line: creative ? { creative } : null, t: 0 };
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
  assert.equal(front[0] > tail[0], !!goofy);
  for (const id of ['thumbArrow', 'scoopArrow']) assert.equal(node(id).hidden, !!free && !creative);
  function pop(factor = 1, samples = 1, frontFirst = false, ms) {
    controls.down(touch(1, tail));
    controls.down(touch(2, front));
    for (let i = 1; i <= samples; i++) {
      const a = touch(1, between(tail, snap, i / samples), i * ms);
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
  return { s, controls, pop, lift, pose, draw, opening, tail, front, snap, flick };
}

for (const [idx, tr] of tricks.entries()) {
  for (const goofy of [false, true]) for (const fisheye of [false, true]) {
    for (const creative of [false, true]) for (const samples of [1, 12]) {
      for (const ms of [undefined, 3, 30]) {
        const r = ride(idx, { goofy, fisheye, creative, reverse: samples > 1, scale: samples > 1 ? 330 : 610 });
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

// The same unprompted signed strokes work in both stances with hidden paths.
for (const goofy of [false, true]) for (const spin of [-1, 1]) for (const roll of [-1, 1]) {
  const { s, controls, tail, front, opening } = ride(4, { free: true, fisheye: true, goofy });
  const unit = 0.786 * 440 * 0.21;
  const a = [tail[0], tail[1] + 0.55 * spin * unit];
  const b = [front[0] + 0.6 * (goofy ? 1 : -1) * unit, front[1] + 0.8 * roll * unit];
  controls.down(touch(2, front));
  controls.down(touch(1, tail));
  controls.move(touch(1, a));
  controls.move(touch(2, b));
  controls.up(touch(1, a));
  controls.up(touch(2, b));
  near(s.flight.input.spin, spin);
  near(s.flight.input.roll, roll);
  const [fore, aft] = opening();
  controls.down(touch(3, aft));
  controls.down(touch(4, fore));
  assert.equal(s.flight.caughtSpin, spin);
  assert.equal(s.flight.caughtRoll, roll);
}

// Continuous strength and direction, including incomplete and extra turns.
function strength(distance, ms, arc = 0) {
  const tail = stroke(true), front = stroke(false);
  for (let i = 1; i <= 10; i++) {
    const y = distance * i / 10;
    sampleStroke(tail, arc * Math.sin(Math.PI * i / 10), y, ms * i);
    sampleStroke(front, 0, y, ms * i);
  }
  return launchImpulse(tail, front);
}
let previous = strength(-2.01);
for (let i = -200; i <= 200; i++) {
  const input = strength(i / 100);
  for (const name of ['spin', 'roll']) {
    assert.ok(input[name] > previous[name] && input[name] - previous[name] < 0.06);
  }
  previous = input;
}
assert.ok(previous.spin > 3 && previous.roll > 3);
assert.ok(strength(0.68, 10, 0.12).spin > strength(0.68, 10).spin);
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
  [0.41, 0.59, 1.46, 1.46],
  [0.42, 0.59, 1.46, 0.59],
  [0.41, 1.46, 0.59, 1.46],
]) {
  const { s, pop, lift, pose } = ride();
  pop(start);
  pose(time);
  lift(end);
  near(s.flight.input.roll, strength(expected).roll);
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
console.log('Continuous strokes, signed calibration, two-thumb launch, fresh catches and recovery passed');
