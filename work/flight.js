// A live board stays in the rider's frame even when the deck swaps ends.
// spin: signed half-turns (+ backside). roll: signed full flips (+ kick).
// Never wrap either accumulator or derive completed turns from a quaternion.
import { clamp, smooth, mix, END, catchEnd, pitchAt } from './motion.js';

const snap = 0.411, brush = 0.462, released = 0.54, wheels = 0.96;
const spinTolerance = 15 / 180, rollTolerance = 28 / 360;
const tick = 1 / 120;
const yawClear = 0.56, ollieClear = 0.67;

// Integrate the two angular impulses. The tail starts first. As the front
// shoe slides off the grip, both axes enter the same free-flight regime.
// The player's strength multiplies a velocity envelope, not a target angle.
// One unit turns once by 800 ms and keeps rotating beyond that instant.
const velocity = 4.05;
const drag = 2 * (velocity - 0.75 / 0.26) / 0.26;
function travel(t, start = snap) {
  if (t <= start) return 0;
  if (t < released) {
    // Ramp from rest, matching the free angular velocity at release.
    const span = released - start;
    const u = (t - start) / span;
    return u * u * (0.25 * (3 - 2 * u) + velocity * span * (u - 1));
  }
  const dt = Math.min(t, wheels) - released;
  return 0.25 + dt * (velocity - 0.5 * drag * dt);
}

function timeAt(distance) {
  // Stable inverse of the free-flight integral above.
  const d = distance - 0.25;
  return released + (2 * d) / (velocity + Math.sqrt(velocity ** 2 - 2 * drag * d));
}

// Enumerate actual intersections of the two angular tolerances. A swept
// interval test keeps a fast pass visible even if it's shorter than one
// display frame. Never stretch time before there is a valid grip to catch.
function openings({ spin, roll }) {
  const windows = [];
  const a = Math.abs(spin), b = Math.abs(roll);
  const end = travel(catchEnd), start = travel(yawClear);
  const ds = a ? spinTolerance / a : Infinity;
  const dr = b ? rollTolerance / b : Infinity;
  let i = Math.max(0, Math.ceil(a * start - spinTolerance));
  let j = Math.max(0, Math.ceil(b * start - rollTolerance));
  while (i <= a * end + spinTolerance && j <= b * end + rollTolerance) {
    const u = a ? i / a : 0;
    const v = b ? j / b : 0;
    const low = Math.max(start, u - ds, v - dr, !i && !j ? travel(ollieClear) : 0);
    const high = Math.min(end, u + ds, v + dr);
    if (high > low + 1e-8) {
      const from = timeAt(low), to = Math.min(catchEnd, timeAt(high));
      // Centre of best simultaneous alignment. Pure ollies keep the
      // familiar weight-transfer timing instead of an angular optimum.
      const best = (i * a + j * b) / (a * a + b * b || 1);
      const center = i || j ? timeAt(clamp(best, low, high)) : 0.805;
      const pad = (to - from) * 0.1;
      windows.push({ from, to, center: clamp(center, from + pad, to - pad) });
    }
    if (u + ds < v + dr) i++;
    else j++;
  }
  return windows;
}

export function createFlight(input, t = 0, secondThumbMargin = 0) {
  const f = {
    input: { spin: input.spin, roll: input.roll },
    t, spin: 0, roll: 0, pitch: 0, ready: false, hadPass: false, checked: false,
    caught: false, missed: false, timing: 0, caughtSpin: 0, caughtRoll: 0,
    passes: openings(input), pass: 0, brake: 0, secondThumbMargin,
  };
  sample(f);
  return f;
}

export function updateImpulse(f, input) {
  if (f.t >= snap || f.caught || f.missed) return false;
  f.input = { spin: input.spin, roll: input.roll };
  f.passes = openings(input);
  sample(f);
  return true;
}

