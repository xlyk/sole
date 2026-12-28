import assert from 'node:assert/strict';
import { Object3D, Vector3 } from 'three';
import { tricks, pose, catchEnd, catchGrade, demoContacts, END } from './motion.js';
import {
  createFlight, updateImpulse, advanceFlight, checkFoot, releaseFoot, secureFlight, missFlight,
} from './flight.js';

function near(a, b, epsilon = 1e-7) {
  assert.ok(Math.abs(a - b) < epsilon, a + ' != ' + b);
}
const rates = [0.1, 0.25, 0.5, 1];
const double = { spin: 0, roll: 2 };
const launch = createFlight({ spin: 0, roll: 0 }, 0.33);
assert.equal(launch.passes[0].from, 0.67);
assert.ok(updateImpulse(launch, double));
assert.equal(launch.passes.length, 2);
advanceFlight(launch, 0.12, 1);
assert.equal(updateImpulse(launch, { spin: -1, roll: 0 }), false);
assert.deepEqual(launch.input, double);
assert.equal(checkFoot(launch), false);
assert.equal(secureFlight(launch), false);

// In Street, a moving approach blends into the launch without changing
// the airborne angular speeds or the time scale of the catch window.
const moving = createFlight(double);
advanceFlight(moving, 0.05, 0.5, 0.12, { from: 0.4, blend: 0 });
near(moving.t, 0.02);
advanceFlight(moving, 0.05, 0.5, 0.12, { from: 0.4, blend: 1 });
near(moving.t, 0.095);

function play(input, pass, rate, hz) {
  const f = createFlight(input);
  for (let n = 0; f.t < catchEnd; n++) {
    assert.ok(n < hz * 12);
    advanceFlight(f, 1 / hz, rate);
    if (!f.ready || f.pass !== pass) continue;
    assert.ok(f.hadPass);
    assert.ok(!secureFlight(f));
    assert.ok(checkFoot(f));
    advanceFlight(f, 0.05, rate);
    assert.ok(f.ready && f.checked);
    const when = f.t;
    assert.ok(secureFlight(f));
    assert.equal(f.t, when);
    assert.equal(f.spin, f.contactSpin);
    assert.equal(f.roll, f.contactRoll);
    assert.ok(!f.checked && !f.ready);
    assert.ok(!secureFlight(f));
    assert.ok(Math.abs(f.timing) <= 1);
    assert.ok(['Perfect', 'Clean'].includes(catchGrade(0, 0.805 + 0.085 * f.timing).label));
    assert.equal(advanceFlight(f, 12, rate), END);
    assert.equal(f.spin, f.caughtSpin);
    assert.equal(f.roll, f.caughtRoll);
    return [f.caughtSpin, f.caughtRoll];
  }
  assert.fail('No pass ' + pass + ' at ' + hz + ' Hz for ' + JSON.stringify(input));
}

// One gesture can land different tricks. Test both the normal and the
// reverse spin/flip directions, including ratios with no earlier catch.
for (const rate of rates) {
  for (const hz of [30, 60, 120, 144]) {
    assert.deepEqual(play(double, 0, rate, hz), [0, 1]);
    assert.deepEqual(play(double, 1, rate, hz), [0, 2]);
    assert.deepEqual(play({ spin: -2, roll: -2 }, 0, rate, hz), [-1, -1]);
    assert.deepEqual(play({ spin: -2, roll: -2 }, 1, rate, hz), [-2, -2]);
    assert.deepEqual(play({ spin: 2, roll: 1 }, 0, rate, hz), [2, 1]);
    assert.deepEqual(play({ spin: -3, roll: 4 }, 0, rate, hz), [-3, 4]);
    assert.deepEqual(play({ spin: 5, roll: -6 }, 0, rate, hz), [5, -6]);
    assert.deepEqual(play({ spin: 0, roll: 0 }, 0, rate, hz), [0, 0]);
  }
  const single = createFlight({ spin: 0, roll: 1 }, 0.6);
  const { from, to } = single.passes[0];
  // No preemptive slowdown. Only the physically aligned interval receives
  // the wall-time assist, so a fast launch cannot skip a narrow opening.
  advanceFlight(single, (from - 0.601) / rate, rate);
  near(single.t, from - 0.001);
  assert.ok(!single.ready);
  advanceFlight(single, (to - from + 0.002) / rate + 0.16, rate);
  near(single.t, to + 0.001, 2e-6);
  assert.ok(single.hadPass && !single.ready);
}

const f = createFlight(double, 0.598);
assert.ok(checkFoot(f));
const free = createFlight(double, f.t);
advanceFlight(f, 0.065, 1);
advanceFlight(free, 0.065, 1);
assert.ok(f.roll < free.roll);
assert.ok(releaseFoot(f));
assert.ok(f.ready && !f.checked && !secureFlight(f));
assert.ok(checkFoot(f));
advanceFlight(f, 0.036, 1);
assert.ok(!f.checked && !secureFlight(f));
assert.ok(checkFoot(f));
advanceFlight(f, 0.19, 1);
assert.ok(!f.ready && !f.checked);
assert.ok(f.roll > 1 && f.roll < 2);
const saved = JSON.parse(JSON.stringify(f));
advanceFlight(f, 0.17, 1);
advanceFlight(saved, 0.17, 1);
assert.deepEqual(f, saved);
assert.ok(f.ready && checkFoot(f) && secureFlight(f));
assert.equal(f.caughtRoll, 2);

