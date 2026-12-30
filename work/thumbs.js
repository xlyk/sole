import { Vector3 } from 'three';
import { surface, halfWidth } from './deck.js';
import { clamp, smooth, tricks, placementError, catchGrade } from './motion.js';
import { stroke, sampleStroke, launchImpulse, scoopReach, sweepReach, flickReach, doubleReach, snapSlant } from './gesture.js';

export const touchDevice = navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches;

// Use the same words for the same movement across modes and stances.
const corrections = {
  held: ['Lift both', 'Lift both thumbs after the pop. Touch down again as the grip returns.'],
  partial: ['One thumb', 'Land the other thumb on the open half.'],
  'same-side': ['Same half', 'Spread your thumbs, one on each half of the board.'],
  nonoverlap: ['Separate taps', 'Keep the first thumb down until the other lands.'],
  drift: ['Slipped off', 'Keep your first thumb still on the grip as the other lands.'],
  offboard: ['Off board', 'Touch the grip itself. Anywhere on each half counts.'],
  early: ['Too early', 'Wait for the grip to come all the way around.'],
  late: ['Too late', 'Touch both halves as the grip returns.'],
  cancelled: ['Interrupted', 'The touch was interrupted. Try again.'],
};
export function catchAdvice(issue, placement) {
  const [label, tip] = corrections[issue] || corrections.late;
  if (issue === 'partial' && (placement?.front || placement?.back)) {
    const target = placement.front ? 'tail' : 'nose';
    return { label, tip: 'Land the other thumb on the ' + target + ' half.' };
  }
  return { label, tip };
}

export function moveHint(tr, nollie = false) {
  const end = nollie ? 'nose' : 'tail';
  const pop = !tr.spin ? (nollie ? 'Snap nose forward' : 'Snap tail back')
    : (Math.abs(tr.spin) > 1 ? 'Wide ' : 'Short ') + end + ' scoop';
  const brush = !tr.roll
    ? (nollie ? 'Slide to tail' : 'Slide to nose')
    : tr.roll < 0
      ? 'Flick toe-side'
      : tr.roll === 2
        ? 'Long heel-side flick'
        : 'Flick heel-side';
  return pop + ' · ' + brush;
}

const $ = (id) => document.getElementById(id);
const point = (e) => [e.clientX, e.clientY];
const add = ([x, y], [u, v], r) => [x + u * r, y + v * r];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const along = (a, b, [u, v]) => (a[0] - b[0]) * u + (a[1] - b[1]) * v;
const unit = ([x, y]) => {
  const d = Math.max(1, Math.hypot(x, y));
  return [x / d, y / d];
};
function attr(node, props) {
  for (const [name, value] of Object.entries(props)) node.setAttribute(name, value);
}

// All directions come from the projected deck, even after a half-turn or a
// change of stance. Capture the axes at touchdown so crouching can't manufacture a flick.
const local = new Vector3();
function layout(view, s) {
  // pose() already turns the deck in goofy. Only a completed shove swaps ends.
  const sign = s.reverse ? -1 : 1;
  const project = (x, z = 0) => {
    x *= sign;
    z *= sign;
    return view.project(local.set(x, surface(x, z), z).applyMatrix4(view.deck.matrix).toArray());
  };
  const nose = project(-0.393),
    end = project(0.393),
    mid = project(0);
  const axis = unit([nose[0] - end[0], nose[1] - end[1]]);
  const heel = s.goofy ? [-axis[1], axis[0]] : [axis[1], -axis[0]];
  const length = dist(nose, end);
  const half = dist(project(0, 0.105), mid);
  // During setup the tail control always means the popping thumb. Move
  // it to the nose for a Nollie. Only the longitudinal stroke reverses,
  // so the same edge of the deck still means a kickflip.
  const start = project(s.nollie ? 0.129 : -0.129),
    tail = project(s.nollie ? -0.315 : 0.315);
  const slideAxis = s.nollie ? [-axis[0], -axis[1]] : axis;
  const size = clamp(length * 0.21, 48, 85);
  // A nose pop puts the brush near the bottom of the phone. Reserve
  // room for a double flick at default sensitivity even in Free skate.
  const brushSize = s.nollie ? Math.min(size, room(start, unit(add(slideAxis, heel, flickAngle))) / 2.68) : size;
  // On the returning board a half-turn swaps the trucks, never the feet.
  const spin = s.flight?.caught ? s.flight.caughtSpin : Math.round(s.flight?.spin || 0);
  const endSign = Math.abs(spin) % 2 ? -1 : 1;
  const heelSign = s.goofy ? -endSign : endSign;
  const grip = (x, z) => project(x * endSign, z * heelSign);
  const bolts = { front: grip(-0.18, 0), back: grip(0.18, 0) };
  const radius = Math.min(dist(bolts.front, bolts.back) * 0.43, clamp(size * 0.74, 34, 55));
  return {
    end: s.nollie ? nose : end,
    mid,
    axis: slideAxis,
    heel,
    half,
    length,
    start,
    tail,
    size,
    brushSize,
    bolts,
    radius,
    grip,
    noseSign: endSign * sign,
  };
}

