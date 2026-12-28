import { Line, runs, frameAt } from './line.js';
import {
  tricks,
  pose,
  catchReady,
  catchEnd,
  catchGrade,
  placementError,
  gripStart,
  liveTrickRate,
} from './motion.js';
import { Object3D, Vector3 } from 'three';
import assert from 'node:assert/strict';

function advanceTo(l, predicate) {
  for (let i = 0; i < 900 && l.state === 'ride' && !predicate(); i++) l.advance(1 / 60, 0);
  assert.ok(predicate(), l.reason || 'Timed out in ' + l.phase);
}
const hold = (steer = 0) => ({ engaged: true, steer });
const correction = (l) => hold(Math.min(0.7, Math.max(-0.7, -l.tilt * 1.65)));
function grip(offset) {
  const front = { x: -0.18 - 0.144 * offset, z: 0.063 * offset };
  const back = { x: 0.18 - 0.144 * offset, z: -0.063 * offset };
  return { front, back, error: placementError(front, back) };
}
const offsets = [0, 0.22, 0.49, 0.85, 1];
const labels = ['Perfect', 'Clean', 'Solid', 'Sketchy'];
for (const run of runs) {
  // Check every obstacle with both input paths. Early and late catches
  // should be judged against the returning grip on that particular trick.
  for (const [touch, rate] of [
    [false, 0.5],
    [true, 0.1],
    [true, 0.25],
    [true, 0.5],
    [true, 1],
  ])
    for (const delay of [0, 0.78, -0.79]) {
      const l = new Line(run.i, touch, undefined, touch, rate);
      const pull = delay < 0 ? 0.02 : delay > 0 ? 1 : 1.6;
      let down,
        readyAt,
        plants = null,
        lastGate = -1;
      for (let i = 0; i < 8000 && l.state === 'ride'; i++) {
        if (l.phase === 'pop') {
          if (lastGate !== l.gate) {
            lastGate = l.gate;
            down = readyAt = plants = null;
            assert.equal(l.caughtAt, null);
            assert.equal(l.plants, null);
            assert.equal(l.placement, null);
            assert.equal(l.catchGrade, null);
            assert.equal(l.t, 0);
          }
          if (touch && l.look < 0.15) {
            down ??= l.clock;
            l.load(Math.min(1, pull, (l.clock - down) * 3));
          }
          if (l.meter().amt >= delay) {
            const d = l.d;
            if (touch) {
              assert.ok(
                down !== null && l.clock - down > 0.65,
                'Too little setup time before ' + l.obstacle.kind,
              );
              assert.equal(l.t, 0.226 * Math.min(1, pull));
              l.load(pull);
              assert.equal(l.t, 0.226 * pull);
              l.press(l.obstacle.call);
              plants = { front: 0, back: 0 };
            } else l.press();
            assert.equal(l.caughtAt, Infinity);
            assert.equal(l.meter(), null);
            const incoming = l.scale;
            l.advance(1 / 120, 0, plants);
            if (touch) assert.ok(Math.abs(l.scale - incoming) < 0.01, 'Speed jumped on launch');
            assert.ok(l.d > d && l.d - d < 0.045, 'Jumped at takeoff');
          }
        } else if (l.phase === 'catch') {
          const ready = catchReady(tricks[l.idx], l.t);
          if (ready) readyAt ??= l.clock;
          const lastMoment = touch && delay > 0;
          if (
            ready &&
            l.t >=
              (lastMoment
                ? catchEnd - 0.019 * liveTrickRate(l.idx, catchEnd, rate, run.catchMargin)
                : 0.805 + delay * 0.067)
          ) {
            if (lastMoment) {
              const available = l.clock - readyAt;
              const expected = (catchEnd - gripStart[l.idx]) / l.trickRate + run.catchMargin;
              assert.ok(
                available >= expected - 0.065 && available <= expected + 0.02,
                tricks[l.idx].name + ' catch available for ' + available.toFixed(3) + ' s',
              );
            }
            const placement = touch ? grip(offsets[l.gate]) : null;
            l.press(placement);
            // Sliding on a rail or replanting must not edit a recorded catch.
            if (placement) placement.front.x = -0.11;
            assert.equal(l.caughtAt, l.t);
            assert.equal(l.phase, 'lock');
            assert.equal(l.needsGrip, touch && l.obstacle.isLong);
          }
        }
        // Reuse the same live object as the touch controls do. Alternate
        // which shoe reaches the bolts first and complete the second later.
        if (plants && readyAt != null) {
          const first = l.gate % 2 ? 'back' : 'front';
          for (const side of ['front', 'back']) {
            if (side === first || l.phase !== 'catch') plants[side] = Math.min(1, plants[side] + 16 / 60);
          }
        }
        const k = Math.abs(l.tilt) > 0.16 ? -Math.sign(l.tilt) : 0;
        const before = l.scale;
        const phase = l.phase;
        const tilt = l.tilt;
        l.advance(1 / 60, touch ? correction(l) : k, plants);
        if (touch && ['catch', 'lock', 'balance'].includes(phase)) {
          // The rolling approach and the hand-driven snap must blend smoothly.
          assert.ok(Math.abs(before - l.scale) < 0.19, 'Speed jumped during ' + phase + ' at ' + l.t);
          assert.ok(Math.abs(tilt - l.tilt) < 0.09, 'Tilt jumped during ' + phase);
        }
      }
      assert.equal(l.state, 'result', l.reason);
      assert.equal(l.tape.results.length, 5);
      assert.equal(l.chain, 5);
      const tape = JSON.parse(JSON.stringify(l.tape));
      const contacts = tape.cues.filter(([, name]) => name === 'land');
      for (const r of tape.results) {
        const a = frameAt(tape, r.apex);
        assert.equal(r.idx, a.idx);
        assert.ok(Math.abs(a.t - 0.636) < 0.03);
        assert.ok(catchReady(tricks[r.idx], r.caughtAt));
        if (touch) assert.ok(Math.abs(frameAt(tape, r.time).t - 0.226 * pull) < 0.002);
        const caught = tape.cues.find(([t, name]) => name === 'catch' && t >= r.time);
        assert.ok(Math.abs(frameAt(tape, caught[0]).t - r.caughtAt) < 0.002);
        if (touch) {
          const placement = grip(offsets[r.gate]);
          assert.deepEqual(r.placement, JSON.parse(JSON.stringify(placement)));
          assert.deepEqual(r.catchGrade, catchGrade(placement.error, r.caughtAt));
          assert.ok(labels.indexOf(r.rating) >= labels.indexOf(r.catchGrade.label));
          assert.deepEqual(frameAt(tape, caught[0]).placement, r.placement);
          assert.deepEqual(a.plants, { front: 0, back: 0 });
          if (delay > 0) {
            assert.deepEqual(frameAt(tape, caught[0] - 0.04).placement, r.placement);
            const first = r.gate % 2 ? 'back' : 'front';
            const second = first === 'front' ? 'back' : 'front';
            const partial = frameAt(tape, caught[0]).plants;
            assert.equal(partial[first], 1);
            assert.equal(partial[second], 0);
            const settling = frameAt(tape, caught[0] + 0.038).plants;
            assert.equal(settling[first], 1);
            assert.ok(settling[second] > 0.5 && settling[second] < 0.7);
          }
          assert.deepEqual(frameAt(tape, caught[0] + 0.1).plants, { front: 1, back: 1 });
        } else {
          assert.equal(a.plants, null);
          assert.equal(a.placement, null);
          assert.equal(r.catchGrade, undefined);
        }
        for (const peak of run.route[r.gate].isLong ? [1, 1.4] : [1]) {
          const [at] = contacts.shift();
          const impact = (offset) => frameAt(tape, at + offset).impact / peak;
          assert.equal(impact(0), 0);
          assert.ok(Math.abs(impact(0.03) - 0.5) < 0.07);
          assert.ok(impact(0.06) > 0.94 && impact(0.06) <= 1);
          assert.ok(Math.abs(impact(0.16) - Math.exp(-0.86)) < 0.01);
        }
      }
      assert.equal(contacts.length, 0);
      assert.equal(frameAt(tape, tape.frames.at(-1)[0]).plants, null);
      assert.equal(frameAt(tape, tape.frames.at(-1)[0]).placement, null);
      const legacy = { frames: tape.frames.map((frame) => frame.slice(0, 17)) };
      assert.equal(frameAt(legacy, tape.results[0].apex).plants, null);
      assert.equal(frameAt(legacy, tape.results[0].apex).placement, null);
      console.log(run.name, touch ? 'touch ' + rate : 'desktop', delay, l.clock.toFixed(2), l.score);
    }

  const b = new Line(run.i);
  b.press();
  assert.equal(b.state, 'miss');
  b.retry();
  advanceTo(b, () => b.state === 'miss');
  assert.equal(b.retries, 2);
  b.retry();
  advanceTo(b, () => b.meter().amt >= 0);
  b.press();
  b.press();
  assert.equal(b.state, 'miss');
  assert.equal(b.miss, true);
  assert.equal(b.caughtAt, b.t);

  const t = new Line(run.i, false, undefined, true);
  const call = t.obstacle.call,
    wrong = (call + 1) % tricks.length;
  t.select(wrong);
  assert.equal(t.idx, call);
  advanceTo(t, () => t.look < 0.15);
  t.load(0.5);
  assert.equal(t.t, 0.113);
  t.load(0);
  assert.equal(t.t, 0);
  t.load(1);
  assert.equal(t.t, 0.226);
  t.load(2);
  assert.equal(t.t, 0.226 * 1.6);
  assert.ok(t.t > 0.334 && t.t < 0.38);
  for (const goofy of [false, true]) {
    const deck = new Object3D();
    const { arc } = pose(tricks[call], t.t, deck, new Object3D(), new Object3D(), { goofy });
    const gap = (x) =>
      new Vector3(x, -0.063, 0).applyQuaternion(deck.quaternion).add(deck.position).y - 0.027;
    assert.equal(arc, 0);
    assert.ok(Math.abs(gap(0.18)) < 1e-6, 'Rear wheels lost contact during snap');
    assert.ok(gap(-0.18) > 0.04, 'Nose did not rise during snap');
  }
  advanceTo(t, () => t.meter().active);
  t.press();
  assert.equal(t.phase, 'pop');
  t.press(wrong);
  assert.equal(t.phase, 'catch');
  advanceTo(t, () => catchReady(tricks[wrong], t.t));
  t.press(grip(0));
  assert.equal(t.phase, 'lock');
  advanceTo(t, () => t.state === 'miss');
  assert.equal(t.reason, 'Wrong trick');
  assert.equal(t.state, 'miss');
  assert.equal(t.score, 0);
  t.retry();
  assert.equal(t.idx, call);
  assert.equal(t.t, 0);
  advanceTo(t, () => t.meter().active);
  t.load(1.6);
  t.press(call);
  advanceTo(t, () => t.t >= 0.61);
  t.press();
  assert.equal(t.reason, 'Early catch');
  assert.equal(t.caughtAt, t.t);
  assert.equal(t.miss, true);
  t.retry();
  assert.equal(t.caughtAt, null);
  advanceTo(t, () => t.meter().active);
  t.load(1.6);
  t.press(call);
  advanceTo(t, () => catchReady(tricks[call], t.t));
  const readyAt = t.clock;
  advanceTo(t, () => t.state === 'miss');
  const duration = t.clock - readyAt;
  const expected = (catchEnd - gripStart[call]) / t.trickRate + run.catchMargin;
  assert.ok(Math.abs(duration - expected) < 0.022);
  console.log(run.name, 'touch catch', duration.toFixed(3) + ' s');
  assert.equal(t.miss, 'late');
  assert.equal(t.caughtAt, Infinity);
  assert.ok(t.t > catchEnd && t.t <= catchEnd + 1 / 120);
}

