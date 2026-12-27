import assert from 'node:assert/strict';
import { Object3D } from 'three';
import {
  tricks, pose, catchReady, catchEnd, END, gripStart, gripStartAt, demoContacts,
  liveTrickRate, placementError, catchGrade,
} from './motion.js';

const objects = [new Object3D(), new Object3D(), new Object3D()];
assert.equal(catchEnd, 0.89);
assert.deepEqual(demoContacts(tricks[0]), { front: 0.855, back: 0.812 });
assert.deepEqual(demoContacts(tricks[2]), { front: 0.793, back: 0.861 });
assert.deepEqual(demoContacts(tricks[4]), { front: 0.701, back: 0.71 });
assert.deepEqual(demoContacts(tricks[7]), { front: 0.851, back: 0.795 });
// Hold timing and stance fixed while moving one or both feet on the deck.
const rateCatch = (a, b, t = 0.805) =>
  catchGrade(placementError({ x: -0.18 - a, z: 0 }, { x: 0.18 + b, z: 0 }), t);
assert.deepEqual(rateCatch(0, 0), { label: 'Perfect', quality: 1 });
assert.equal(rateCatch(0, 0, catchEnd).label, 'Clean');
assert.equal(rateCatch(0.04, 0.04).label, 'Clean');
assert.equal(rateCatch(0.08, 0.08).label, 'Solid');
assert.equal(rateCatch(0.15, 0.15).label, 'Sketchy');
assert.deepEqual(rateCatch(0.12, 0), rateCatch(0, 0.12));
assert.ok(rateCatch(0.12, 0).quality < rateCatch(0.06, 0.06).quality);
assert.ok(rateCatch(0.08, 0.08, catchEnd).quality < rateCatch(0.08, 0.08).quality);
assert.ok(placementError({ x: -0.18, z: 0.1 }, { x: 0.18, z: -0.1 }) > 0.9);

