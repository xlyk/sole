import { tricks, clamp, mix, demoContacts } from './motion.js';
import { sound } from './audio.js';
const $ = (id) => document.getElementById(id);
const write = (id, t) => {
  if ($(id).textContent !== t) $(id).textContent = t;
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const points = (list) => list.map((e) => e.x.toFixed(2) + ',' + e.y.toFixed(2)).join(' ');
// The player advances the trick by following the projected path of the
// actual shoe, including the rise and rotation of the rider's head.
export function tracer(s, view, onTime) {
  let token = '',
    path = [],
    now = 0,
    far = 0,
    moving = false,
    hand,
    precision = 0,
    covered = 0,
    stage = 0,
    landing = false,
    pointsLost = 0;
  function reset() {
    token = '';
    moving = false;
    landing = false;
    now = stage = precision = covered = pointsLost = 0;
    hand = null;
  }
  const dot = (e, r, fill, stroke, w = 2) =>
    '<circle cx="' +
    e.x +
    '" cy="' +
    e.y +
    '" r="' +
    r +
    '" fill="' +
    fill +
    '" stroke="' +
    stroke +
    '" stroke-width="' +
    w +
    '"/>';
  function rebuild() {
    const tr = tricks[s.idx];
    path = [];
    let length = 0,
      furthest = 0;
    for (let n = 0; n <= 122; n++) {
      let t = 0.33 + n * 0.004;
      const pt = view.draw({ ...s, t }, 0, true);
      if (n) length += dist(path[n - 1], pt);
      path.push({ ...pt, t, u: length });
      const mag = dist(pt, path[0]);
      if (mag > furthest && t < 0.682) {
        far = n;
        furthest = mag;
      }
    }
    far = clamp(far, 36, 95);
    // A nose scoop starts high in the frame. Keep the controls opposite
    // the actual shoe, including goofy stance and fisheye projection.
    $('trackInstructions').classList.toggle('right', path[0].x < innerWidth / 2);
  }
  let lastStep = -1, lastHand, lastStage;
  function screen() {
    const key = [s.idx, s.goofy, s.nollie, s.traceFoot, s.fisheye, innerWidth, innerHeight].join(':');
    if (token !== key) {
      reset();
      token = key;
      rebuild();
      onTime(0.33);
      lastStep = -1;
    }
    // No new SVG or text while the rider studies a stationary trace.
    if (lastStep === now && lastHand === hand && lastStage === stage) return;
    lastStep = now;
    lastHand = hand;
    lastStage = stage;
    const tr = tricks[s.idx],
      rear = tr.spin && tr.roll ? s.traceFoot === 'back' : !!tr.spin !== !!s.nollie,
      foot = rear ? (s.goofy ? 'Left' : 'Right') : s.goofy ? 'Right' : 'Left';
    const score = covered ? Math.round(100 * clamp(1 - (precision + pointsLost) / covered)) : 0;

    const p = path[now],
      end = path[stage ? path.length - 1 : far];
    const verb = stage ? 'Return' : rear === !!s.nollie && tr.spin ? 'Flick' : tr.move;
    $('traceFoot').hidden = !(tr.roll && tr.spin);
    write('traceFoot', rear ? 'Trace front' : 'Trace back');
    const msg = stage === 2 ? 'Trace complete' : verb + '  ·  ' + foot + ' foot';
    write('traceVerb', msg);
    write(
      'tracePrompt',
      stage === 2
        ? score + '% path accuracy'
        : moving
          ? hand && dist(p, hand) > tolerance()
            ? 'Move back to the ring'
            : stage
              ? 'Guide the foot back over the bolts.'
              : 'Keep tracing toward the arrow.'
          : now
            ? 'Pick up at the ring.'
            : 'Drag the ring along the line.',
    );
    write('angleData', 'Flip ' + Math.round(p.roll) + '°     /     Spin ' + Math.round(p.spin) + '°');
    write('traceAgain', stage === 2 ? 'Try again' : 'Reset');
    if (stage === 2) {
      $('paths').innerHTML = '';
      return;
    }
    const next = path.slice(now, stage ? path.length : far + 1);
    const lead = now;
    const stroke = (d, c, w, extra = '') =>
      '<polyline points="' + points(d) + '" stroke="' + c + '" stroke-width="' + w + '" ' + extra + '/>';
    const lime = rear ? '#ffffff' : '#deff44';
    const col = stage ? '#78e8ff' : lime;
    let out = '<g fill="none" stroke-linecap="round" stroke-linejoin="round">';
    if (tr.roll && tr.spin) out += '<g opacity=".6">' +
      dot(p.other, 7, '#13171ccc', rear ? '#deff44' : '#fff') + '</g>';
    const history = path.slice(0, lead + 1);
    if (history.length > 1)
      out += stroke(history, '#11171495', 5) + stroke(history, lime, 2, 'opacity=".79"');
    out += stroke(next, '#0b1117a5', 10) + stroke(next, col, 4);
    const prev = path[Math.max(0, (stage ? path.length - 1 : far) - 11)];
    const angle = (Math.atan2(end.y - prev.y, end.x - prev.x) * 180) / Math.PI;
    out +=
      '<path transform="translate(' +
      end.x +
      ',' +
      end.y +
      ') rotate(' +
      angle +
      ')" d="M-15 -10 0 0 -15 10" stroke="#0c0f14a9" stroke-width="9"/><path transform="translate(' +
      end.x +
      ',' +
      end.y +
      ') rotate(' +
      angle +
      ')" d="M-15 -10 0 0 -15 10" stroke="' +
      col +
      '" stroke-width="5"/>';
    const r = clamp(innerWidth * 0.018, 15, 25);
    out += dot(p, r + 2, '#0b10164d', '#0f161a75', 5) + dot(p, r, '#0b111488', col, 3) + dot(p, 5, col, col);
    if (moving && hand) {
      out +=
        '<path d="M' +
        p.x +
        ' ' +
        p.y +
        'L' +
        hand.x +
        ' ' +
        hand.y +
        '" stroke="' +
        (dist(p, hand) > tolerance() ? '#ff8855' : col) +
        '" stroke-width="2"/>' +
        dot(hand, 6, 'white', '#15191199');
    }
    $('paths').innerHTML = out + '</g>';
  }
  function tolerance() {
    return clamp(innerWidth * 0.036, 26, 62);
  }
  function down(e) {
    if (stage === 2 || !path.length) return;
    const pt = { x: e.clientX, y: e.clientY };
    if (dist(pt, path[now]) > tolerance() * 1.2) return;
    moving = true;
    hand = pt;
  }
  function advance(pt) {
    const active = path[now],
      limit = stage ? path.length - 1 : far;
    const max = tolerance();
    let idx = now,
      delta = dist(active, pt);
    for (let i = now + 1; i <= limit && path[i].u - active.u < max * 0.78; i++) {
      let d = dist(path[i], pt);
      if (d <= delta + 0.001) {
        delta = d;
        idx = i;
      }
    }
    if (delta > max) {
      pointsLost += 0.7;
      return;
    }
    if (dist(pt, path[limit]) < Math.min(14, max * 0.4) && path[limit].u - active.u < max) idx = limit;
    if (idx <= now) return;
    const dx = path[idx].u - active.u;
    covered += dx;
    precision += dx * Math.min(1, delta / max);
    const before = path[now].t;
    now = idx;
    onTime(path[idx].t);
    if (before < 0.411 && s.t >= 0.411) sound('snap');
    if (before < 0.478 && s.t >= 0.478 && tricks[s.idx].roll) sound('flick');
    cueContacts(before, s.t);
    if (idx === limit) {
      if (stage === 0) {
        stage = 1;
        sound('tick');
      } else {
        stage = 2;
        landing = true;
        moving = false;

      }
    }
  }
  function move(e) {
    if (!moving) return;
    const end = { x: e.clientX, y: e.clientY },
      N = Math.max(1, Math.ceil(dist(hand, end) / 4));
    for (let k = 1; k <= N && moving; k++)
      advance({ x: mix(hand.x, end.x, k / N), y: mix(hand.y, end.y, k / N) });
    hand = end;
  }
  function cueContacts(before, after) {
    const times = demoContacts(tricks[s.idx], s.nollie);
    if (before < times.front && after >= times.front) sound('catchFront');
    if (before < times.back && after >= times.back) sound('catchBack');
  }
  function tick(dt) {
    if (landing) {
      if (s.t < 0.96 && s.t + dt * 0.54 >= 0.96) sound('land');
      cueContacts(s.t, s.t + dt * 0.54);
      onTime(Math.min(1.24, s.t + dt * 0.54));
      if (s.t >= 1.24) {
        sound('perfect');
        landing = false;
      }
    }
    screen();
  }
  return {
    reset,
    tick,
    down,
    move,
    up: () => {
      moving = false;
      hand = null;
    },
  };
}