// Isolate placement from launch timing, catch timing and rail steering.
// A sketchy catch still lands and chains, but earns fewer trick points.
for (const run of runs) {
  const results = offsets.map((offset) => {
    const l = new Line(run.i, false, undefined, true);
    advanceTo(l, () => l.meter().amt >= 0);
    l.load(1.6);
    l.press(l.idx);
    advanceTo(l, () => l.t >= 0.805);
    l.press(grip(offset));
    for (let i = 0; i < 300 && l.phase !== 'land' && l.state === 'ride'; i++)
      l.advance(1 / 60, correction(l), { front: 1, back: 1 });
    assert.equal(l.chain, 1, l.reason);
    return l.tape.results[0];
  });
  assert.deepEqual(
    results.map((r) => r.rating),
    [...labels, 'Sketchy'],
  );
  for (const [i, r] of results.entries()) {
    assert.equal(r.pop, results[0].pop);
    assert.equal(r.caughtAt, results[0].caughtAt);
    assert.equal(r.control, results[0].control);
    if (i) assert.ok(r.pts < results[i - 1].pts);
  }
  console.log(
    run.name,
    'same timing, wider catches',
    results.map((r) => r.pts),
  );
}

for (const [idx, tr] of tricks.entries()) {
  for (const early of [false, true]) {
    const l = new Line(0);
    l.select(idx);
    advanceTo(l, () => l.meter().active);
    l.press();
    advanceTo(l, () => (early ? l.t >= 0.627 : catchReady(tr, l.t)));
    l.press();
    assert.equal(l.state, early ? 'miss' : 'ride', tr.name);
    assert.equal(l.caughtAt, l.t);
  }
}