function sample(f) {
  const { t, input } = f;
  f.pitch = pitchAt(t, input.spin);
  if (f.caught) {
    // Brake over a short travel instead of teleporting to the nearest
    // complete turn. Even the last possible catch settles before impact.
    const stop = smooth(t - f.caughtAt, 0, 0.048);
    f.spin = mix(f.contactSpin, f.caughtSpin, stop);
    f.roll = mix(f.contactRoll, f.caughtRoll, stop);
    return;
  }
  f.spin = input.spin * travel(t, snap);
  f.roll = input.roll * travel(t, brush);
  if (f.missed) return;
  while (f.pass < f.passes.length && t > f.passes[f.pass].to) {
    f.pass++;
    f.brake = 0;
    f.checked = false;
  }
  const p = f.passes[f.pass];
  f.ready = !!p && t >= p.from && Math.abs(f.pitch) <= Math.PI / 36;
  if (f.ready) f.hadPass = true;
}

export function checkFoot(f) {
  if (!f?.ready || f.checked) return false;
  f.checked = true;
  return true;
}

export function releaseFoot(f) {
  if (!f?.checked) return false;
  f.checked = false;
  return true;
}

export function secureFlight(f) {
  if (!f?.ready || !f.checked) return false;
  const { from, to, center } = f.passes[f.pass];
  f.timing = clamp((f.t - center) / (f.t < center ? center - from : to - center), -1, 1);
  f.caughtSpin = Math.round(f.spin) || 0;
  f.caughtRoll = Math.round(f.roll) || 0;
  f.contactSpin = f.spin;
  f.contactRoll = f.roll;
  f.caughtAt = f.t;
  f.caught = true;
  f.ready = f.checked = false;
  return true;
}

export function missFlight(f) {
  if (!f || f.caught) return;
  f.missed = true;
  f.ready = f.checked = false;
}

// Within each opening, ease in the existing real-time catch margin. The
// inverse clock keeps the width exact at every speed, including short
// windows where a sampled frame-rate multiplier would miss a pass.
function stretch(t, p, step, margin) {
  const width = p.to - p.from;
  const elapsed = t - p.from;
  const goal = elapsed + margin * smooth(elapsed / width) + step;
  if (goal >= width + margin) return p.from + goal - margin;
  let lo = 0, hi = 1;
  for (let n = 0; n < 24; n++) {
    const u = (lo + hi) / 2;
    if (width * u + margin * smooth(u) < goal) lo = u;
    else hi = u;
  }
  return p.from + width * (lo + hi) / 2;
}

function step(f, dt, rate, margin, approach) {
  const t = f.t;
  if (t < 0.51) {
    const drive = mix(1.5, 1, smooth(t, 0.26, 0.412));
    const natural = mix(drive, rate, smooth(t, 0.4, 0.51));
    return t + dt * (approach ? mix(approach.from, natural, approach.blend) : natural);
  }
  let delta = dt * rate;
  const p = f.passes[f.pass];
  if (f.caught || f.missed || !p || t + delta < p.from) return t + delta;
  if (t < p.from) delta -= p.from - t;
  // The first shoe checks rotation for 100 ms of trick time. Street adds
  // a fixed real-time allowance, shared across repeated taps on this pass.
  const checkLength = 0.1 + f.secondThumbMargin * rate;
  if (f.checked && f.brake < checkLength) {
    const assist = Math.min(delta, checkLength - f.brake);
    const resistance = Math.min(0.12, 0.5 * (p.to - t) / (checkLength - f.brake));
    delta -= assist * (1 - resistance);
    f.brake += assist;
    if (f.brake >= checkLength - 1e-9) {
      f.brake = checkLength;
      f.checked = false;
    }
  }
  return stretch(Math.max(t, p.from), p, delta, margin * rate);
}

export function advanceFlight(f, dt, rate, margin = 0.16, approach = null) {
  for (let left = dt; left > 1e-10; left -= tick) {
    f.t = Math.min(END, step(f, Math.min(left, tick), rate, margin, approach));
    sample(f);
  }
  return f.t;
}