// Move the first grip-up of a double past the apex to isolate the roll test.
const double = { roll: 2, path: { release: 0.614 } };
assert.ok(Math.abs(pose({ ...tricks[0], ...double }, 0.7, ...objects).roll - 2 * Math.PI) < 1e-8);
assert.equal(catchReady(double, 0.7), false);
assert.equal(catchReady({ spin: 1 }, 0.745), true);
assert.equal(catchReady({ spin: 2 }, 0.745), false);
assert.equal(catchReady({ roll: 1 }, 0.758), true);
assert.equal(catchReady({ roll: 1, path: { release: 0.63 } }, 0.758), false);
for (const tr of tricks) {
  let first = 0;
  for (let ms = 0; ms <= END * 1000; ms++) {
    const t = ms / 1000;
    const ready = catchReady(tr, t);
    if (ready && !first) first = t;
    assert.equal(ready, first > 0 && t <= catchEnd, tr.name + ' must have one continuous catch window');
  }
  assert.ok(tr.catch === 'both' ? first >= 0.66 && first < 0.69 : first >= 0.73 && first < 0.77);
  assert.ok(!catchReady(tr, NaN));
  console.log(tr.name, Math.round(first * 1000), 'through', catchEnd * 1000, 'ms');

  for (const goofy of [false, true]) {
    function sample(t, caughtAt, miss = false, plants = null, settle = 0, placement = null) {
      pose(tr, t, ...objects, { goofy, caughtAt, miss, plants, settle, placement });
      return objects.map((o) => [...o.position.toArray(), ...o.quaternion.toArray()]);
    }
    // Compare adjacent quarter-millisecond velocities at the actual joins.
    // Wheel impacts are abrupt, but the rider and camera should ride through.
    function velocityChange(at, read) {
      const dt = 0.00025;
      const value = (t) => read(pose(tr, t, ...objects, { goofy }));
      return Math.abs(value(at - dt) + value(at + dt) - 2 * value(at)) / dt;
    }
    for (const at of [0.411, 0.96]) {
      assert.ok(velocityChange(at, (p) => p.hipY) < 0.02, tr.name + ' hip motion');
      assert.ok(velocityChange(at, (p) => p.arc) < 0.05, tr.name + ' gaze motion');
    }
    const release = tr.path?.release ?? (tr.spin === 2 && tr.roll === 1 ? 0.427 : 0.492);
    for (const at of [release, 0.786]) {
      assert.ok(velocityChange(at, (p) => p.roll) < 0.1, tr.name + ' flip onset or catch');
    }
    for (const at of [0.383, 0.785]) {
      assert.ok(velocityChange(at, (p) => p.spin * Math.PI * (tr.spin || 0)) < 0.1, tr.name + ' shove');
    }
    // Tread samples previously dropped off the rail in a single frame.
    assert.ok(velocityChange(0.36675, () => objects[2].position.y) < 0.5, tr.name + ' rear support');
    assert.ok(velocityChange(0.46675, () => objects[1].position.y) < 1.5, tr.name + ' front support');
    const setup = sample(0, null);
    const reset = sample(END, null, false, null, 1);
    for (const i of [1, 2]) {
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(setup[i][k] - reset[i][k]) < 1e-9, tr.name + ' reset');
    }
    // No snap on input, including a failed attempt at the edge of the window.
    for (const at of [first, 0.82, catchEnd]) {
      assert.deepEqual(sample(at, Infinity), sample(at, at));
      assert.deepEqual(sample(0.96, at), sample(0.96, null));
    }
    const early = first - 0.001;
    assert.deepEqual(sample(early, Infinity), sample(early, early, true));
    assert.deepEqual(sample(catchEnd, Infinity), sample(catchEnd, Infinity, 'late'));
    for (const [at, miss] of [
      [early, true],
      [Infinity, 'late'],
    ]) {
      for (const shoe of sample(END, at, miss).slice(1)) {
        assert.ok(shoe[1] < 0.003 && shoe[2] > 0.27, tr.name + ' must step clear');
      }
    }
    // At 50 ms the catching shoe is planted, with the second still descending.
    const t = catchEnd + 0.05;
    const normal = sample(t, null);
    const held = sample(t, Infinity);
    const pressed = sample(t, catchEnd);
    assert.deepEqual(held[0], normal[0]);
    assert.deepEqual(pressed[0], normal[0]);
    for (const i of [1, 2]) {
      assert.ok(held[i][1] - normal[i][1] >= 0.04);
      if (tr.catch === (i === 1 ? 'back' : 'front')) assert.ok(pressed[i][1] - normal[i][1] > 0.005);
      else assert.deepEqual(pressed[i], normal[i]);
    }

    const touch = (time, front, back) => sample(time, Infinity, false, { front, back });
    assert.deepEqual(touch(0.57, 0, 0), sample(0.57, null));
    for (const at of [0.76, 0.83, catchEnd]) {
      const free = touch(at, 0, 0);
      const planted = touch(at, 1, 1);
      const half = touch(at, 0.5, 0.5);
      const [deck, front, back] = planted;
      assert.deepEqual(deck, sample(at, null)[0]);
      assert.deepEqual(touch(at, 1, 0), [deck, front, free[2]]);
      assert.deepEqual(touch(at, 0, 1), [deck, free[1], back]);
      for (const i of [1, 2]) {
        const foot = planted[i];
        assert.ok(free[i][1] - foot[1] > 0.03, 'Each thumb lowers its shoe');
        assert.ok(free[i][2] - foot[2] > 0.05, 'Heelward pullback must be visible from above');
        for (let k = 0; k < 3; k++) assert.ok(Math.abs(half[i][k] - (free[i][k] + foot[k]) / 2) < 1e-9);
        if (at >= 0.83) {
          assert.ok(Math.abs(Math.abs(foot[0] - deck[0]) - 0.182) < 0.002);
          assert.ok(Math.abs(foot[1] - deck[1]) < 0.025);
          assert.ok(Math.abs(foot[2] - deck[2] - (i === 1 ? 0.016 : 0.013)) < 1e-9);
        }
      }
    }
    // Placement follows each shoe independently, including after a shove.
    const bolts = { front: { x: -0.18, z: 0 }, back: { x: 0.18, z: 0 } };
    const tips = { front: { x: -0.345, z: 0.02 }, back: { x: 0.345, z: -0.02 } };
    const landed = (spots, front = 1, back = 1, settle = 0) =>
      sample(settle ? END : 0.96, 0.805, false, { front, back }, settle, spots);
    const centered = landed(bolts);
    const wide = landed(tips);
    assert.deepEqual(centered, landed(null));
    assert.deepEqual(wide[0], centered[0]);
    assert.deepEqual(landed(tips, 0, 0), landed(null, 0, 0));
    assert.deepEqual(landed({ ...bolts, front: tips.front }), [wide[0], wide[1], centered[2]]);
    for (const i of [1, 2]) {
      const direction = (goofy ? -1 : 1) * (i === 1 ? -1 : 1);
      assert.ok(direction * (wide[i][0] - centered[i][0]) > 0.1, tr.name + ' wide catch');
      const resetFoot = landed(tips, 1, 1, 1)[i];
      const baseFoot = landed(null, 1, 1, 1)[i];
      assert.ok(resetFoot.every((v, k) => Math.abs(v - baseFoot[k]) < 1e-9));
    }
    // A failed attempt keeps exactly the two pressures seen on the last frame.
    const partial = { front: 0.38, back: 1 };
    for (const [at, miss, stamp] of [
      [early, true, early],
      [catchEnd, 'late', Infinity],
    ]) {
      assert.deepEqual(sample(at, stamp, miss, partial), touch(at, partial.front, partial.back));
      for (const shoe of sample(END, stamp, miss, partial).slice(1)) {
        assert.ok(shoe[1] < 0.003 && shoe[2] > 0.27);
      }
      assert.deepEqual(sample(END, stamp, miss, partial, 1), sample(END, stamp, miss, null, 1));
    }
  }
}