// Isolate every long obstacle. Use a real pop and an early valid catch so the
// lock lasts long enough to verify that regrip time starts only at landing.
const heldFeet = { front: 1, back: 1 };
const missing = { engaged: false, steer: 1 };
function landOn(run, gate) {
  const l = new Line(run.i, false, undefined, true);
  l.gate = gate;
  l.d = l.obstacle.takeoff - l.speed * 0.4;
  l.begin();
  advanceTo(l, () => l.meter().amt >= 0);
  l.load(1.6);
  l.press(l.obstacle.call);
  advanceTo(l, () => catchReady(tricks[l.idx], l.t));
  l.press();
  assert.equal(l.phase, 'lock');
  assert.ok(l.needsGrip);
  assert.equal(l.tilt, 0);
  while (l.phase === 'lock') {
    const prev = l.tilt;
    l.advance(1 / 120, missing, heldFeet);
    assert.ok(Math.abs(l.tilt - prev) < 0.04, 'Abrupt tilt at landing');
  }
  assert.equal(l.phase, 'balance');
  assert.equal(l.gripLost, 0);
  assert.ok(l.needsGrip);
  assert.ok(Math.abs(l.tilt) > 0 && Math.abs(l.tilt) < 0.25);
  return l;
}
for (const run of runs) {
  for (const [gate, spot] of run.route.entries()) {
    if (!spot.isLong) continue;

    const missed = landOn(run, gate);
    missed.advance(0.37, missing, heldFeet);
    assert.equal(missed.state, 'ride');
    assert.equal(missed.lean, 0, 'A missing thumb must not steer');
    missed.advance(0.02, missing, heldFeet);
    assert.equal(missed.state, 'miss');
    assert.equal(missed.reason, 'Lost contact');
    assert.ok(!missed.needsGrip);
    missed.retry();
    assert.equal(missed.gripLost, 0);

    const lost = landOn(run, gate);
    lost.advance(0.3, correction(lost), heldFeet);
    lost.advance(0.4, undefined, heldFeet);
    assert.equal(lost.reason, 'Lost contact');

    const still = landOn(run, gate);
    still.advance(1.8, hold(0.03), heldFeet);
    assert.equal(still.lean, 0);
    assert.equal(still.reason, 'Lost balance', 'Holding without correcting must not clear ' + spot.kind);

    const recovered = landOn(run, gate);
    recovered.advance(0.27, missing, heldFeet);
    assert.equal(recovered.state, 'ride');
    assert.ok(recovered.gripLost > 0.25);
    for (let i = 0; i < 120 && recovered.phase === 'balance' && recovered.state === 'ride'; i++) {
      recovered.advance(1 / 60, correction(recovered), heldFeet);
      assert.equal(recovered.gripLost, 0);
    }
    assert.equal(recovered.phase, 'release', recovered.reason);
    assert.ok(!recovered.needsGrip);
    recovered.advance(0.45, missing);
    assert.equal(recovered.state, 'ride');
    assert.equal(recovered.tape.results.length, 1);
    console.log(run.name, spot.kind, 'grip, drift and recovery passed');
  }
}