const unaligned = createFlight({ spin: 0.315, roll: -0.731 });
assert.deepEqual(unaligned.passes, []);
advanceFlight(unaligned, 0.9, 1);
assert.ok(!unaligned.hadPass && !unaligned.ready);
assert.ok(unaligned.spin > 0.315 && unaligned.roll < -0.731);
const bail = createFlight(double, 0.601);
assert.ok(checkFoot(bail));
missFlight(bail);
assert.ok(!bail.ready && !bail.checked && bail.hadPass);
advanceFlight(bail, 0.2, 1);
assert.ok(bail.roll > 2 && !bail.ready && !checkFoot(bail));

// Sweep both axes continuously. Check catch eligibility against the
// actual displayed board angles, including deliberate fractional inputs.
for (const [spin, roll] of [[-2.13, 1.06], [0, -4.039], [3.82, 0], [-7.5, -3.75], [0.08, 0.09]]) {
  const input = { spin, roll };
  const exact = createFlight(input, 0.8);
  near(exact.spin, spin);
  near(exact.roll, roll);
  for (let ms = 560; ms <= 890; ms++) {
    const t = ms / 1000, frame = createFlight(input, t);
    const onAxis = Math.abs(frame.spin - Math.round(frame.spin)) * 180 <= 15 + 1e-8;
    const up = Math.abs(frame.roll - Math.round(frame.roll)) * 360 <= 28 + 1e-8;
    const extended = t >= 0.67 || !!(Math.round(frame.spin) || Math.round(frame.roll));
    assert.equal(frame.ready, onAxis && up && extended);
  }
}

for (const [spin, roll] of [[1, 0], [-1, 1], [4, -3], [-5, 6], [0.37, -0.521]]) {
  const input = { spin, roll };
  for (const ms of [334, 411, 497, 515, 548, 597, 685, 745, 799, 889]) {
    const t = ms / 1000, flight = createFlight(input, t);
    const stance = (goofy) => {
      const objects = [new Object3D(), new Object3D(), new Object3D()];
      const p = pose(tricks[0], t, ...objects, { goofy, flight, caughtAt: Infinity });
      near(p.roll, flight.roll * 2 * Math.PI);
      near(p.spin, flight.spin);
      return objects;
    };
    const regular = stance(false), goofy = stance(true);
    for (let i = 0; i < 3; i++) {
      const a = regular[i], b = goofy[i];
      near(a.position.x, -b.position.x);
      near(a.position.y, b.position.y);
      near(a.position.z, b.position.z);
      const n = new Vector3(0, 1, 0).applyQuaternion(a.quaternion);
      const m = new Vector3(0, 1, 0).applyQuaternion(b.quaternion);
      near(n.x, -m.x);
      near(n.y, m.y);
      near(n.z, m.z);
    }
  }
}
// A nose pop reverses the jobs of the shoes without reversing travel, the
// print on the board, or which physical foot responds to a catch.
for (const goofy of [false, true]) for (const nollie of [false, true]) {
  const deck = new Object3D(), front = new Object3D(), back = new Object3D();
  const pop = nollie ? front : back;
  const sign = goofy ? -1 : 1;
  function sample(tr, t, extra) {
    pose(tr, t, deck, front, back, { goofy, nollie, ...extra });
    assert.ok(front.position.x * sign < 0 && back.position.x * sign > 0);
    return pop.position.clone();
  }
  for (const tr of tricks) {
    sample(tr, 0);
    assert.ok(Math.abs(pop.position.x) > 0.30);
    near(new Vector3(-1, 0, 0).applyQuaternion(deck.quaternion).x, -sign);
    sample(tr, 0.411);
    const rise = new Vector3(-1, 0, 0).applyQuaternion(deck.quaternion).y;
    assert.ok(nollie ? rise < -0.5 : rise > 0.5, 'Wrong end popped');
    const contact = demoContacts(tr, nollie);
    near(contact.front, demoContacts(tr)[nollie ? 'back' : 'front']);
    near(contact.back, demoContacts(tr)[nollie ? 'front' : 'back']);
    if (!tr.spin) continue;
    // The first half moves mostly across the rail, the finish lengthwise.
    // Check both sides of the deck and every authored scoop.
    for (const side of [0, -1, 1]) {
      const [a, b, c] = [0.425, 0.47, 0.538].map(t =>
        sample(tr, t, { flight: side ? createFlight({ spin: side * tr.spin, roll: tr.roll || 0 }, t) : null }));
      const across = (b.z - a.z) / (c.z - a.z);
      const along = (b.x - a.x) / (c.x - a.x);
      assert.ok((c.z - a.z) * (side || 1) > 0.12 && across - along > 0.3, tr.name + ' scoop arc');
    }
  }
  const flight = createFlight({ spin: 1, roll: 1 }, 0.8);
  const placement = { front: { x: -0.30, z: 0.07 }, back: { x: 0.29, z: -0.07 } };
  for (const lead of [true, false]) {
    const plants = { front: Number(lead), back: Number(!lead) };
    sample(tricks[5], 0.8, { flight, plants, placement });
    const shoe = lead ? front : back;
    assert.ok(Math.abs(shoe.position.x) > 0.25);
    const across = shoe.position.z - deck.position.z;
    assert.ok(lead ? across > 0.05 : across < -0.02);
    assert.ok((lead ? back : front).position.y > shoe.position.y + 0.1);
  }
}
console.log('Free rotation, repeated catches, speed, braking, curved scoops and nose/tail poses passed.');