// Invert the rendered grip surface on touchdown only. The ends kick up
// toward the camera, so a flat screen rectangle would miss the pockets.
// The coordinates have the same rider-relative signs as the shoe targets.
function gripPoint(p, g) {
  let x = 0,
    z = 0;
  const h = 0.001;
  for (let i = 0; i < 5; i++) {
    const c = g.grip(x, z);
    if (dist(c, p) < 0.1) break;
    const dx = g.grip(x + h, z),
      dz = g.grip(x, z + h);
    const a = dx[0] - c[0],
      b = dz[0] - c[0],
      d = dx[1] - c[1],
      e = dz[1] - c[1];
    const det = a * e - b * d;
    if (Math.abs(det) < 1e-6) return null;
    const u = p[0] - c[0],
      v = p[1] - c[1];
    x = clamp(x + (h * (e * u - b * v)) / det, -0.4075, 0.4075);
    z = clamp(z + (h * (a * v - d * u)) / det, -0.105, 0.105);
  }
  const width = halfWidth(x * g.noseSign);
  z = clamp(z, -width, width);
  // A few screen pixels of fingertip overlap at the wood edge. Empty
  // space beyond the curved nose or tail cannot catch a foot.
  if (!(dist(g.grip(x, z), p) <= clamp(0.012 * g.length, 3, 7))) return null;
  return { x, z };
}