// The line clock owns travel and regrip. Only a live trick takes the
// selected rate, including after a retry at the same pop marker.
for (const run of runs) {
  for (const load of [0.04, 1.6]) {
    let previousReady = Infinity,
      previousWindow = Infinity;
    for (const rate of [0.1, 0.25, 0.5, 1]) {
      const l = new Line(run.i, true, undefined, true, rate);
      advanceTo(l, () => l.meter().active);
      l.load(load);
      const call = l.obstacle.call;
      l.press(call);
      const launch = l.clock;
      advanceTo(l, () => catchReady(tricks[call], l.t));
      const open = l.clock;
      advanceTo(l, () => l.state === 'miss');
      const time = open - launch,
        width = l.clock - open;
      assert.ok(time < previousReady && width < previousWindow);
      assert.ok(Math.abs(width - ((catchEnd - gripStart[call]) / rate + run.catchMargin)) < 0.025);
      if (rate >= 0.5)
        assert.ok(time < 1.05 && width < 0.64, run.name + ' ' + rate + ' ' + time + ' ' + width);
      previousReady = time;
      previousWindow = width;
      l.retry();
      assert.equal(l.trickRate, rate);
    }
  }
}

// The suggested move in Own line is only a bonus. Exercise all 120
// combinations of gesture and spot, including catches on returning grip.
for (const run of runs) {
  for (const [gate, spot] of run.route.entries()) {
    for (const [idx, trick] of tricks.entries()) {
      const l = new Line(run.i, !!(idx % 2), undefined, true, 1, true);
      l.gate = gate;
      l.d = spot.takeoff - l.speed * 0.3;
      l.begin();
      advanceTo(l, () => l.meter().amt >= 0);
      l.press(99);
      assert.equal(l.phase, 'pop');
      const flick = idx % 2 ? 1.16 : 0.84;
      l.press(idx, flick);
      assert.equal(l.phase, 'catch');
      assert.equal(l.idx, idx);
      advanceTo(l, () => catchReady(trick, l.t, flick));
      l.signal('plantBack');
      l.press({ ...grip(0), last: 'front' });
      assert.equal(l.phase, 'lock');
      while (l.state === 'ride' && !l.tape.results.length && l.clock < 8)
        l.advance(1 / 60, correction(l), heldFeet);
      const r = l.tape.results[0];
      assert.equal(r?.idx, idx, l.reason);
      assert.equal(r.flick, flick);
      assert.ok(l.tape.cues.some(([, cue]) => cue === 'catchFront'));
      assert.equal(l.tape.creative, true);
    }
    if (!spot.isLong) continue;
    const pitch = [-1, 1].map((dir) => {
      const l = landOn(run, gate);
      l.advance(0.36, hold(0.32 * dir), heldFeet);
      assert.equal(l.state, 'ride');
      const amount = l.manual;
      l.advance(0.4, missing, heldFeet);
      const tape = l.missedSpot();
      assert.match(tape.miss.reason, /^Lost (contact|balance)$/);
      assert.ok(Math.abs(frameAt(tape, l.startBal + 0.36).manual - amount) < 0.003);
      return amount;
    });
    if (spot.kind === 'rail') assert.deepEqual(pitch, [0, 0]);
    else assert.ok(pitch[0] >= 0.72 && pitch[1] <= 1.28 && pitch[1] - pitch[0] > 0.08);
  }
}
console.log('Own line, 120 trick and spot combinations, manual pitch and replay passed');

