// Exercise the actual controller at exact board positions and times between
// frames. Browser tests in touch-test.mjs cover trusted multitouch events.
import assert from 'node:assert/strict';
import { Object3D } from 'three';
import { tricks, gripStartAt } from './motion.js';

const nodes = new Map();
const classList = { toggle() {}, contains: () => false };
function node(id) {
  if (!nodes.has(id)) nodes.set(id, {
    dataset: {}, classList, parentNode: { classList }, toggleAttribute() {},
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
const touch = (pointerId, [clientX, clientY]) => ({
  pointerId, clientX, clientY, pointerType: 'touch',
  currentTarget: { setPointerCapture() {} }, preventDefault() {},
});

function ride(idx = 0, { goofy, fisheye, reverse, creative, scale = 440 } = {}) {
  let phase = 'setup';
  const s = { idx, goofy, fisheye, reverse, line: creative ? { creative } : null, t: 0 };
  const view = {
    deck: new Object3D(),
    project: ([x, , z]) => [420 + x * scale * (goofy ? -1 : 1), 195 + z * scale],
  };
  const controls = boardControls(s, {
    phase: () => phase, street: () => creative,
    prepare() {}, load() {}, hint() {},
    launch(index, flick) {
      s.idx = index;
      s.flick = flick;
      phase = 'air';
    },
    flick(value) { s.flick = value; },
    plant(side) { s.planted = side; },
    catchBoard(placement) {
      phase = '';
      s.caught = placement?.last ?? false;
      return !!placement;
    },
  });
  controls.draw(view);
  const tail = pad('tailPad'), front = pad('frontPad');
  const snap = tip('scoopArrow'), flick = tip('thumbArrow');
  function pop(factor = 1, samples = 1, frontFirst = false) {
    controls.down(touch(1, tail));
    controls.down(touch(2, front));
    for (let i = 1; i <= samples; i++) {
      const a = touch(1, between(tail, snap, i / samples));
      const b = touch(2, between(front, flick, i / samples * factor));
      controls.move(frontFirst ? b : a);
      controls.move(frontFirst ? a : b);
    }
  }
  function lift(factor = 1) {
    controls.up(touch(1, snap));
    controls.up(touch(2, between(front, flick, factor)));
  }
  function returnGrip(time = 0.81) {
    s.t = time;
    controls.draw(view);
    return [pad('frontCatchPad'), pad('tailCatchPad')];
  }
  return { s, controls, pop, lift, returnGrip };
}

for (const [idx, tr] of tricks.entries()) {
  for (const goofy of [false, true]) for (const fisheye of [false, true]) {
    for (const creative of [false, true]) for (const samples of [1, 12]) {
      const r = ride(idx, { goofy, fisheye, creative, reverse: samples > 1 });
      // Remove information about the suggested trick before the first touch.
      if (creative) r.s.idx = (idx + 3) % tricks.length;
      r.pop(1, samples, goofy);
      r.lift();
      assert.equal(r.s.idx, idx, tr.name);
      assert.equal(r.s.flick, 1, tr.name + ' calibration');
      assert.equal(r.controls.launchHeld(), false);
      assert.equal(r.s.catchIssue, null);
      const [a, b] = r.returnGrip(gripStartAt(idx, 1));
      r.controls.down(touch(3, a));
      r.controls.down(touch(4, b));
      assert.equal(r.s.caught, 'back');
      assert.equal(r.controls.issue(), null);
    }
    if (!tr.roll) continue;
    for (const factor of [0.68, 1.5]) {
      for (const samples of [1, 12]) {
        const r = ride(idx, { goofy, fisheye, scale: samples > 1 ? 330 : 610 });
        r.pop(factor, samples, goofy);
        r.lift(factor);
        assert.equal(r.s.idx, idx);
        assert.ok(Math.abs(r.s.flick - Math.min(1.16, 1 + 0.36 * (factor - 1))) < 1e-8);
        const first = gripStartAt(idx, r.s.flick);
        r.returnGrip(first - 0.001);
        assert.equal(node('onGrip').dataset.ready, 'false');
        r.returnGrip(first);
        assert.equal(node('onGrip').dataset.ready, 'true');
      }
    }
  }
}

// Final motion may be delivered with pointerup. Accept an extension before
// the pop only, and never weaken a completed stroke as the finger retracts.
for (const [time, start, end, expected] of [
  [0.41, 0.59, 1.46, 1.16],
  [0.42, 0.59, 1.46, 0.8524],
  [0.41, 1.46, 0.59, 1.16],
]) {
  const { s, pop, lift } = ride();
  pop(start);
  s.t = time;
  lift(end);
  assert.ok(Math.abs(s.flick - expected) < 1e-8);
}

for (const issue of ['held', 'partial', 'same-side', 'nonoverlap', 'drift', 'offboard', 'early', 'late', 'cancelled']) {
  const { controls, s, pop, lift, returnGrip } = ride();
  pop();
  assert.ok(controls.launchHeld());
  if (issue !== 'held') lift();
  const [a, b] = returnGrip();
  const off = [a[0], a[1] + 120];
  if (issue === 'early') returnGrip(0.62);
  if (issue === 'offboard') controls.down(touch(3, off));
  else if (issue !== 'held' && issue !== 'late') controls.down(touch(3, a));
  if (issue === 'cancelled') controls.up(touch(3, a), true);
  if (issue === 'same-side') controls.down(touch(4, between(a, b, 0.3)));
  if (issue === 'nonoverlap') controls.up(touch(3, a));
  if (issue === 'drift') controls.move(touch(3, off));
  const second = ['nonoverlap', 'drift', 'cancelled'].includes(issue);
  if (second) controls.down(touch(4, b));
  assert.equal(controls.issue(), issue);
  assert.ok(catchAdvice(issue, s.placement).tip);
  assert.ok(!s.caught);
  if (issue !== 'early') {
    if (issue === 'held') lift();
    if (!['same-side', 'partial'].includes(issue)) controls.down(touch(5, a));
    if (!second) controls.down(touch(6, b));
    assert.ok(s.caught);
    assert.equal(controls.issue(), null);
  }
  controls.cancel();
  controls.clearCatch();
  assert.equal(s.catchIssue, null);
  assert.equal(s.placement, null);
}
console.log('Gesture calibration, Own line, launch release, catch feedback and recovery passed');