for (const [idx, tr] of tricks.entries()) {
  const start = (value) => gripStartAt(idx, value);
  assert.equal(start(1), gripStart[idx]);
  assert.equal(start(0), start(0.84));
  assert.equal(start(2), start(1.16));
  for (const goofy of [false, true]) {
    const angle = (flick, at = 0.65) => Math.abs(pose(tr, at, ...objects, { goofy, flick }).roll);
    assert.equal(angle(0.84, 0.51), angle(1.16, 0.51));
    if (tr.roll) {
      assert.ok(angle(0.84) < angle(1) && angle(1) < angle(1.16));
      assert.ok(start(0.84) > start(1) && start(1) >= start(1.16));
      if (!tr.spin) assert.ok(start(0.84) - start(1.16) > 0.06);
    } else assert.equal(start(0.84), start(1.16));
    for (const flick of [0.84, 0.92, 1, 1.08, 1.16]) {
      const first = start(flick);
      assert.ok(!catchReady(tr, first - 0.000002, flick) && catchReady(tr, first, flick));
      assert.ok(angle(flick, first) >= Math.abs(tr.roll || 0) * 2 * Math.PI - 28 * Math.PI / 180);
      let prev = 0;
      for (let ms = 515; ms < 890; ms += 3) {
        const t = ms / 1000;
        const now = angle(flick, t);
        assert.ok(now >= prev && now <= 2 * Math.PI * Math.abs(tr.roll || 0));
        assert.equal(catchReady(tr, t, flick), t >= first);
        prev = now;
      }
    }
  }
}

// Touch pace must change both the wait and the playable interval. Measure
// through the actual geometry test rather than assuming a bolt cue time.
for (const [idx, tr] of tricks.entries()) for (const flick of [0.84, 1, 1.16]) {
  const start = gripStartAt(idx, flick);
  for (const hz of [30, 60, 120])
    for (const margin of [0.16, 0.12]) {
      let earlier = Infinity,
        longer = Infinity;
      for (const rate of [0.1, 0.25, 0.5, 1]) {
        let first = null,
          frame = 0,
          t = 0.15;
        while (t <= catchEnd) {
          if (catchReady(tr, t, flick)) first ??= frame;
          const step = liveTrickRate(idx, t, rate, margin, 1 / hz, flick);
          assert.ok(step > 0 && step <= 1.501);
          if (t >= 0.51 && t + rate / hz < start) assert.equal(step, rate);
          t += step / hz;
          assert.ok(++frame < 6 * hz, 'Touch animation stalled');
        }
        const wait = first / hz,
          width = (frame - first) / hz;
        assert.ok(first && wait < earlier && width < longer, tr.name + ' at ' + rate + '×');
        const target = (catchEnd - start) / rate + margin;
        assert.ok(Math.abs(target - width) < 1 / hz + 0.006);
        const delay = Math.max(0, start - gripStart[idx]) / rate;
        if (rate === 1) assert.ok(wait < 0.59 + delay && width >= 0.21 - delay && width <= 0.41);
        if (rate === 0.5) assert.ok(wait < 0.89 + delay && width >= 0.34 - delay && width <= 0.64);
        earlier = wait;
        longer = width;
      }
    }
}