// On the same First Light gap, round-trip two different choices through
// complete saved replays, not just the single-obstacle simulation.
for (const goofy of [false, true]) {
  for (const choice of [0, 2]) {
    const l = new Line(0, goofy, undefined, true, 0.5, true);
    const hovering = { front: 0, back: 0 };
    for (let i = 0; i < 3000 && l.state === 'ride'; i++) {
      if (l.phase === 'pop' && l.meter().amt >= 0) {
        l.load(1);
        l.press(l.gate === 1 ? choice : l.obstacle.call, 1.08);
      } else if (l.phase === 'catch' && l.t >= 0.805 && catchReady(tricks[l.idx], l.t, l.flick)) {
        l.signal('plantBack');
        l.press({ ...grip(0), last: 'front' });
      }
      l.advance(1 / 60, correction(l), l.phase === 'catch' ? hovering : heldFeet);
    }
    assert.equal(l.state, 'result', l.reason);
    const tape = JSON.parse(JSON.stringify(l.tape));
    assert.equal(tape.goofy, goofy);
    assert.equal(tape.results.length, 5);
    const gap = tape.results[1];
    assert.equal(gap.idx, choice);
    const f = frameAt(tape, gap.apex);
    assert.equal(f.gate, 1);
    assert.equal(f.idx, choice);
    assert.equal(f.flick, 1.08);
    assert.deepEqual(f.plants, hovering);
    const deck = new Object3D(), front = new Object3D(), back = new Object3D();
    pose(tricks[f.idx], f.t, deck, front, back, { ...f, goofy: tape.goofy, caughtAt: Infinity });
    assert.ok(deck.position.y > 0.25 && front.position.y > deck.position.y && back.position.y > deck.position.y);
    const [caught] = tape.cues.find(([at, cue]) => at > gap.apex && cue === 'catchFront');
    const landed = frameAt(tape, caught + 0.12);
    assert.deepEqual(landed.plants, heldFeet);
    assert.deepEqual(landed.placement, gap.placement);
    assert.ok(Math.abs(frameAt(tape, caught).t - gap.caughtAt) < 0.002);
  }
}
console.log('First Light gap kickflip and tre replay passed in regular and goofy');