function onBoard(p, g) {
  // A finger pad can overlap either rounded end. Use the projected width
  // so a sideways or edge-on board is still hittable for an early miss.
  const u = clamp(along(p, g.end, g.axis), 0, g.length);
  const radius = Math.min(g.half, 0.13 * g.length);
  const x = clamp(u, radius, g.length - radius);
  return dist(p, add(g.end, g.axis, x)) < Math.max(16, radius) + 21;
}
function mark(id, at, held, label, side = 0) {
  attr($(id + 'Pad'), { cx: at[0], cy: at[1] });
  const node = $(id + 'Mark');
  attr(node, { transform: 'translate(' + at.join(' ') + ')' });
  node.parentNode.classList.toggle('pressed', held);
  const name = node.querySelector('text');
  if (name.textContent !== label) name.textContent = label;
  // On a nose pop, keep the callout inside the board and clear of the
  // top instructions and the path of the popping thumb.
  if (node.dataset.side !== String(side)) {
    node.dataset.side = String(side);
    const offset = side ? 'translate(' + side * 60 + ' 42)' : '';
    name.setAttribute('transform', offset);
    node.querySelector('rect').setAttribute('transform', offset);
    node.querySelector('path').setAttribute('d', side ? 'M' + side * 17 + ' 0H' + side * 31 : 'M0 -17V-31');
  }
}
function room(start, dir) {
  if (!globalThis.innerWidth) return Infinity;
  const limit = (x, d, edge) => !d ? Infinity : ((d > 0 ? edge - 10 : 10) - x) / d;
  return Math.max(1, Math.min(limit(start[0], dir[0], innerWidth), limit(start[1], dir[1], innerHeight)));
}
const hookBend = 0.38;
// Offset on a unit-length hook, shared by the SVG, thumb and clearance checks.
function hookOffset([dx, dy], axis, u) {
  return add([dx * u, dy * u], axis, -4 * hookBend * u * (1 - u));
}
function arrow(node, start, dir, len, axis, thumb, progress) {
  const line = $(node);
  line.toggleAttribute('hidden', !len);
  if (!len) return;
  // At low gains the full swipe can exceed the screen. Clip only the
  // displayed direction, leaving the gesture response continuous.
  len = Math.min(len, room(start, dir));
  const a = add(start, dir, Math.min(21, len * 0.8)), b = add(start, dir, len);
  attr(line, { x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
  const pointAt = u => axis ? add(start, hookOffset(dir, axis, u), len) : add(start, dir, u * len);
  if (thumb) {
    const [x, y] = pointAt(progress);
    attr($(thumb), { x, y });
  }
  if (!axis) {
    if (node !== 'scoopArrow') return;
    delete line.dataset.midX;
    delete line.dataset.midY;
    line.setAttribute('d', 'M' + a + 'L' + b);
    return;
  }
  // Quadratic from the pad center with its control point outside the
  // pop pocket. Split off the part inside the pad to keep its ring clear.
  const half = add(start, dir, 0.5 * len);
  const bend = hookBend * len;
  const control = add(half, axis, -2 * bend);
  const mid = pointAt(0.5);
  line.dataset.midX = mid[0];
  line.dataset.midY = mid[1];
  const u = Math.min(0.45, 14 / len);
  const from = pointAt(u);
  const tangent = add(add(control, dir, 0.5 * u * len), axis, 2 * bend * u);
  line.setAttribute('d', 'M' + from + 'Q' + tangent + ' ' + b);
}

const feet = ['front', 'back'];
const snapDir = (g) => unit(add([-g.axis[0], -g.axis[1]], g.heel, snapSlant));
const flickAngle = 0.92;

// Distance along a ray before it crosses a safe edge or footer button.
// A swipe can pass through gaps between controls. Only the drawing is constrained.
function previewRoom([x, y], [dx, dy], space) {
  const edge = dx ? ((dx > 0 ? space.right : space.left) - x) / dx : Infinity;
  if (dy <= 0) return Math.max(1, Math.min(edge, dy ? (space.top - y) / dy : Infinity));
  let limit = Math.min(edge, (space.bottom - y) / dy);
  const above = (space.footer - y) / dy;
  if (above >= limit) return Math.max(1, limit);
  const entry = x + dx * above;
  for (const { left, right } of space.buttons) {
    if (entry >= left - 3 && entry <= right + 3) return Math.max(1, above);
    if (dx > 0 && entry < left) limit = Math.min(limit, (left - 3 - x) / dx);
    if (dx < 0 && entry > right) limit = Math.min(limit, (right + 3 - x) / dx);
  }
  return Math.max(1, limit);
}

// Repeat a short scoop and a single flick in sync. Derive both strokes
// from the current stance and camera, just like a ridden varial kickflip.
function previewSwipes(g, swipes, space) {
  const { elapsed } = swipes;
  const t = elapsed % 2;
  const progress = smooth(t, 0.4, 1.35);
  const opacity = smooth(t, 0, 0.24) * (1 - smooth(t, 1.36, 1.65));
  const flick = unit(add(g.axis, g.heel, flickAngle));
  const slide = g.brushSize * flickReach, hook = g.size * scoopReach;
  const flickLength = Math.min(slide, previewRoom(g.start, flick, space));
  let scoopLength = Math.min(hook, previewRoom(g.tail, g.heel, space));
  // Check the curved part too when the hook reaches the bottom row.
  if (g.tail[1] + g.heel[1] * scoopLength > space.footer) {
    for (let i = 1; i < 16; i++) {
      const offset = hookOffset(g.heel, g.axis, i / 16);
      scoopLength = Math.min(scoopLength, previewRoom(g.tail, offset, space));
    }
  }
  swipes.fit(flickLength < slide - 1 || scoopLength < hook - 1);
  arrow('previewFlick', g.start, flick, flickLength, null, 'flickPrint', progress);
  arrow('previewScoop', g.tail, g.heel, scoopLength, g.axis, 'scoopPrint', progress);
  for (const id of ['flickPrint', 'scoopPrint']) $(id).style.opacity = opacity;
  $('swipeDemo').style.opacity = 1 - smooth(elapsed, 3.65, 4);
}
// A critically damped response to a moving target. Solve the spring in
// seconds so that pressure changes feel the same at 30, 60 and 120 Hz.
function follow(track, target, dt, frequency, limit = Infinity) {
  const delta = track.value - target;
  const c = track.velocity + frequency * delta;
  const decay = Math.exp(-frequency * dt);
  const next = target + (delta + dt * c) * decay;
  // A flick can arrive just one frame after contact. Limit how far the
  // legs can compress, even if two gestures arrive in the same event loop.
  if (Math.abs(next - track.value) > limit * dt) {
    track.velocity = Math.sign(next - track.value) * limit;
    track.value += track.velocity * dt;
    return track.value;
  }
  track.value = next;
  track.velocity = (track.velocity - dt * frequency * c) * decay;
  if (Math.abs(track.value - target) < 0.0001 && Math.abs(track.velocity) < 0.01) {
    track.value = target;
    track.velocity = 0;
  }
  return track.value;
}
function response() {
  return { value: 0, velocity: 0 };
}
function ring(id, p, planted, scale) {
  attr($(id + 'CatchPad'), { cx: p[0], cy: p[1], r: 19 * scale });
  const mark = $(id + 'Check');
  attr(mark, { transform: 'translate(' + p.join(' ') + ') scale(' + scale + ')' });
  mark.parentNode.classList.toggle('planted', planted);
}

export function boardControls(s, hooks) {
  const space = hooks.guideSpace ?? { top: 0, bottom: Infinity };
  let g,
    tail,
    front,
    launchTail,
    launchFront,
    strokes,
    released = 0,
    crouch = response(),
    unloading = false,
    sealed = false,
    confirmation = 0,
    correcting = 0;
  const held = new Set();
  let inputChanged = false;
  const plantMotion = { front: response(), back: response() };
  const control = { engaged: false, steer: 0 };
  const contacts = { front: null, back: null };
  const active = () => !!(tail || front || unloading);
  function invalidate() {
    // The next rendered frame supplies new positions and directions.
    // A tap between frames must never use the previous board's targets.
    g = null;
    $('thumbPads').toggleAttribute('hidden', true);
  }
  const phase = () => hooks.phase();
  const ready = () => phase() === 'air' && !!s.flight?.ready && !s.miss;
  const launchHeld = () => !!(launchTail || launchFront);
  const issue = () => (sealed ? null : s.catchIssue || 'late');
  // A system interruption can split an otherwise correct two-thumb catch.
  // Don't blame the returning thumb for that gap. A completed catch clears it.
  function diagnose(reason) {
    if (!sealed && s.catchIssue !== 'cancelled') s.catchIssue = reason;
  }
  function clearSetup() {
    tail = front = null;
    crouch = response();
    unloading = false;
    released = 0;
  }
  function clearCatch() {
    contacts.front = contacts.back = null;
    launchTail = launchFront = strokes = null;
    s.catchIssue = null;
    sealed = false;
    confirmation = correcting = 0;
    plantMotion.front = response();
    plantMotion.back = response();
    s.plants = null;
    s.placement = null;
  }
  function cancel() {
    const reset = active();
    if (s.plants && phase() === 'air') {
      diagnose('cancelled');
      if (s.flight?.checked && !sealed) hooks.unplant();
    }
    launchTail = launchFront = strokes = null;
    clearSetup();
    contacts.front = contacts.back = null;
    held.clear();
    if (reset) hooks.load(0);
  }
  function releaseLoad() {
    // Releasing an incomplete pop returns to the deck over a few frames.
    // Disarm the old strokes immediately so a retry can start mid-recovery.
    if (!crouch.value || phase() !== 'setup') return cancel();
    tail = front = null;
    released = 0;
    crouch.velocity = 0;
    unloading = true;
  }
  function touchGrip(id, p) {
    const spot = gripPoint(p, g);
    if (!spot) {
      diagnose('offboard');
      return null;
    }
    const side = spot.x < 0 ? 'front' : 'back';
    if (contacts[side]) {
      diagnose('same-side');
      return null;
    }
    contacts[side] = { id, origin: p, point: p, spot };
    // Regripping a rail changes steering, never the original catch score.
    if (!sealed) s.placement[side] = spot;
    return side;
  }
  function balance() {
    const { front, back } = contacts;
    control.engaged = !!(g && sealed && front && back && phase() === 'balance');
    control.steer = 0;
    if (control.engaged) {
      // The deck moves under the hands when the rider bends or leans.
      // Each thumb's own touchdown is neutral, never the moving projection.
      const span = clamp(g.size * 0.4, 22, 32);
      const shift = (touch) => clamp((touch.point[0] - touch.origin[0]) / span, -1, 1);
      control.steer = (shift(front) + shift(back)) * 0.5;
    }
    return control;
  }
  function expireContact() {
    // Each grip-up pass needs two fresh touches. Preserve the last failed
    // placement for coaching, but never carry a held thumb into a later pass.
    if (!sealed && !s.flight?.checked) contacts.front = contacts.back = null;
  }
  function releaseContact(side) {
    contacts[side] = null;
    if (!sealed && s.flight?.checked) hooks.unplant();
  }
  function plant(id, p) {
    if (!s.plants || sealed || launchHeld()) return;
    // An early tap can't wait on the grip for another turn. Allow a fresh
    // attempt on a later opening instead of ending the trick prematurely.
    if (!ready()) {
      // The last aligned pass may close well before touchdown. If none
      // remain, let the flight explain a missed or incomplete rotation.
      const upcoming = !s.flight || s.flight.pass < s.flight.passes.length;
      if (onBoard(p, g)) diagnose(upcoming ? 'early' : 'late');
      else diagnose('offboard');
      return;
    }
    expireContact();
    const side = touchGrip(id, p);
    if (!side) return;
    if (contacts.front != null && contacts.back != null) {
      const placement = s.placement;
      s.catchIssue = null;
      placement.last = side;
      placement.error = placementError(placement.front, placement.back);
      const flight = s.flight;
      sealed = hooks.catchBoard(placement) !== false;
      if (sealed) {
        confirmation = 0.32;
        const gradeTime = 0.805 + flight.timing * 0.085;
        placement.label = hooks.assisted?.() ? 'Guided' : catchGrade(placement.error, gradeTime).label;
      } else {
        contacts.front = contacts.back = null;
        if (s.flight?.checked) hooks.unplant();
      }
    } else {
      const other = side === 'front' ? 'back' : 'front';
      if (s.placement[other] && s.catchIssue !== 'drift') diagnose('nonoverlap');
      else if (!['drift', 'offboard'].includes(s.catchIssue)) diagnose('partial');
      if (hooks.plant(side) === false) contacts[side] = null;
    }
  }
  function down(e) {
    if (!g || e.pointerType !== 'touch' || !phase()) return false;
    const p = point(e);
    if (phase() === 'balance') {
      if (sealed) touchGrip(e.pointerId, p);
    } else if (phase() === 'air') {
      plant(e.pointerId, p);
    } else {
      const f = dist(p, g.guideStart ?? g.start),
        b = dist(p, g.tail);
      const near = Math.max(39, g.half * 1.46);
      if (!tail && b < f && (b <= near || (onBoard(p, g) && along(p, g.mid, g.axis) < -0.14 * g.length))) {
        unloading = false;
        tail = { id: e.pointerId, start: p, g, stroke: stroke(true), pull: 0, snapped: false, age: 0 };
        hooks.prepare();
      } else if (
        !front &&
        f < b &&
        (f <= near || (onBoard(p, g) && along(p, g.mid, g.axis) > -0.04 * g.length))
      ) {
        front = { id: e.pointerId, start: p, g, stroke: stroke(false), last: p, age: 0 };
        hooks.prepare();
      } else if (!active() && !hooks.street()) return false;
    }
    held.add(e.pointerId);
    inputChanged = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
    return true;
  }
  function tryLaunch(final) {
    if (!tail?.snapped || !front || phase() !== 'setup') return false;
    if (front.stroke.travel < (final ? 0.36 : 0.54)) return false;
    const pop = tail, brush = front;
    const input = launchImpulse(pop.stroke, brush.stroke);
    clearSetup();
    clearCatch();
    if (hooks.launch(input) !== false) {
      strokes = { tail: pop.stroke, front: brush.stroke };
      launchTail = held.has(pop.id) ? pop : null;
      launchFront = held.has(brush.id) ? brush : null;
      if (launchHeld()) diagnose('held');
      s.plants = { front: 0, back: 0 };
      s.placement = { front: null, back: null };
    }
    return true;
  }
  function record(finger, event) {
    const { start, g, stroke } = finger;
    const size = stroke.rear ? g.size : g.brushSize;
    function sample(e) {
      const p = point(e);
      sampleStroke(stroke,
        along(p, start, g.axis) / size,
        along(p, start, g.heel) / size,
        e.timeStamp);
    }
    for (const e of event.getCoalescedEvents?.() || []) sample(e);
    sample(event);
  }
  function pullTail(e) {
    record(tail, e);
    const { snap, reach } = tail.stroke;
    if (Math.abs(reach) >= 0.25 || snap >= 0.34) tail.snapped = true;
    tail.pull = clamp(Math.max(Math.abs(reach) / 0.51, snap / 0.75));
  }
  function move(e) {
    if (!held.has(e.pointerId)) return false;
    inputChanged = true;
    const p = point(e);
    if (tail?.id === e.pointerId) {
      if (front) pullTail(e);
      else tail.start = p;
    } else if (front?.id === e.pointerId) {
      front.last = p;
      if (tail) {
        front.age = 0;
        record(front, e);
      } else front.start = p;
    } else if ((launchFront?.id === e.pointerId || launchTail?.id === e.pointerId) &&
        s.t < 0.411 && phase() === 'air') {
      // Both strokes can extend through the last moment of the snap.
      // The axes stay fixed to touchdown as the nose tilts up.
      const finger = launchFront?.id === e.pointerId ? launchFront : launchTail;
      const before = finger.stroke.reach;
      record(finger, e);
      if (before !== finger.stroke.reach) {
        hooks.impulse(launchImpulse(strokes.tail, strokes.front));
      }
    } else if (g) {
      for (const side of feet) {
        const finger = contacts[side];
        if (finger?.id !== e.pointerId) continue;
        const balancing = phase() === 'balance';
        // A catch can start well beyond the bolts. Judge a deliberate
        // steering slide against its own origin, never against the trucks.
        const travel = dist(p, finger.origin);
        if (balancing) {
          if (travel > g.radius * 1.45) contacts[side] = null;
          else finger.point = p;
        } else if (!sealed && travel > 6) {
          const spot = gripPoint(p, g);
          if (!spot || (spot.x < 0 ? 'front' : 'back') !== side) {
            releaseContact(side);
            diagnose('drift');
          } else finger.point = p;
        }
      }
    }
    tryLaunch(false);
    return true;
  }
  function up(e, aborted = false) {
    if (!held.has(e.pointerId)) return false;
    inputChanged = true;
    // Some devices coalesce the last movement with finger lift.
    if (!aborted && (front?.id === e.pointerId || tail?.id === e.pointerId ||
        launchFront?.id === e.pointerId || launchTail?.id === e.pointerId))
      move(e);
    held.delete(e.pointerId);
    if (launchFront?.id === e.pointerId) launchFront = null;
    if (launchTail?.id === e.pointerId) launchTail = null;
    if (!launchHeld()) strokes = null;
    if (aborted && phase() === 'air') diagnose('cancelled');
    else if (!launchHeld() && s.catchIssue === 'held') {
      s.catchIssue = contacts.front || contacts.back ? 'partial' : null;
    }
    for (const side of feet) if (contacts[side]?.id === e.pointerId) releaseContact(side);
    if (front?.id !== e.pointerId && tail?.id !== e.pointerId) return true;
    if (aborted) releaseLoad();
    else if (!tryLaunch(true)) {
      if (tail?.id === e.pointerId && front && tail.snapped) released = 0.16;
      else {
        const end = s.nollie ? 'nose' : 'tail';
        hooks.hint(tail?.snapped ? slideHint() : tail?.stroke.travel >= 0.45
          ? 'Pull past the ' + end + ', then curve around.'
          : 'Use both thumbs. Snap or curve the ' + end + '.');
        releaseLoad();
      }
    }
    return true;
  }
  function slideHint() {
    return s.nollie ? 'Slide the back thumb as you pop.' : 'Slide the front thumb as you pop.';
  }
  function update(dt) {
    confirmation = Math.max(0, confirmation - dt);
    expireContact();
    if (s.plants && !s.miss) {
      for (const side of feet) {
        const pressed = sealed || contacts[side] != null;
        s.plants[side] = follow(plantMotion[side], Number(pressed), dt, pressed ? 66 : 52);
      }
    }
    if (!active()) return;
    if (phase() !== 'setup') return cancel();
    if (unloading) {
      const next = follow(crouch, 0, dt, 58, 10.5);
      if (next < 0.003) {
        unloading = false;
        crouch = response();
        hooks.load(0);
      } else hooks.load(next);
      return;
    }
    if (released > 0) {
      released -= dt;
      if (released <= 0) return releaseLoad();
    }
    if (tail) {
      // Swipes can overlap in either event order. A much earlier front
      // swipe cannot be banked and used to pop with the tail alone.
      if (front && !tail.snapped && (front.age += dt) > 0.18) {
        front.start = front.last;
        front.stroke = stroke(false);
        front.age = 0;
      }
      if (tail.snapped && (tail.age += dt) > 0.55) {
        hooks.hint(slideHint());
        return releaseLoad();
      }
      // Rock the deck on the wheels at the pop end until the other foot slides.
      const target = 1 + tail.pull * 0.6;
      if (crouch.value !== target || crouch.velocity) {
        hooks.load(follow(crouch, target, dt, tail.snapped ? 55 : 40, 6.65));
      }
    }
  }
  function draw(view, inputOnly = false) {
    if (inputOnly && !inputChanged) return;
    inputChanged = false;
    const state = phase();
    const lit = ready();
    expireContact();
    const pads = state === 'setup' && touchDevice && !document.body.classList.contains('clean');
    const node = $('onGrip');
    const balancing = state === 'balance' && sealed;
    const catching = touchDevice && !!s.plants && (lit || confirmation > 0 || balancing);
    const fore = (sealed && !balancing) || contacts.front != null,
      aft = (sealed && !balancing) || contacts.back != null;
    const planted = !catching ? 'none' : fore && aft ? 'both' : fore ? 'front' : aft ? 'back' : 'none';
    const engaged = balancing && fore && aft;
    if (node.dataset.balance !== String(balancing)) node.dataset.balance = String(balancing);
    if (node.dataset.engaged !== String(engaged)) node.dataset.engaged = String(engaged);
    if (balancing) node.dataset.tilt = s.line.tilt.toFixed(4);
    else if (node.dataset.tilt) delete node.dataset.tilt;
    if (node.dataset.ready !== String(lit)) node.dataset.ready = String(lit);
    if (node.dataset.planted !== planted) node.dataset.planted = planted;
    $('thumbPads').toggleAttribute('hidden', !pads);
    $('catchPads').toggleAttribute('hidden', !catching);
    if ((!state && !catching) || (!touchDevice && !lit)) {
      g = null;
      return;
    }
    if (!inputOnly || !g) g = layout(view, s);
    if (lit) {
      node.dataset.spin = String(Math.round(s.flight.spin));
      node.dataset.roll = String(Math.round(s.flight.roll));
      node.dataset.x = g.mid[0];
      node.dataset.y = g.mid[1];
    }
    if (catching) {
      const marks = {};
      for (const side of feet) {
        const spot = contacts[side]?.spot ?? (sealed ? s.placement?.[side] : null);
        marks[side] = spot ? g.grip(spot.x, spot.z) : g.bolts[side];
      }
      const markerScale = clamp(dist(marks.front, marks.back) / 44, 0.48, 1);
      ring('front', marks.front, fore, markerScale);
      ring('tail', marks.back, aft, markerScale);
      const label = $('catchWord');
      const verdict = s.placement?.label?.toUpperCase() || 'CAUGHT';
      const word = balancing
        ? engaged
          ? confirmation > 0
            ? verdict
            : 'HOLD'
          : fore || aft
            ? '1 MORE'
            : 'PRESS'
        : sealed
          ? verdict
          : fore || aft
            ? '1 MORE'
            : 'CATCH';
      if (label.textContent !== word) label.textContent = word;
      const scale = clamp(dist(g.bolts.front, g.bolts.back) / 110, 0.74, 1);
      // On a narrow catch, lift the grade just clear of the checkmarks.
      // Leave the arrow between the thumbs whenever there's room.
      const badge = [...g.mid];
      for (const p of [marks.front, marks.back]) {
        if (Math.abs(p[0] - badge[0]) < 30 * scale + 22 && Math.abs(p[1] - badge[1]) < 11 * scale + 22)
          badge[1] = Math.min(p[1], badge[1]) - 38;
      }
      const mark = $('catchMark');
      attr(mark, { transform: 'translate(' + badge.join(' ') + ') scale(' + scale + ')' });
      mark.classList.toggle('sketchy', word === 'SKETCHY');
      const tilt = balancing ? s.line.tilt : 0;
      // Hysteresis keeps the arrow from flickering when the board is level.
      if (!engaged || Math.abs(tilt) < 0.075) correcting = 0;
      else if (Math.abs(tilt) > 0.12) correcting = -Math.sign(tilt);
      const shift = !!correcting;
      $('leanArrow').toggleAttribute('hidden', !shift);
      label.toggleAttribute('hidden', shift);
      if (shift) {
        attr($('leanArrow'), { transform: 'scale(' + correcting + ' 1)' });
        $('leanArrow').lastElementChild.style.opacity = clamp((Math.abs(tilt) - 0.12) / 0.36);
      }
      $('catchMark').classList.toggle('warning', engaged && Math.abs(tilt) > 0.55);
      if (balancing) {
        for (const side of feet) {
          const finger = contacts[side];
          const dx = finger ? clamp((finger.point[0] - finger.origin[0]) * 0.5, -13, 13) : 0;
          const dot = $(side + 'Weight');
          attr(dot, { cx: marks[side][0] + dx, cy: marks[side][1] });
          dot.toggleAttribute('hidden', !finger);
        }
      }
    }
    if (!pads) return;
    const side = s.nollie ? (s.goofy ? -1 : 1) : 0;
    const free = s.free && !hooks.street();
    if (free) {
      const demo = hooks.swipes?.elapsed >= 0;
      $('thumbArrow').toggleAttribute('hidden', true);
      $('scoopArrow').toggleAttribute('hidden', true);
      mark('tail', g.tail, !!tail, demo ? 'SCOOP' : tail?.snapped ? 'POP' : s.nollie ? 'NOSE' : 'TAIL', side);
      mark('front', g.start, !!front, demo ? 'FLICK' : s.nollie ? 'BACK' : 'FRONT');
      $('frontMark').classList.toggle('below', g.start[1] - 52 < space.top);
      if (demo) previewSwipes(g, hooks.swipes, space);
      return;
    }
    const tr = tricks[s.idx];
    const slide = tr.roll === 2 ? doubleReach : tr.roll ? flickReach : 1;
    const wide = Math.abs(tr.spin) > 1;
    const snap = wide ? sweepReach : tr.spin ? scoopReach : 0.83;
    const dir = unit(add(g.axis, g.heel, tr.roll ? Math.sign(tr.roll) * flickAngle : 0));
    mark(
      'tail',
      g.tail,
      !!tail,
      tail?.snapped ? 'POP' : !snap ? 'OFF' : tr.spin ? 'SCOOP' : 'SNAP',
      side,
    );
    // Start long vertical flicks on the opposite edge of the shoe. Keep
    // the stroke length, direction and sensitivity identical to Free skate.
    const reach = g.brushSize * slide;
    const endY = g.start[1] + dir[1] * reach;
    const maxShift = Math.min(46, g.size * 0.85);
    const shift = clamp(clamp(endY, space.top, space.bottom) - endY, -maxShift, maxShift);
    g.guideStart = [g.start[0], g.start[1] + shift];
    mark('front', g.guideStart, !!front, !slide ? 'OFF' : tr.roll ? 'FLICK' : 'SLIDE');
    $('frontMark').classList.toggle('below', dir[1] < -0.62 ||
      (dir[1] < 0.5 && g.guideStart[1] - 52 < space.top));
    arrow('thumbArrow', g.guideStart, dir, reach);
    const scoop = tr.spin < 0 ? [-g.heel[0], -g.heel[1]] : g.heel;
    arrow('scoopArrow', g.tail, tr.spin ? scoop : snapDir(g), g.size * snap, tr.spin ? g.axis : null);
  }
  return { down, move, up, update, draw, active, cancel, invalidate, clearCatch, balance, issue, launchHeld };
}
