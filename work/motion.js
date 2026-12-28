import * as T from 'three';
import { surface, halfWidth } from './deck.js';
// Optional path overrides use metres in the skater's frame, radians for
// angular motion, and seconds from the start of the shared trick clock.
export const tricks = [
  {
    name: 'Kickflip',
    x: -0.095,
    z: 0.079,
    a: 0.48,
    roll: 1,
    move: 'Flick',
    catch: 'back',
    tips: [
      'Angle your {front} foot just behind the front bolts. Put the ball of your {back} foot on the tail.',
      'Bend both knees and keep your weight centered between your feet.',
      'Jump and snap the tail straight down. Roll your {front} ankle onto the outside of the shoe.',
      'Slide up the grip and flick your {front} toes through the heel-side pocket of the nose.',
      'Draw your {front} foot back in. Keep both knees up as the grip comes around.',
      'Stop the rotation with your {back} foot, then bring the {front} foot over the front bolts.',
      'Land over both trucks. Bend your knees to absorb the impact.',
    ],
  },
  {
    name: 'Heelflip',
    x: -0.13,
    z: -0.047,
    a: 0.065,
    roll: -1,
    move: 'Flick',
    catch: 'back',
    tips: [
      'Let your {front} toes hang over the toe edge. Center your {back} forefoot on the tail.',
      'Sink straight down. Keep your shoulders over the board.',
      'Jump, snap the tail and lead up the grip with your {front} knee.',
      'Kick out past the toe-side corner of the nose, brushing the edge with your {front} heel.',
      'Lift both feet out of the way and watch for the grip to face up again.',
      'Meet the grip with your {back} foot. Draw your {front} heel back over the bolts.',
      'Spread your feet over the trucks and bend your knees on impact.',
    ],
  },
  {
    name: 'Tre flip',
    x: -0.053,
    z: 0.072,
    a: 0.51,
    roll: 1,
    spin: 2,
    move: 'Scoop',
    catch: 'front',
    tips: [
      'Hook your {back} toes over the toe-side tail pocket. Angle your {front} foot near the middle.',
      'Load the ball of your {back} foot without leaning over the toe edge.',
      'Jump as you pop. Pull the tail behind you toward your heels with your {back} foot.',
      'Sweep your {back} foot in an arc toward the nose. Give the heel edge a small {front}-toe flick.',
      'Tuck your {back} knee up and stay over the board through the full spin.',
      'Reach for the returning grip with your {front} foot first. Set your {back} foot over the rear truck.',
      'Keep your feet wide and your weight centered as you absorb the landing.',
    ],
  },
  {
    name: 'Pop shove-it',
    x: -0.121,
    z: 0.018,
    a: 0.15,
    spin: 1,
    move: 'Scoop',
    catch: 'front',
    tips: [
      'Set your {front} foot flat behind the front bolts and your {back} toes at the toe-side tail pocket.',
      'Bend your knees and keep your shoulders lined up with the deck.',
      'Jump as your {back} foot snaps down and pulls the tail behind you, toward your heels.',
      'Sweep the tail around. Lift your {front} foot just enough to let the nose turn underneath.',
      'Keep your hips square as the board spins 180 degrees under your feet.',
      'Stop the spin with your {front} foot. Bring the {back} foot back onto the bolts.',
      'The nose is now under your {back} foot. Soften both knees to ride away.',
    ],
  },
  {
    name: 'Ollie',
    x: -0.103,
    z: 0.016,
    a: 0.1,
    move: 'Slide',
    catch: 'both',
    tips: [
      'Set your {front} foot behind the front bolts. Rest the ball of your {back} foot on the tail.',
      'Bend your knees and center your shoulders above the board.',
      'Spring up and snap the tail with your {back} ankle. Lift your {front} knee as the nose rises.',
      'Roll your {front} ankle and slide the outside of your shoe toward the nose.',
      'Lift your {back} knee and guide the nose forward with your {front} foot to level the deck.',
      'Keep both feet over the trucks as the board starts down.',
      'Touch down on four wheels and compress through your knees.',
    ],
  },
  {
    name: 'Varial kickflip',
    x: -0.084,
    z: 0.062,
    a: 0.408,
    roll: 1,
    spin: 1,
    move: 'Scoop',
    catch: 'front',
    tips: [
      'Angle your {front} foot behind the front bolts. Curl your {back} toes over the toe-side tail edge.',
      'Bend both knees. Keep your shoulders aligned with the deck.',
      'Pop and draw the tail toward your heels with your {back} foot to start a half turn.',
      'As the nose swings away, flick your {front} toes across the heel edge with a short ankle snap.',
      'Keep your {back} knee up as the deck flips once and turns 180 degrees underneath you.',
      'Catch with your {front} foot over the old rear bolts. Bring your {back} foot onto the other truck.',
      'The tail now leads. Bend both knees and roll away with your weight between the trucks.',
    ],
    path: {
      tailX: 0.322,
      tailZ: 0.004,
      scoop: 0.216,
      sweepX: 0.148,
      sweepYaw: 0.47,
      reach: 0.154,
      release: 0.437,
      outX: -0.263,
      outZ: 0.172,
      rise: 0.171,
      frontLift: 0.184,
      rearLift: 0.198,
      frontCatch: 0.798,
      rearCatch: 0.855,
    },
  },
  {
    name: '360 shove-it',
    x: -0.106,
    z: 0.009,
    a: 0.084,
    spin: 2,
    move: 'Scoop',
    catch: 'front',
    tips: [
      'Set your {front} foot flat behind the front bolts. Hook your {back} toes around the tail pocket.',
      'Load the ball of your {back} foot. Keep your shoulders still and your weight centered.',
      'Snap the tail down and pull hard toward your heels with your {back} foot.',
      'Sweep your {back} foot toward the nose. Lift your {front} shoe flat so the grip stays up.',
      'Let the tail pass your {front} foot. Keep both knees up until the nose returns.',
      'Stop the full turn with your {front} foot over the front bolts. Set your {back} foot down next.',
      'Keep your shoulders aligned with the board and bend both knees as the wheels touch down.',
    ],
    path: {
      tailX: 0.315,
      tailZ: -0.011,
      scoop: 0.293,
      sweepX: 0.091,
      sweepYaw: 0.642,
      reach: 0.065,
      outX: -0.187,
      outZ: -0.008,
      rise: 0.179,
      frontLift: 0.144,
      rearLift: 0.191,
      frontCatch: 0.803,
      rearCatch: 0.858,
    },
  },
  {
    name: 'Double kickflip',
    x: -0.069,
    z: 0.086,
    a: 0.554,
    roll: 2,
    move: 'Flick',
    catch: 'back',
    tips: [
      'Move your {front} foot slightly toward the middle. Set your {back} forefoot over the tail center.',
      'Bend both knees and stay centered. Get ready to tuck both feet higher than on a kickflip.',
      'Jump straight up, snap the tail down and lead the slide with your {front} knee.',
      'Flick once through the heel-side nose pocket with a quick, full snap of your {front} ankle.',
      'Let the grip pass once. Keep both feet tucked until you see the grip a second time.',
      'Stop the second flip with your {back} foot. Bring your {front} shoe back over the front bolts.',
      'Land with both feet over the trucks and bend your knees to absorb the impact.',
    ],
    path: {
      tailX: 0.332,
      tailZ: 0.047,
      reach: 0.231,
      release: 0.467,
      outX: -0.353,
      outZ: 0.249,
      rise: 0.226,
      frontLift: 0.189,
      rearLift: 0.205,
      frontCatch: 0.851,
      rearCatch: 0.795,
    },
  },
];
export const times = [0, 0.09, 0.323, 0.411, 0.53, 0.783, 0.96],
  END = 1.24;