// Simulate a late second foot at the next checkpoint. A temporary clip
// needs the original clock, partial catch and cues, but no earlier landings.
{
  const l = new Line(0, true, undefined, true, 0.5, true);
  const launch = (idx) => {
    advanceTo(l, () => l.meter().amt >= 0);
    l.press(idx, 1.13);
    advanceTo(l, () => l.t >= 0.805);
  };
  launch(4);
  l.signal('plantFront');
  l.press({ ...grip(0), last: 'back' });
  advanceTo(l, () => l.gate === 1);
  const score = l.score;
  assert.ok(score > 0);
  assert.ok(l.tape.cues.some(([, cue]) => cue === 'catchBack'));
  assert.equal(frameAt(l.tape, l.tape.results[0].apex).flick, 1.13);
  const checkpoint = l.mark.clock;
  launch(0);
  l.signal('plantFront');
  l.retry(true);
  assert.equal(l.gate, 1);
  assert.equal(l.chain, 1);
  assert.equal(l.score, score);
  assert.equal(l.retries, 0);
  assert.equal(l.tape.cues.filter(([, cue]) => cue === 'plantFront').length, 1);
  launch(1);
  const apex = l.apex;
  l.signal('plantFront');
  const contact = { front: grip(0).front, back: null };
  while (l.state === 'ride') l.advance(1 / 60, 0, { front: 1, back: 0 });
  const clip = l.missedSpot(contact);
  assert.ok(Math.abs(clip.frames[0][0] - checkpoint) < 0.0001);
  assert.ok(clip.cues.every(([at]) => at >= checkpoint));
  assert.equal(clip.cues.at(-1)[1], 'bail');
  assert.equal(clip.miss.reason, 'Missed the catch');
  assert.equal(clip.miss.miss, 'late');
  assert.equal(frameAt(clip, apex).flick, 1.13);
  assert.equal(frameAt(clip, checkpoint).flick, 1);
  assert.equal(frameAt(clip, clip.miss.at).placement, contact);
  assert.deepEqual(frameAt(clip, clip.miss.at).plants, { front: 1, back: 0 });
  l.retry();
  assert.equal(l.clock, checkpoint);
  assert.equal(l.score, score);
  assert.equal(l.flick, 1);
  assert.equal(l.tape.results.length, 1);
  assert.ok(!l.tape.cues.some(([, cue]) => cue === 'bail'));
  assert.equal(l.missedSpot(), null);
  launch(4);
  l.press(grip(0));
  advanceTo(l, () => l.gate === 2);
  assert.ok(l.tape.results[1].pts < score, 'Consecutive Ollie loses repeat points and gap call bonus');
  assert.equal(frameAt(clip, apex).idx, 1, 'Retry must leave missed trick intact');
}
console.log('Failed-spot clip, split catch, retry isolation and repeat scoring passed');

// Run the real Street input path through every call. In particular a full
// shove and a double each pass through another legal landing on the way.
function launchFree(l, input) {
  advanceTo(l, () => l.meter().amt >= 0);
  l.load(1.4);
  const call = l.obstacle.call;
  l.press({ spin: 0, roll: 0 });
  l.impulse(input);
  assert.equal(l.idx, call);
  assert.equal(l.phase, 'catch');
  assert.equal(l.move, null);
  assert.equal(l.plant('front'), false);
  assert.equal(l.press(grip(0)), false);
  const incoming = l.scale;
  l.advance(1 / 120, 0);
  assert.ok(Math.abs(l.scale - incoming) < 0.01, 'Speed jumped on launch');
  advanceTo(l, () => l.t >= 0.42);
  l.impulse({ spin: 9, roll: 9 });
  assert.deepEqual(l.flight.input, input, 'No steering after release');
}
function catchFree(l, spin, roll, offset = 0) {
  advanceTo(l, () => l.flight.ready && Math.round(l.flight.spin) === spin &&
    Math.round(l.flight.roll) === roll);
  const score = l.score;
  assert.equal(l.plant('front'), true);
  l.advance(1 / 60, 0, { front: 1, back: 0 });
  assert.equal(l.flight.checked, true);
  l.press({ ...grip(offset), last: 'back' });
  assert.equal(l.phase, 'lock');
  assert.equal(l.score, score, 'Wait for touchdown before scoring');
  assert.equal(l.move.key, (l.nollie ? 'n:' : '') + spin + ':' + roll);
}
function rideOut(l) {
  const gate = l.gate;
  while (l.state === 'ride' && l.gate === gate && l.clock < 120)
    l.advance(1 / 60, correction(l), heldFeet);
  assert.equal(l.gate, gate + 1, l.reason);
  assert.equal(l.flight, null);
  return l.tape.results[gate];
}

