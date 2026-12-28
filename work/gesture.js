import { flickSensitivity, sweepSensitivity } from './controls.config.js';

// Distances in projected slide units. Guides invert the same gain applied
// to the signed stroke, independent of the selected trick or stance.
const sweep = { first: 0.51, second: 1, margin: 0.1 };
const flick = { first: 0.84, second: 1.34, margin: 0.044 };
export let scoopReach, sweepReach, flickReach, doubleReach;

// Live module bindings keep the two guide lengths and launch gain in sync.
export function setSensitivity(front, rear) {
  if (![front, rear].every(value => Number.isFinite(value) && value >= 0 && value <= 1))
    throw new RangeError('Sensitivity must be between 0 and 1');
  flick.gain = front;
  sweep.gain = rear;
  // Zero has no corresponding rotation guide. Straight pops and slides
  // still use their normal distances and both thumbs remain required.
  scoopReach = rear ? sweep.first / rear : 0;
  sweepReach = rear ? sweep.second / rear : 0;
  flickReach = front ? flick.first / front : 0;
  doubleReach = front ? flick.second / front : 0;
}
setSensitivity(flickSensitivity, sweepSensitivity);

export const snapSlant = 0.38;
const clamp01 = x => Math.max(0, Math.min(1, x));

export function stroke(rear) {
  return { rear, x: 0, y: 0, snap: 0, pull: 0, travel: 0, reach: 0, swept: 0, samples: [] };
}

// Estimate tip velocity over the last 60 ms of actual movement. Ignore
// stationary holds, isolated/coalesced reports and missing timestamps.
function speed(samples, x, y, t) {
  if (!Number.isFinite(t)) return 0;
  const last = samples.at(-1);
  if (last && (t < last.t || t - last.t > 80)) samples.length = 0;
  if (last?.t === t) samples.pop();
  samples.push({ x, y, t });
  const cutoff = t - 60;
  while (samples.length > 2 && samples[1].t <= cutoff) samples.shift();
  let a = samples[0];
  if (t - a.t < 8) return 0;
  if (a.t < cutoff) {
    const b = samples[1];
    const u = (cutoff - a.t) / (b.t - a.t);
    a = { x: a.x + u * (b.x - a.x), y: a.y + u * (b.y - a.y), t: cutoff };
  }
  const velocity = 1000 * Math.hypot(x - a.x, y - a.y) / (t - a.t);
  return Math.tanh((velocity - 7) / 5);
}

// Positive x points from the pop end toward the sliding foot, positive y
// to the heel edge. The same local stroke works at either end of the board.
export function sampleStroke(s, x, y, t) {
  if (x === s.x && y === s.y) return;
  s.swept += s.x * y - x * s.y;
  s.x = x;
  s.y = y;
  // A straight snap has no sideways drive. Keep its peak separately,
  // including lifts that reverse direction within one pointer report.
  if (s.rear && -x > 0.22)
    s.snap = Math.max(s.snap, (-x + snapSlant * y) / Math.hypot(1, snapSlant));
  const lift = speed(s.samples, x, y, t);
  const length = Math.hypot(x, y);
  if (!length || (!s.rear && x < -0.2 * length)) return;
  const sideways = Math.abs(y) / length;
  const u = clamp01(s.rear ? (sideways - 0.46) / 0.51 : (sideways - 0.19) / 0.45);
  let drive = length * u * u * (3 - 2 * u);
  if (s.rear) {
    // Twice the signed area between the stroke and its chord, relative
    // to squared reach. Pull out first and curl back toward the board.
    // A straight wipe encloses no area. One intermediate sample on a
    // fast hook gives full drive, just like a densely sampled arc.
    s.pull = Math.max(s.pull, -x);
    const radius = Math.max(length, s.travel);
    const bend = -Math.sign(y) * s.swept / (radius * radius);
    // An inward-only arc can enclose area too. Require an outward pull
    // relative to the stroke's peak size so retraction cannot fake one.
    const curl = clamp01((Math.min(bend, s.pull / radius) - 0.08) / 0.12);
    drive *= curl * curl * (3 - 2 * curl);
  } else {
    drive *= 1 + 0.09 * Math.min(Math.abs(s.swept) / (length * length), 0.75);
  }
  // Preserve the strongest part of the brush through fingertip retraction.
  // A fast finish adds reach, but cannot turn a straight slide into a flip.
  const reach = drive * (1 + 0.016 * lift);
  if (Math.abs(s.reach) < reach) s.reach = Math.sign(y) * reach;
  s.travel = Math.max(s.travel, length);
}

// Continuous calibration with shallow slopes around familiar swipe lengths.
// Between them even a fraction of a turn is retained. Past the second mark,
// the logarithmic response requires increasing effort for each extra turn.
function turns(reach, { gain, first, second, margin }) {
  if (!gain) return 0;
  const distance = Math.abs(reach) * gain;
  const span = second - first;
  // Give the first turn more room without putting triples out of thumb
  // reach. Match the slope at the second mark on both sides.
  const extraSpan = 0.32;
  const over = distance - second;
  if (over > 0) {
    const extra = 0.08 * over + 0.92 * (Math.hypot(0.145, over) - 0.145);
    return Math.sign(reach) * (2 + Math.log1p(extra / extraSpan) / Math.LN2);
  }
  const n = distance > first ? 1 : 0;
  const length = n ? span : first;
  // A little extra thumb travel near a single should add only a little
  // rotation. Keep a nonzero slope even through that forgiving range.
  const offset = distance - n * first;
  const u = clamp01((offset - n * margin) / (length - margin));
  const curved = u * u * u * (10 + u * (6 * u - 15));
  const slope = 0.08 / (extraSpan * Math.LN2);
  return Math.sign(reach) * (n + slope * offset + (1 - length * slope) * curved);
}

export function launchImpulse(tail, front) {
  return {
    spin: turns(tail.reach, sweep),
    roll: turns(front.reach, flick),
  };
}