export const clamp = (v, l = 0, h = 1) => Math.min(h, Math.max(l, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const unit = (t, a, b) => clamp((t - a) / (b - a));
export function smooth(t, a = 0, b = 1) {
  let u = unit(t, a, b);
  return u * u * (3 - 2 * u);
}
const V = T.Vector3,
  Q = T.Quaternion,
  X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  Z = new V(0, 0, 1);
const turn = (axis, a) => new Q().setFromAxisAngle(axis, a);
const vec = new V();
// Cross sections of the asymmetric outsole, in mm. Include the tread,
// raised toe and beveled edge where a rolled shoe actually touches the grip.
const outline = [
  [-141, 0],
  [-140, 10],
  [-137, 19],
  [-131, 29.5],
  [-121, 38.5],
  [-105, 46.2],
  [-85, 51],
  [-62, 53],
  [-41, 52],
  [0, 46.8],
  [39, 43.8],
  [80, 43.6],
  [103, 42.1],
  [119, 38],
  [130, 30],
  [138, 18],
  [140, 11],
  [141, 0],
];
function footprint(side) {
  const sole = [];
  for (let i = 1; i < outline.length; i++) {
    const [a, wa] = outline[i - 1],
      [b, wb] = outline[i],
      n = Math.ceil((b - a) / 3);
    for (let j = 0; j < n; j++) {
      const z = mix(a, b, j / n),
        w = mix(wa, wb, j / n);
      const center = side * (-6 * Math.exp(-(((z + 124) / 37) ** 2)) + 3 * Math.exp(-(((z - 18) / 45) ** 2)));
      const y = 9 * clamp((-z - 68) / 73) ** 2 + 2 * clamp((z - 98) / 43) ** 2;
      for (const f of [-1, -0.95, -0.5, 0, 0.5, 0.95, 1]) {
        const height = y + (Math.abs(f) === 1 ? 2 : Math.abs(f) === 0.95 ? 0 : -1);
        sole.push(new V(center + f * w, height, z).multiplyScalar(0.001));
      }
    }
  }
  return sole;
}
const leftSole = footprint(-1),
  rightSole = footprint(1);
// An individual tread sample leaving the rail shouldn't take its whole
// contribution away in one frame. Fade that candidate below its neighbours
// as it moves off the edge. The load-bearing side is still a hard constraint.
function support(u, v, height, overTip) {
  const overRail = Math.abs(v) - halfWidth(u) - 0.0008;
  if (overRail > 0.04) return -0.1;
  const gap = Math.max(0, overRail);
  return surface(u, v) - height - 200 * (gap * gap + overTip * overTip);
}
// Find the lowest non-penetrating placement for the tilted sole on the curved grip.
function plant(obj, x, z, yaw, bank, toe, deck, eitherPocket = false) {
  const q = turn(Y, yaw).multiply(turn(Z, bank)).multiply(turn(X, toe));
  let y = -0.1;
  for (const p of x < 0 ? leftSole : rightSole) {
    vec.copy(p).applyQuaternion(q);
    const along = vec.x + x,
      u = clamp(along, -0.4075, 0.4075),
      v = vec.z + z;
    if (Math.abs(along - u) > 0.04) continue;
    y = Math.max(y, support(u, v, vec.y, along - u));
    // A previous half turn can leave the slightly taller nose under the
    // rear shoe. Allow either end to support the same entry pose.
    if (eitherPocket) y = Math.max(y, support(-u, v, vec.y, along - u));
  }
  if (y < -0.05) y = 0.02;
  // The outside rubber compresses at the angled edge of the sole.
  const rim = 0.001 + 0.0012 * clamp((Math.abs(toe) + Math.abs(bank)) * 1.8);
  obj.position
    .set(x, y + rim, z)
    .applyQuaternion(deck.quaternion)
    .add(deck.position);
  obj.quaternion.copy(deck.quaternion).multiply(q);
  return obj;
}
function float(obj, x, y, z, yaw, bank, toe) {
  obj.position.set(x, y, z);
  obj.quaternion.copy(turn(Y, yaw)).multiply(turn(Z, bank)).multiply(turn(X, toe));
  return obj;
}
function blend(obj, b, amt) {
  if (amt > 0) {
    obj.position.lerp(b.position, amt);
    obj.quaternion.slerp(b.quaternion, amt);
  }
  return obj;
}
const tmp = new T.Object3D(),
  tmp2 = new T.Object3D(),
  tmp3 = new T.Object3D();
// Map a mirrored anatomical pose back into the unscaled skater hierarchy.
function mirror(obj) {
  obj.position.x *= -1;
  obj.quaternion.y *= -1;
  obj.quaternion.z *= -1;
}
const axle = 0.18,
  truck = 0.063,
  wh = 0.027,
  peakPitch = 0.5425,
  contactY = wh + axle * Math.sin(peakPitch) + truck * Math.cos(peakPitch),
  flight = 0.549,
  rise = (9.81 * flight * flight) / 8;
// Ease a linear segment into and out of rest while retaining its timing
// everywhere except a short shoulder at each end.
function softEdge(x, width) {
  if (x <= 0) return 0;
  if (x >= width) return x;
  const u = x / width;
  return x * u * u * (6 - 8 * u + 3 * u * u);
}
function flipEase(u) {
  const linear = u < 0.5 ? softEdge(u, 0.06) : 1 - softEdge(1 - u, 0.06);
  return u * u * (3 - 2 * u) * 0.55 + linear * 0.45;
}
const popAt = (t) => smooth(t, 0.334, 0.411);
export function pitchAt(t, sh, pop = popAt(t)) {
  return (
    peakPitch * pop * (1 - smooth(t, 0.412, sh ? 0.555 : 0.601)) -
    0.067 * smooth(t, 0.56, 0.68) * (1 - smooth(t, 0.695, 0.927))
  );
}
// Shorter or longer strokes change angular velocity after the front shoe
// clears the rail. The first part of the pop and the flight arc stay fixed.
// By the apex this is a constant phase offset of at most 32 ms.
function flickShift(flick) {
  return 0.2 * clamp(flick - 1, -0.16, 0.16);
}
function rollAt(tr, t, flick = 1) {
  const start = tr.path?.release ?? (tr.spin === 2 && tr.roll === 1 ? 0.427 : 0.492);
  const phase = t + flickShift(flick) * smooth(t, 0.516, 0.638);
  return (tr.roll || 0) * Math.PI * 2 * flipEase(unit(phase, start, 0.786));
}
const spinAt = (t) => flipEase(unit(t, 0.383, 0.785));
const yawAt = (sh, spin) => -Math.PI * sh * spin;

// Solve the height curve's zero vertical velocity. Grip up by itself would
// also accept an unpopped board, the first flip of a double, or half a tre.
const apex = 0.411 + flight * (0.5 + (0.09 - contactY) / (8 * rise));
const degree = Math.PI / 180;
export const catchEnd = 0.89;
function level(tr, t) {
  const sh = tr.spin || 0;
  return (
    t >= apex &&
    Math.abs(pitchAt(t, sh, popAt(t))) <= 5 * degree &&
    Math.abs(yawAt(sh, 1) - yawAt(sh, spinAt(t))) <= 15 * degree
  );
}
function finalTurn(tr, t, flick) {
  return Math.abs((tr.roll || 0) * Math.PI * 2 - rollAt(tr, t, flick)) <= 28 * degree;
}
export function catchReady(tr, t, flick = 1) {
  return t <= catchEnd && level(tr, t) && finalTurn(tr, t, flick);
}

// Score touchdown in metres, independent of camera zoom and screen size.
// The less secure foot matters more. Two offsets never cancel one another.
export function placementError(front, back) {
  const miss = ({ x, z }) => Math.hypot((Math.abs(x) - 0.18) / 0.18, z / 0.105);
  const a = miss(front),
    b = miss(back);
  return clamp(0.72 * Math.max(a, b) + 0.28 * Math.min(a, b));
}

export function catchGrade(error, time) {
  const timing = clamp((Math.abs(time - 0.805) - 0.023) / 0.062);
  const quality = (1 - clamp(error)) * (1 - 0.21 * timing);
  const label =
    quality >= 0.9 && !timing ? 'Perfect' : quality >= 0.67 ? 'Clean' : quality >= 0.37 ? 'Solid' : 'Sketchy';
  return { label, quality };
}

// Find the first safe pose on the final rotation. The targets, input
// check and the speed change all follow the same board geometry.
function firstPose(tr, test) {
  let lo = 0.6,
    hi = catchEnd;
  for (let n = 0; n < 18; n++) {
    const mid = (lo + hi) * 0.5;
    if (test(tr, mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}
// On a tre a strong flick can finish before the scoop. The slower axis
// determines when the grip can light up. Solve both limits once.
const levelStart = tricks.map((tr) => firstPose(tr, level));
const rollStart = tricks.map((tr) => firstPose(tr, finalTurn));
export function gripStartAt(idx, flick = 1) {
  return Math.max(levelStart[idx], rollStart[idx] - flickShift(flick));
}
export const gripStart = tricks.map((tr, i) => gripStartAt(i));

// The hands drive the snap at natural speed. Ease into the chosen rate
// as the board leaves the ground, without braking on the returning grip.
// Only after the bolts light up, add a brief margin for the second thumb.
// Integrating 1/speed over the window gives width/rate + margin seconds
// because smoothstep has mean 1/2. No timer can open the window early.
function instantaneousRate(start, t, rate, margin) {
  if (t < 0.51) {
    const drive = mix(1.5, 1, smooth(t, 0.26, 0.412));
    return mix(drive, rate, smooth(t, 0.4, 0.51));
  }
  if (t <= start) return rate;
  const width = catchEnd - start;
  return rate / (1 + (2 * rate * margin * smooth(t, start, catchEnd)) / width);
}

// Match Street's 120 Hz steps on phones that render at 30, 60 or 120 Hz.
// Return the mean rate so motion, wheels and sound use the same elapsed time.
export function liveTrickRate(idx, t, rate, margin, dt = 0, flick = 1) {
  const start = gripStartAt(idx, flick);
  const steps = Math.max(1, Math.ceil(dt * 120));
  const slice = dt / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const speed = instantaneousRate(start, t, rate, margin);
    sum += speed;
    t += speed * slice;
  }
  return sum / steps;
}

export function demoContacts(tr, nollie = false) {
  const ollie = !tr.spin && !tr.roll;
  const front = tr.path?.frontCatch ?? (tr.spin ? 0.793 : ollie ? 0.701 : 0.855);
  const back = tr.path?.rearCatch ?? (tr.spin ? 0.861 : ollie ? 0.71 : 0.812);
  return nollie ? { front: back, back: front } : { front, back };
}

// Raise the approach, never shorten it. The normal plant still determines
// the earliest safe contact, even on a press while an edge is coming around.
function holdFoot(obj, approach, elapsed, second, side) {
  const held = approach * (1 - smooth(elapsed, second ? 0.014 : 0, second ? 0.066 : 0.048));
  if (held <= 0) return;
  obj.position.y += (second ? 0.057 : 0.045) * held;
  obj.position.x += side * 0.014 * held;
  obj.position.z += 0.018 * held;
  obj.rotateX(-0.089 * held);
}
// Each thumb brings one foot in from the heel side. Let the player's
// pressure drive the whole motion, including release, without a second timer.
function thumbPlant(obj, target, side, pressure, reach) {
  const free = reach * (1 - clamp(pressure));
  if (free <= 0) return;
  const p = obj.position;
  // Preserve the flick and scoop. Ease off the extra lift and pullback where
  // the authored shoe is already high or trailing behind the grip.
  const high = Math.max(0, p.y - target.position.y);
  const behind = p.z - target.position.z;
  const trailing = behind < 0.055 ? softEdge(behind, 0.025) : 0.11 - softEdge(0.11 - behind, 0.025);
  p.x += side * 0.061 * free;
  p.y += (0.098 / (1 + 8 * high)) * free;
  p.z += (0.112 - 0.65 * trailing) * free;
  obj.rotateY(-side * 0.14 * free);
  obj.rotateX(-0.145 * free);
}
function lateStep(obj, x, off) {
  const h = mix(obj.position.y, 0.002, smooth(off, 0.84, 1)) + 0.082 * Math.sin(off * Math.PI);
  float(tmp, x, h, 0.281, x > 0 ? -0.173 : 0.21, 0, 0);
  blend(obj, tmp, off);
  obj.position.y = h;
}
// Signed impulses drive how far and which way each shoe moves. Board
// rotation is independent of the example selected for foot placement.
function livePath(tr, spin, roll) {
  const scoop = clamp(Math.abs(spin)), flick = clamp(Math.abs(roll));
  const wrap = clamp(Math.abs(spin) / 2);
  // Even a quarter turn can put the high edge between the soles.
  const tuck = clamp(3 * Math.abs(spin) + 7 * Math.abs(roll));
  const height = 0.064 + 0.116 * tuck + 0.024 * flick;

  return {
    reach: mix(0.134, 0.206, flick) - 0.04 * scoop,
    outX: mix(-0.25, -0.328, flick) + 0.069 * scoop,
    outZ: mix(0.012, Math.sign(roll) * (0.232 - 0.074 * scoop), flick),
    frontLift: height,
    rise: 0.176 + 0.038 * flick,
    tailX: tr.path?.tailX ?? (tr.spin ? 0.319 : 0.329),
    tailZ: tr.path?.tailZ ?? (tr.spin ? -0.021 : 0.053),
    scoop: Math.sign(spin) * (0.16 * scoop + 0.082 * wrap),
    sweepX: 0.255 - 0.077 * scoop - 0.057 * wrap,
    sweepYaw: Math.sign(spin) * 0.53 * scoop,
    rearLift: height + 0.012 * scoop,
  };
}
export function pose(
  tr,
  t,
  deck,
  frontFoot,
  backFoot,
  {
    goofy = false,
    nollie = false,
    push = 0,
    miss = false,
    settle = 0,
    caughtAt = null,
    plants = null,
    placement = null,
    flick = 1,
    flight: live = null,
  } = {},
) {
  // Author the motion with the pop at +X. In a nollie the leading shoe
  // takes the pop and the trailing shoe slides. Reflect this frame at the
  // end, leaving the travel direction and physical foot identities intact.
  const front = nollie ? backFoot : frontFoot;
  const back = nollie ? frontFoot : backFoot;
  const sh = live?.input.spin ?? (tr.spin || 0),
    flip = live?.input.roll ?? (tr.roll || 0),
    path = live ? livePath(tr, sh, flip) : tr.path,
    isTre = !live && sh === 2 && flip === 1,
    flatSpin = (live ? !!sh : sh === 2) && !flip,
    double = live ? Math.abs(flip) >= 1.5 : flip === 2,
    varial = !live && sh === 1 && flip === 1,
    kick = flip > 0,
    heel = flip < 0,
    ollie = !flip && !sh;
  const pop = popAt(t),
    slide = smooth(t, 0.354, double ? 0.493 : 0.52),
    lift = smooth(t, 0.407, live && !ollie ? 0.503 : double ? 0.535 : sh ? 0.545 : 0.57);
  const air = unit(t, 0.411, 0.96),
    boardArc = 4 * air * (1 - air);
  const pitch = pitchAt(t, sh, pop);
  const y =
    t < 0.411
      ? wh + axle * Math.sin(pitch) + truck * Math.cos(pitch)
      : mix(contactY, 0.09, air) + rise * boardArc;
  const spin = live?.spin ?? spinAt(t);
  // Let an uncaught board tumble clear of the shoes. Reset the same end
  // forward only as the rider steps back on after a bail.
  const bail = live && miss && !live.caught;
  const reset = bail ? smooth(settle, 0, 0.26) : 0;
  const roll = live ? mix(live.roll, Math.round(live.roll), reset) * 2 * Math.PI : rollAt(tr, t, flick);
  const yaw = live ? -mix(live.spin, 2 * Math.round(live.spin / 2), reset) * Math.PI : yawAt(sh, spin);
  const turnOver = live ? !!(Math.round(live.spin) % 2) : sh === 1;
  const late = miss === 'late';
  const interactive = caughtAt != null || plants != null;
  const early = miss && !late;
  const delay = early && Number.isFinite(caughtAt) ? clamp(caughtAt, 0.61, catchEnd) - 0.61 : 0;
  const clearAt = 0.816 + delay * 0.63;
  const stepOut = miss ? smooth(t, late ? 0.967 : clearAt, late ? 1.07 : 0.96 + delay * 0.63) : 0;
  const dx = (axle * (1 - Math.cos(peakPitch)) - truck * Math.sin(peakPitch)) * pop * (1 - air);
  // Yaw about vertical, pitch the nose up, then flip about the deck's long axis.
  const drift = bail ? 0.298 * smooth(t, catchEnd, 1.041) * (1 - smooth(settle, 0.26, 0.486)) : 0;
  const floor = bail ? 0.108 * Math.abs(Math.sin(roll)) + Math.max(0.09 * Math.cos(roll), -0.063 * Math.cos(roll)) : 0;
  deck.position.set(dx, Math.max(y, floor), (sh ? -0.045 * boardArc : 0) - drift);
  deck.quaternion.copy(turn(Y, yaw)).multiply(turn(Z, -pitch)).multiply(turn(X, roll));
  const reach = path?.reach ?? (kick ? 0.204 : heel ? 0.209 : 0.134);
  const slideX = tr.x - reach * slide;
  const rollAnkle = smooth(t, 0.335, 0.45) * (1 - smooth(t, 0.478, 0.627));
  // Support while the nose rises. Spin tricks detach the lead shoe earlier.
  const ankle = tr.a + 0.14 * Number(kick) * rollAnkle;
  // Keep a neutral lead sole on the full shove. Rolling an ankle over the
  // rail here would teach a tre-flip flick instead of a level release.
  const bank = (flatSpin ? 0.075 : 0.57) * rollAnkle;
  const toe = (flatSpin ? -0.04 : -0.23) * rollAnkle + (heel ? 0.29 : 0) * slide;
  // Continue the sliding motion against an unflipped frame while the feet separate.
  tmp3.position.copy(deck.position);
  tmp3.quaternion.copy(turn(Z, -pitch));
  if (varial) {
    // Stay on the griptape as the nose swings toe-side. The ankle rolls
    // along the moving heel edge before the shoe separates from the deck.
    tmp3.quaternion.premultiply(turn(Y, yaw));
    const heelEdge = tr.z + 0.117 * smooth(t, 0.393, 0.468);
    plant(front, slideX, heelEdge, ankle - 0.8 * yaw, bank, toe, tmp3);
  } else {
    // Start the double with a single, earlier snap through the nose pocket.
    const lateral = heel ? -0.168 : double ? 0.125 : kick ? 0.113 : -0.007;
    const z = tr.z + lateral * smooth(t, 0.413, double ? 0.495 : 0.524);
    plant(front, slideX, z, ankle, bank, toe, tmp3);
  }
  let diverge;
  if (live && !ollie) diverge = smooth(t, sh ? 0.386 : 0.424, sh ? 0.456 : 0.481);
  else if (varial || double) diverge = smooth(t, 0.435, varial ? 0.474 : 0.49);
  else diverge = smooth(t, sh ? 0.376 : ollie ? 0.465 : 0.448, sh ? 0.463 : ollie ? 0.555 : 0.506);
  const retract = live ? smooth(t, 0.566, 0.786) : smooth(t, double ? 0.598 : 0.56, sh ? 0.773 : 0.842);
  const ff = smooth(t, 0.392, double ? 0.542 : 0.57);
  const outX = path?.outX ?? (isTre ? -0.246 : sh ? -0.207 : ollie ? -0.25 : kick ? -0.344 : -0.323);
  const outZ = path?.outZ ?? (isTre ? 0.153 : sh ? -0.017 : ollie ? 0.01 : kick ? 0.233 : -0.237);
  const clearance = path?.frontLift ?? (isTre ? 0.178 : sh ? 0.116 : ollie ? 0.04 : 0.15);
  const h = path?.rise ?? (isTre ? 0.143 : sh ? 0.181 : kick ? 0.217 : 0.182);
  let fY = y + h * (1 - ff) + clearance * ff + 0.027 * Math.sin(ff * Math.PI);
  if (live && flip) {
    // Lift off the nose as the high rail starts sweeping past the toe.
    const tip = 0.025 + 0.041 * clamp(Math.abs(flip) / 3);
    fY += tip * smooth(t, 0.44, 0.479) * (1 - smooth(t, 0.504, 0.561));
  }
  let fX = mix(tr.x - 0.037, outX, ff),
    fZ = mix(tr.z, outZ, ff);
  float(
    tmp,
    mix(fX, -0.182, retract),
    fY,
    mix(fZ, 0.014, retract),
    mix(ankle + (kick ? 0.137 : -0.04) * ff, 0.12, retract),
    (flatSpin ? 0.055 : mix(ollie ? 0.2 : 0.23, ollie ? -0.17 : kick ? 0.12 : 0.33, ff)) * (1 - retract),
    (flatSpin ? -0.038 : mix(-0.23, heel ? 0.25 : kick ? -0.29 : -0.095, ff)) * (1 - retract),
  );
  blend(front, tmp, diverge);
  // The tail foot rides the pocket down before drawing up behind the skater.
  const bx = path?.tailX ?? (sh ? 0.319 : 0.329),
    bz = path?.tailZ ?? (sh ? -0.021 : 0.053);
  const heelRise = smooth(t, 0.283, 0.413);
  // After a half turn the opposite pocket supports the next setup. Solve
  // both ends in the same way here and at the end of the reset step.
  const eitherPocket = nollie || !!path || sh === 1;
  // The kicking leg stays over the toe as the tail pivots beneath it. Keep
  // most of the rail's change in angle out of the ankle joint.
  plant(back, bx, bz, -0.127, -0.344 + 0.9 * pitch, -0.108 - 0.32 * heelRise, live ? tmp3 : deck, eitherPocket);
  const sweep = smooth(t, 0.375, 0.538),
    scoop = path?.scoop ?? (sh ? (isTre ? 0.265 : 0.208) : 0);
  const rearReturn = smooth(t, double ? 0.59 : 0.552, double ? 0.785 : sh ? 0.843 : 0.746);
  // Quadratic arc through the outside pocket. The scoop starts across the
  // board and curls lengthwise as the knee rises. Signed spin chooses the
  // edge and a straight pop keeps its existing path.
  const sweepX = path?.sweepX ?? (isTre ? 0.107 : sh ? 0.159 : 0.255);
  const bend = sweep * (1 - sweep) * clamp(Math.abs(sh));
  const rX = mix(path?.tailX ?? 0.322, sweepX, sweep - bend);
  const rZ = bz + scoop * (sweep + bend);
  // As the tail rebounds, draw the rear knee upward before the spinning
  // edge can catch the outside of the shoe.
  let bY =
    y +
    mix(
      -Math.max(0, pitch) * (sh === 2 ? 0.145 : sh ? 0.17 : 0.162),
      path?.rearLift ?? (isTre ? 0.224 : ollie ? 0.04 : 0.158),
      lift,
    );
  float(
    tmp,
    mix(rX, 0.182, rearReturn),
    bY,
    mix(rZ, 0.013, rearReturn),
    mix(-0.115 + (path?.sweepYaw ?? (sh ? 0.58 : 0)) * sweep, -0.086, rearReturn),
    mix(-0.19, sh ? -0.29 : -0.095, sweep) * (1 - rearReturn),
    mix(-0.55, -0.1, lift) * (1 - rearReturn),
  );
  blend(back, tmp, smooth(t, 0.4, 0.464));
  // Stay above the edge if the grip returns late. A spinning board still
  // needs the full scoop to clear the soles, even with a quicker flick.
  const advance = !live && tr.roll ? flickShift(flick) : 0;
  const shift = sh ? Math.min(advance, 0) : advance;
  if (t > (live ? 0.54 : 0.57)) {
    // Catch over the axles in the skater's frame. A half turn swaps the
    // nose and tail under the skater, while both feet stay on their own sides.
    tmp3.quaternion.copy(turn(Z, turnOver ? pitch : -pitch));
    if (live) {
      // Solve real sole contact on the still tilted grip, swapping deck
      // ends on odd half-turns. Ease off this frame on a slipped catch.
      const alignment = Math.max(Math.abs(live.roll - Math.round(live.roll)), Math.abs(live.spin - Math.round(live.spin)));
      const contact = 1 - smooth(alignment, 0.085, 0.2);
      if (contact > 0) {
        const frame = deck.quaternion.clone();
        if (turnOver) frame.multiply(turn(Y, Math.PI));
        tmp3.quaternion.slerp(frame, contact);
      }
    }
    // Aim in the rider's frame, before mirroring. Limit inward reach more
    // than outward reach so even two touches at the centre leave shoe room.
    const aim = placement && plants ? (live ? 1 : ollie ? smooth(t, 0.63, 0.68) : smooth(t + shift, 0.738, 0.795)) : 0;
    function catchFoot(obj, point, pressure, x, z, yaw, toe) {
      const amount = point ? aim * clamp(pressure) : 0;
      const along = amount ? (nollie ? -point.x : point.x) : 0;
      if (!amount || (along === Math.sign(x) * axle && point.z === 0)) {
        return plant(obj, x, z, yaw, 0, toe, tmp3);
      }
      const side = Math.sign(x);
      const delta = clamp(side * along, 0, 0.4075) - axle;
      const reach = (0.92 * delta) / (1 + Math.abs(delta) * (delta < 0 ? 4.2 : 2.4));
      const across = 0.69 * clamp(point.z, -0.105, 0.105) * amount;
      x += side * reach * amount;
      // Bank into the curved pocket and solve for the highest supporting
      // tread point. Either end can be under this foot on a reversed deck.
      const bank = side * 0.34 * smooth(Math.abs(x), 0.219, 0.34);
      toe += 0.1 * Math.abs(bank) - 0.58 * across;
      return plant(obj, x, z + across, yaw, bank, toe, tmp3, true);
    }
    const frontPress = nollie ? plants?.back : plants?.front;
    const backPress = nollie ? plants?.front : plants?.back;
    catchFoot(tmp, nollie ? placement?.back : placement?.front, frontPress, -0.183, 0.016, 0.122, -0.025);
    catchFoot(tmp2, nollie ? placement?.front : placement?.back, backPress, 0.181, 0.013, -0.086, -0.03);
    if (live) {
      // Keep the board visible on each unclaimed turn. First pressure
      // follows the grip and the other shoe stays clear until it lands.
      const at = live.caughtAt ?? caughtAt;
      const close = live.caught && Number.isFinite(at) ? smooth(t - at, 0, 0.066) : 0;
      const reach = smooth(t, 0.556, 0.724);
      for (const [shoe, target, side, weight] of [
        [front, tmp, -1, frontPress], [back, tmp2, 1, backPress],
      ]) {
        const press = Math.max(close, clamp(weight || 0));
        shoe.position.x += side * 0.055 * reach;
        shoe.position.z += 0.107 * reach;
        shoe.rotateX(-0.133 * reach);
        blend(shoe, target, press);
      }
    } else if (!early || interactive) {
      const contacts = demoContacts(tr);
      const fCatch = contacts.front - shift, bCatch = contacts.back - shift;
      const f = smooth(t, fCatch - 0.122, fCatch);
      // Keep the rear shoe tucked until the second flip clears the wheels.
      const b = smooth(t, bCatch - (double ? 0.092 : 0.122), bCatch);
      // The two-thumb catch still clears the turning edge. Once it returns,
      // the other shoe can arrive sooner than in the one-foot demonstration.
      const close = plants ? smooth(t + shift, 0.765, 0.825) : 0;
      blend(front, tmp, mix(f, 1, close));
      blend(back, tmp2, mix(b, 1, close));
      if (plants) {
        const reach = ollie ? smooth(t, 0.579, 0.67) : smooth(t, 0.651, 0.756);
        thumbPlant(front, tmp, -1, frontPress, reach);
        thumbPlant(back, tmp2, 1, backPress, reach);
      } else if (interactive) {
        // Infinity holds the pose until input. A failed attempt steps away
        // from exactly the waiting pose at the instant of the decision.
        const elapsed = miss ? -Infinity : t - caughtAt;
        holdFoot(front, f, elapsed, tr.catch === 'back', -1);
        holdFoot(back, b, elapsed, tr.catch === 'front', 1);
      }
    }
    if (early) {
      // Step clear of the side before dropping past the griptape.
      float(tmp, -0.195, mix(y + 0.105, 0.002, stepOut), 0.283, 0.21, 0, 0);
      float(tmp2, 0.204, mix(y + 0.105, 0.002, stepOut), 0.28, -0.173, 0, 0);
      const off = smooth(t, 0.61 + delay, 0.817 + delay * 0.63);
      blend(front, tmp, off);
      blend(back, tmp2, off);
    }
  }
  const lateStart = interactive ? catchEnd : 0.868;
  if (late && t > lateStart) {
    const off = smooth(t, lateStart, 1.076);
    lateStep(front, -0.195, off);
    lateStep(back, 0.204, off);
  }
  if (push > 0 && settle < 1) {
    const r = smooth(push, 0.16, 0.34) * (1 - smooth(push, 0.66, 0.815)),
      carry = smooth(push, 0.245, 0.744);
    plant(tmp, -0.165, 0.011, 1.22, 0, 0, deck);
    const turnIn = smooth(push, 0, 0.255) * (1 - smooth(push, 0.78, 1));
    // A push always keeps the actual front foot on the grip.
    if (nollie) mirror(tmp);
    blend(frontFoot, tmp, turnIn);
    // The shoe has farther to lift off the curved nose before pivoting.
    frontFoot.position.y += (nollie ? 0.012 : 0.002) * Math.sin(Math.PI * turnIn);
    float(
      tmp2,
      mix(-0.28, 0.453, carry),
      0.002 + 0.03 * carry + 0.148 * (1 - r),
      -0.268,
      1.52,
      0,
      -0.28 * carry,
    );
    if (nollie) mirror(tmp2);
    blend(backFoot, tmp2, smooth(push, 0.08, 0.277) * (1 - smooth(push, 0.696, 0.933)));
  }
  if (settle > 0) {
    // Lift, shift and replace one foot at a time between repetitions.
    const u = smooth(settle, 0, 0.54),
      v = smooth(settle, 0.46, 1);
    if (live && miss) {
      tmp3.position.set(0, 0.09, 0);
      tmp3.quaternion.identity();
    }
    plant(tmp, tr.x, tr.z, tr.a, 0, 0, tmp3);
    plant(tmp2, bx, bz, -0.127, -0.344, -0.108, tmp3, eitherPocket);
    blend(back, tmp2, miss ? smooth(u, 0.12, 1) : u);
    blend(front, tmp, miss ? smooth(v, 0.12, 1) : v);
    back.position.y += (miss ? 0.136 : 0.047) * Math.sin(Math.PI * u);
    front.position.y += (miss ? 0.136 : 0.046) * Math.sin(Math.PI * v);
  }
  // The wheels stop abruptly on impact. The skater's centre of mass and
  // gaze continue through that instant as the knees take up the load.
  const edge = Math.min(t - 0.411, 0.96 - t);
  const cushion = 0.03;
  const travel = clamp((edge + cushion) / (2 * cushion));
  const arc = edge >= cushion ? boardArc : 4 * (cushion / flight) * travel * travel * (1 - edge / flight);
  const dip = smooth(t, 0.01, 0.226) * (1 - smooth(t, 0.232, 0.418)),
    impact = smooth(t, 0.92, 1.03) * (1 - smooth(t, 1.038, END));
  let hipY =
    0.958 - 0.245 * dip + 0.267 * arc - 0.173 * impact - (push ? 0.087 * Math.sin(push * Math.PI) : 0);
  let lean = (nollie ? -1 : 1) * (0.029 - 0.04 * pop + 0.04 * smooth(t, 0.958, END))
    - (push ? 0.127 * Math.sin(push * Math.PI) : 0);
  if (goofy !== nollie) {
    mirror(front);
    mirror(back);
    mirror(deck);
  }
  if (goofy) {
    deck.quaternion.multiply(turn(Y, Math.PI));
    lean = -lean;
  }
  return { hipY, lean, arc, dip, impact, stepOut: stepOut * (1 - settle), roll, spin };
}