// Pop late into a short run-up, then early on the next spot. The hands
// must have time to load before the marker enters the displayed band.
for (const run of runs) {
  const oldLimit = [0.157, 0.121, 0.091][run.i];
  assert.ok(run.pop > oldLimit * 1.3);
  for (const sign of [-1, 1]) {
    const l = new Line(run.i, sign < 0, undefined, true, 1);
    for (const [gate, spot] of run.route.entries()) {
      advanceTo(l, () => l.look < 0.15);
      const setup = l.clock;
      advanceTo(l, () => l.meter().active);
      assert.ok(l.clock - setup >= 0.65, run.name + ' ' + spot.kind + ' setup');
      const side = gate % 2 ? -sign : sign;
      advanceTo(l, () => l.meter().amt >= side * 0.9);
      const m = l.meter();
      assert.ok(side * m.dt > oldLimit && Math.abs(m.progress - m.center) <= m.width);
      const { spin = 0, roll = 0 } = tricks[spot.call];
      l.load(1.4);
      l.press({ spin, roll });
      assert.equal(l.phase, 'catch', l.reason);
      catchFree(l, spin, roll);
      const result = rideOut(l);
      assert.equal(result.pop, Math.round(m.dt * run.speed * 100));
    }
    const miss = new Line(run.i, false, undefined, true);
    miss.d = miss.obstacle.takeoff + sign * (run.pop + 0.001) * run.speed;
    assert.equal(miss.meter().active, false);
    miss.press({ spin: 0, roll: 0 });
    assert.equal(miss.reason, sign < 0 ? 'Early pop' : 'Late pop');
  }
}

// A real kickflip still lights up at the same grip angle. Touch it just
// after the previous window closed and stagger the feet by more than the
// original first-foot hold. Both allowances work at every cap and speed.
for (const run of runs) for (const hz of [30, 60, 120]) for (const rate of [0.1, 0.25, 0.5, 1]) {
  const l = new Line(run.i, false, undefined, true, rate, true);
  launchFree(l, { spin: 0, roll: 1 });
  const { from, to } = l.flight.passes[0];
  while (l.t < from && l.state === 'ride') {
    assert.equal(l.flight.ready, false);
    l.advance(1 / hz);
  }
  assert.ok(l.flight.ready && l.t < from + rate / hz);
  const previous = (to - from) / rate + run.catchMargin;
  for (let i = 0; i < Math.ceil((previous + 0.01) * hz); i++) l.advance(1 / hz);
  assert.ok(l.flight.ready && l.plant('back'));
  for (let i = 0; i < Math.ceil((0.1 / rate + 0.025) * hz); i++) l.advance(1 / hz);
  assert.ok(l.flight.ready && l.flight.checked);
  l.press({ ...grip(1), last: 'front' });
  assert.equal(l.phase, 'lock');
  assert.equal(rideOut(l).rating, 'Sketchy');
}
console.log('Street pop edges and staggered free catches passed at all caps and speeds');

for (const run of runs) for (const goofy of [false, true]) for (const rate of [0.1, 0.5, 1]) {
  const l = new Line(run.i, goofy, undefined, true, rate);
  for (const spot of run.route) {
    const { spin = 0, roll = 0 } = tricks[spot.call];
    launchFree(l, { spin, roll });
    catchFree(l, spin, roll);
    const r = rideOut(l);
    assert.equal(r.idx, spot.call);
    assert.equal(r.move.name, tricks[spot.call].name);
    assert.equal(r.move.value, [360, 400, 620, 315, 250, 490, 495, 675][spot.call]);
  }
  advanceTo(l, () => l.state === 'result');
  const tape = JSON.parse(JSON.stringify(l.tape));
  for (const r of tape.results) {
    assert.equal(frameAt(tape, r.time).flight.caught, false);
    assert.ok(frameAt(tape, r.apex).flight);
    const [at] = tape.cues.find(([at, c]) => at >= r.time && c === 'catchBack');
    const f = frameAt(tape, at);
    assert.equal(f.flight.caught, true);
    assert.equal(f.flight.caughtSpin, r.move.spin);
    assert.equal(f.flight.caughtRoll, r.move.roll);
    assert.deepEqual(f.placement, r.placement);
  }
}
console.log('All Street calls landed and replayed at three speeds in both stances');

for (const creative of [false, true]) {
  const l = new Line(0, true, undefined, true, 1, creative);
  launchFree(l, { spin: -1, roll: 1 });
  catchFree(l, -1, 1);
  if (!creative) {
    advanceTo(l, () => l.state === 'miss');
    assert.equal(l.reason, 'Wrong trick');
    assert.match(l.hint, /catch .*Hardflip.*Ollie/);
    assert.equal(l.score, 0);
    assert.equal(l.tape.results.length, 0);
    const clip = l.missedSpot();
    l.retry();
    assert.equal(l.flight, null);
    assert.equal(frameAt(clip, clip.miss.at).flight.caughtSpin, -1);
    assert.equal(clip.miss.move.name, 'Hardflip');
    continue;
  }
  const r = rideOut(l);
  assert.equal(r.move.name, 'Hardflip');
  assert.equal(r.idx, -1);
  assert.equal(l.reverse, true);
  // Catching the same motion on an earlier pass changes both recognition
  // and scoring. The first kickflip matches the gap call in Own line.
  launchFree(l, { spin: 0, roll: 2 });
  catchFree(l, 0, 1);
  const gap = rideOut(l);
  assert.equal(gap.move.name, 'Kickflip');
  assert.ok(gap.pts > 360, 'Call bonus survives a first-pass catch');
  assert.equal(frameAt(l.tape, gap.apex).flight.input.roll, 2);
  launchFree(l, { spin: -3, roll: -2 });
  catchFree(l, -3, -2, 1);
  const grind = rideOut(l);
  assert.equal(grind.move.key, '-3:-2');
  assert.equal(grind.rating, 'Sketchy');
  assert.ok(grind.control > 0);
  assert.equal(l.reverse, false);
  launchFree(l, { spin: 0, roll: 2 });
  advanceTo(l, () => l.flight.ready);
  assert.ok(l.plant('back'));
  l.unplant();
  assert.equal(l.flight.checked, false);
  catchFree(l, 0, 2);
  assert.equal(rideOut(l).move.name, 'Double kickflip');
  launchFree(l, { spin: -0.58, roll: 0 });
  advanceTo(l, () => l.state === 'miss');
  assert.equal(l.reason, 'Missed the catch');
  assert.match(l.hint, /Under-rotated.*FS .*°/);
  const clip = l.missedSpot();
  const last = frameAt(clip, clip.miss.at);
  assert.equal(last.flight.caught, false);
  assert.ok(Math.abs(last.flight.spin - l.flight.spin) < 0.0001);
}
console.log('Own line signed combinations, intermediate catches, wrong calls and measured misses passed');

// Novel moves share idx -1. Repeating a signed rotation loses 20%, while
// changing the spin direction with the same flick earns full credit.
const secondScores = [-1, 1].map((firstSpin) => {
  const l = new Line(0, false, undefined, true, 1, true);
  for (const spin of [firstSpin, -1]) {
    launchFree(l, { spin, roll: -1 });
    catchFree(l, spin, -1);
    assert.equal(rideOut(l).idx, -1);
  }
  return l.tape.results[1].pts;
});
assert.ok(Math.abs(secondScores[0] - 0.8 * secondScores[1]) < 1);
console.log('Own line repeat penalty distinguishes frontside and backside signed combinations');

// A line can switch pop ends between spots. Scrubbing must preserve each
// recorded stance and the final ride-out even after a settings change.
{
  const l = new Line(0, false, undefined, true, 1, true);
  for (const nose of [true, false, true, false, true]) {
    l.nollie = nose;
    launchFree(l, { spin: 2, roll: 1 });
    catchFree(l, 2, 1);
    const result = rideOut(l);
    assert.equal(result.move.name, nose ? 'Nollie tre flip' : 'Tre flip');
    assert.equal(result.move.key, nose ? 'n:2:1' : '2:1');
  }
  advanceTo(l, () => l.state === 'result');
  const tape = JSON.parse(JSON.stringify(l.tape));
  for (const [i, r] of tape.results.entries())
    assert.equal(frameAt(tape, r.apex).nollie, !(i % 2));
  assert.equal(frameAt(tape, l.clock).nollie, true);
}
