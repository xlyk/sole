import { tricks, clamp, mix, smooth, catchReady, catchEnd, catchGrade, liveTrickRate } from './motion.js';
import { createFlight, advanceFlight, checkFoot, releaseFoot, secureFlight, missFlight, updateImpulse } from './flight.js';
import { recognize, missAdvice, rotationText, trickName } from './recognition.js';
const layouts = [
  [
    'First Light',
    'Rookie',
    3.94,
    0,
    ['bar', 'gap', 'rail', 'cone', 'box'],
    [0, 0, 0.65, -0.65, 0.1],
    [4, 0, 3, 1, 2],
  ],
  [
    'Switchyard',
    'Skilled',
    4.12,
    1,
    ['cone', 'box', 'bar', 'rail', 'gap'],
    [0.4, -1, 0.38, 1.4, 0.12],
    [0, 5, 6, 1, 2],
  ],
  [
    'Midnight Run',
    'Expert',
    4.41,
    2,
    ['rail', 'cone', 'box', 'gap', 'rail'],
    [-0.6, 1.4, -0.28, -1.4, 0.1],
    [5, 2, 6, 7, 0],
  ],
];
export const names = {
  bar: 'Barrier',
  gap: 'Drain gap',
  rail: 'Flat rail',
  cone: 'Cones',
  box: 'Manual pad',
};
const sizes = {
  bar: [0.18, 0.14, 2.1],
  gap: [0.008, 0.78, 2.16],
  rail: [0.26, 2.52, 0.07],
  cone: [0.206, 0.24, 1.95],
  box: [0.24, 2.45, 0.5],
};
export const runs = layouts.map(([name, skill, speed, sky, kinds, zs, calls], i) => ({
  name,
  skill,
  speed,
  sky,
  i,
  // Approach seconds on either side of takeoff. The HUD, input and
  // obstacle correction all use the same band.
  pop: [0.21, 0.17, 0.13][i],
  catchPrecision: [0.087, 0.069, 0.052][i],
  catchMargin: [0.16, 0.13, 0.1][i],
  route: kinds.map((kind, j) => {
    const [h, l, width] = sizes[kind],
      isLong = kind === 'rail' || kind === 'box';
    const height = h + (kind === 'gap' ? 0 : i * 0.03),
      length = l + (isLong ? 0.18 : kind === 'gap' ? 0.15 : 0) * i;
    const at = [8, 16.08, 24.23, 32.47, 40.65][j],
      start = at - length * 0.5,
      end = at + length * 0.5;
    // Center a clearance jump near the apex. On a rail the trucks should
    // meet the metal just beyond the leading end on the way back down.
    const takeoff = isLong ? start + 0.59 - 0.96 * speed : at - 0.683 * speed;
    return {
      x: 23 - at,
      z: zs[j],
      height,
      length,
      width,
      kind,
      at,
      start,
      end,
      isLong,
      takeoff,
      call: calls[j],
    };
  }),
}));
const grades = ['Perfect', 'Clean', 'Solid', 'Sketchy'];
function grade(error, caught) {
  const tier = error < 0.27 ? 0 : error < 0.68 ? 1 : 2;
  if (!caught) return tier === 2 ? 'Saved' : grades[tier];
  // A centered pop or a steady grind can't upgrade an off-center catch.
  return grades[Math.max(tier, grades.indexOf(caught.label))];
}
const preset = tricks.map(tr => recognize({ caught: true, caughtSpin: tr.spin || 0, caughtRoll: tr.roll || 0 }));
// Start loading one edge just before contact and finish as the knees bend.
const weightTransfer = (t) => smooth(t, 0.895, 1.018);
// A freely spinning deck can pass through grip-up much faster than a
// preset. Extend only those aligned passes, never the wait for the first.
const freeCatchMargin = 0.09;
const secondThumbMargin = 0.08;
const regripTime = 0.38;

function thumbSteer(control) {
  if (!control?.engaged || !Number.isFinite(control.steer)) return 0;
  const amount = Math.abs(control.steer);
  return Math.sign(control.steer) * clamp((amount - 0.05) / 0.95);
}
export function pathAt(route, d) {
  let last = 0,
    z = 0;
  for (let j = 0; j <= route.length; j++) {
    const o = route[j] || { start: 46, z: 0 };
    const next = o.start - 1.15;
    if (d < next) return mix(z, o.z, smooth(d, last, next));
    if (!route[j]) return 0;
    last = o.end + 0.8;
    z = o.z;
    if (d < last) return z;
  }
  return 0;
}
const sampleFields = [
  'clock',
  'd',
  'idx',
  't',
  'reverse',
  'height',
  'tilt',
  'manual',
  'look',
  'lean',
  'gate',
  'grind',
  'scale',
  'score',
  'chain',
  'impact',
  'popLift',
];
// Record the actual trajectory before projection. The replay can change view,
// light and playback speed without changing an input or resimulating a catch.
const tapePrecision = (value) => Math.round(Number(value) * 10000) / 10000;
export function sample(a) {
  const frame = sampleFields.map((k) => tapePrecision(a[k]));
  // Preserve the first 19 columns of personal bests. Save unwrapped angles
  // for scrubbing through intermediate passes and catches on either edge.
  if (a.plants) frame.push(tapePrecision(a.plants.front), tapePrecision(a.plants.back));
  const f = a.flight;
  if (f) {
    if (!a.plants) frame.push(null, null);
    frame.push(tapePrecision(f.spin), tapePrecision(f.roll), tapePrecision(f.input.spin), tapePrecision(f.input.roll),
      Number(f.ready), Number(f.checked), Number(f.caught));
  }
  return frame;
}
export function frameAt(tape, time) {
  // A tail snap can share a timestamp with the last crouch sample. Match
  // the stored precision so playback selects the latest pose at that instant.
  time = tapePrecision(time);
  const frames = tape.frames;
  let a = 0,
    b = frames.length - 1;
  while (a + 1 < b) {
    const mid = (a + b) >> 1;
    if (frames[mid][0] <= time) a = mid;
    else b = mid;
  }
  const l = frames[a],
    r = frames[b],
    u = time >= r[0] ? 1 : clamp((time - l[0]) / (r[0] - l[0] || 1)),
    f = {};
  sampleFields.forEach((k, i) => {
    f[k] =
      ['idx', 'reverse', 'gate', 'grind', 'score', 'chain'].includes(k) || (k === 't' && r[i] < l[i])
        ? u < 1
          ? l[i]
          : r[i]
        : mix(l[i], r[i], u);
  });
  // Interpolate each shoe independently. A missing channel means the
  // automatic foot animation is in use, distinct from two hovering shoes.
  const i = sampleFields.length;
  const from = u < 1 ? l : r;
  const to = r[i] != null ? r : from;
  f.plants =
    from[i] != null ? { front: mix(from[i], to[i], u), back: mix(from[i + 1], to[i + 1], u) } : null;
  // Both landing points are fixed for this trick. Give the first shoe its
  // destination before the second arrives, using the recorded plant weights.
  const result = tape.miss ?? tape.results?.[f.gate];
  // The pop end belongs to each spot. Old tapes contain tail pops only.
  const lastPop = result ?? tape.results?.at(-1);
  f.nollie = !!(lastPop?.nollie || lastPop?.move?.nollie);
  const j = i + 2;
  if (from.length >= j + 7) {
    const end = r.length >= j + 7 ? r : from;
    const caught = !!from[j + 6];
    f.flight = {
      t: f.t,
      spin: mix(from[j], end[j], u),
      roll: mix(from[j + 1], end[j + 1], u),
      input: { spin: from[j + 2], roll: from[j + 3] },
      ready: !!from[j + 4],
      checked: !!from[j + 5],
      caught,
      caughtAt: caught ? result?.caughtAt : undefined,
      caughtSpin: caught ? result?.move?.spin : undefined,
      caughtRoll: caught ? result?.move?.roll : undefined,
    };
  }
  f.flick = result && f.clock >= result.time ? result.flick ?? 1 : 1;
  f.placement = result?.placement && f.clock >= result.time ? result.placement : null;
  return f;
}
export class Line {
  constructor(id, goofy = false, cue = () => {}, touch = false, trickRate = 0.5, creative = false) {
    this.run = runs[id];
    this.goofy = goofy;
    this.nollie = false;
    this.cue = cue;
    this.touch = touch;
    this.trickRate = trickRate;
    this.creative = creative;
    Object.assign(this, {
      clock: 0,
      d: 0,
      gate: 0,
      score: 0,
      chain: 0,
      topChain: 0,
      retries: 0,
      reverse: false,
      tilt: 0,
      manual: 0,
      grind: 0,
      lean: 0,
      scale: 1,
      blendAt: -1,
      look: 1,
      height: 0,
      impact: 0,
      impactAt: null,
      popLift: 0,
      state: 'ride',
      stamp: -99,
    });
    this.tape = { id, goofy, creative, frames: [], results: [], cues: [] };
    this.begin();
  }
  get obstacle() {
    return this.run.route[this.gate];
  }
  get speed() {
    return this.run.speed;
  }
  get needsGrip() {
    return (
      this.touch &&
      this.state === 'ride' &&
      !!this.obstacle?.isLong &&
      (this.phase === 'lock' || this.phase === 'balance')
    );
  }
  begin() {
    this.phase = this.obstacle ? 'pop' : 'out';
    if (!this.gate) this.speedPhase = this.phase;
    this.t = 0;
    this.flick = 1;
    this.flight = this.move = null;
    this.popTime = null;
    this.caughtAt = null;
    this.plants = null;
    this.placement = null;
    this.catchGrade = null;
    this.gripLost = 0;
    this.miss = false;
    this.idx = this.obstacle?.call ?? this.idx;
    this.error = 0;
    this.mark = {
      clock: this.clock,
      d: this.d,
      n: this.tape.frames.length,
      c: this.tape.cues.length,
      reverse: this.reverse,
    };
    this.hint = '';
    this.prompted = false;
    this.save(true);
  }
  save(force = false) {
    const frames = this.tape.frames;
    // Resolve the brief compression at 120 Hz, then return to 60 Hz.
    const interval = this.impactAt != null && this.clock - this.impactAt < 0.08 ? 0.008 : 0.0162;
    if (force || !frames.length || this.clock - frames.at(-1)[0] >= interval) frames.push(sample(this));
  }
  signal(s) {
    this.cue(s);
    this.tape.cues.push([this.clock, s]);
  }
  select(i) {
    if (!this.touch && this.phase === 'pop' && this.state === 'ride')
      this.idx = (i + tricks.length) % tricks.length;
  }
  load(amount) {
    // The tail pull can pivot on the rear wheels, short of takeoff at 0.411 s.
    if (this.phase === 'pop' && this.state === 'ride') this.t = 0.226 * clamp(amount, 0, 1.6);
  }
  retry(interrupted = false) {
    const { clock, d, n, c, reverse } = this.mark;
    Object.assign(this, {
      state: 'ride',
      phase: 'pop',
      speedPhase: 'pop',
      blendAt: -1,
      stamp: -99,
      chain: interrupted ? this.chain : 0,
      clock,
      d,
      reverse,
      t: 0,
      flick: 1,
      flight: null,
      move: null,
      popTime: null,
      scale: 1,
      height: 0,
      tilt: 0,
      manual: 0,
      grind: 0,
      lean: 0,
      impact: 0,
      impactAt: null,
      popLift: 0,
      look: 1,
      hint: '',
      caughtAt: null,
      plants: null,
      placement: null,
      catchGrade: null,
      gripLost: 0,
      miss: false,
      prompted: false,
    });
    if (this.touch) this.idx = this.obstacle.call;
    this.tape.frames.length = n;
    this.tape.cues.length = c;
    this.save(true);
  }
  meter() {
    const bal = this.phase === 'balance';
    if (!bal && this.phase !== 'pop') return null;
    const center = bal ? 0.5 : 0.705;
    const dt = (this.d - this.obstacle.takeoff) / this.speed;
    const span = Math.min(1.15, (this.obstacle.takeoff - this.mark.d) / this.speed);
    const width = bal ? 0.305 : Math.min(0.24, (this.run.pop * center) / span);
    const amt = bal ? this.tilt : dt / this.run.pop;
    return {
      amt,
      center,
      width,
      active: Math.abs(amt) <= 1,
      progress: clamp(bal ? 0.5 + this.tilt * 0.46 : center + width * amt),
      dt,
    };
  }
  fail(message, hint) {
    if (this.grind === 1) this.signal('grindOff');
    this.grind = 0;
    this.state = 'miss';
    this.retries++;
    this.reason = message;
    this.hint = hint;
    this.save(true);
    this.signal('bail');
  }
  // A failed attempt never enters the score table. Keep its original clock
  // for the lighting, camera and sound, even after a checkpoint rewind.
  missedSpot(placement) {
    if (this.state !== 'miss') return null;
    return {
      id: this.run.i,
      goofy: this.goofy,
      creative: this.creative,
      frames: this.tape.frames.slice(this.mark.n),
      cues: this.tape.cues.slice(this.mark.c),
      results: [],
      miss: {
        nollie: this.nollie,
        at: this.clock,
        reason: this.reason,
        time: this.popTime ?? Infinity,
        caughtAt: this.caughtAt,
        miss: this.miss,
        flick: this.flick,
        move: this.move,
        angles: this.flight && rotationText(this.flight.spin, this.flight.roll),
        catchGrade: this.catchGrade,
        placement: this.placement ?? (this.phase === 'catch' ? placement : null),
      },
    };
  }
  land(peak) {
    // Compression follows contact. Store the resulting camera motion in
    // the normal frame samples so clips reproduce it at every playback rate.
    this.impact = 0;
    this.impactAt = this.clock;
    this.impactPeak = peak;
    this.signal('land');
  }
  impulse(input) {
    if (this.flight && this.phase === 'catch' && Number.isFinite(input?.spin) && Number.isFinite(input?.roll))
      updateImpulse(this.flight, input);
  }
  plant(foot) {
    if (this.phase !== 'catch' || !checkFoot(this.flight)) return false;
    this.signal(foot === 'front' ? 'plantFront' : 'plantBack');
    this.save(true);
    return true;
  }
  unplant() {
    if (!this.flight?.checked || this.phase !== 'catch') return;
    releaseFoot(this.flight);
    this.save(true);
  }
  press(input, flick = 1) {
    if (this.state === 'miss') return this.retry();
    if (this.state !== 'ride') return;
    if (this.phase === 'pop') {
      const free = Number.isFinite(input?.spin) && Number.isFinite(input?.roll);
      if (!free && (this.touch || input !== undefined) && (!Number.isInteger(input) || !tricks[input])) return;
      const { amt, active, dt } = this.meter();
      if (!active)
        return this.fail(
          dt < 0 ? 'Early pop' : 'Late pop',
          dt < 0
            ? 'Wait for the pop marker to reach the band.'
            : 'Pop a little sooner, as the marker reaches the band.',
        );
      // The call guides foot setup. Only the motion stopped by both feet
      // decides what was performed, including an earlier pass on a double.
      if (free) this.flight = createFlight(input, this.t, secondThumbMargin);
      else if (input !== undefined) this.idx = input;
      this.flick = flick;
      this.popError = amt;
      this.phase = 'catch';
      this.caughtAt = Infinity;
      this.preload = this.t;
      this.popLook = this.look;
      this.startD = this.d;
      this.popTime = tapePrecision(this.clock);
      this.prompted = false;
      // Reward a center pop with extra airtime. Ramp the approach speed
      // during the flight so both trucks can settle on a narrow target.
      this.distError = this.startD - this.obstacle.takeoff;
      this.save(true);
    } else if (this.phase === 'catch') {
      if (this.flight) {
        if (!secureFlight(this.flight)) return false;
        this.move = recognize(this.flight, this.nollie);
      } else if (!catchReady(tricks[this.idx], this.t, this.flick)) {
        this.miss = this.t > catchEnd ? 'late' : true;
        if (this.miss === true) this.caughtAt = this.t;
        return this.fail(
          this.miss === true ? 'Early catch' : 'Late catch',
          this.touch
            ? 'Lift both thumbs. When the bolts light up, catch each half of the deck with one thumb.'
            : this.miss === true
              ? 'Wait for the board to level out with the grip facing up.'
              : 'Catch as the grip comes back up, before the wheels touch down.',
        );
      }
      this.caughtAt = this.t;
      this.catchError = this.flight?.timing ?? clamp((this.t - 0.805) / this.run.catchPrecision, -1, 1);
      if (input) {
        // Later balance slides and regrips must not change the first catch.
        const { error, front, back } = input;
        this.placement = { error, front: { ...front }, back: { ...back } };
        this.catchGrade = catchGrade(error, this.flight ? 0.805 + this.catchError * 0.085 : this.t);
      }
      this.phase = 'lock';
      if (this.obstacle.isLong) {
        // Alternate the direction of drift between the rail and manual pad.
        const right = this.touch ? (this.gate + this.run.i) % 4 < 2 : this.gate % 2 === 1;
        this.drift = right ? 1 : -1;
        this.entryTilt = this.drift * (0.2 + Math.abs(this.catchError) * 0.16);
      }
      this.signal(input?.last === 'front' ? 'catchFront' : input?.last === 'back' ? 'catchBack' : 'catch');
      this.error = Math.max(Math.abs(this.catchError), Math.abs(this.popError));
      this.save(true);
    }
  }
  bank() {
    const o = this.obstacle;
    const move = this.move ?? preset[this.idx];
    const timing = 1 - 0.18 * (Math.abs(this.popError) + Math.abs(this.catchError));
    // Weight placement only on the trick itself. Keep the full called-trick
    // bonus and award rail/manual control for steering independently.
    const quality = timing * mix(0.6, 1, this.catchGrade?.quality ?? 1);
    const control = o.isLong ? Math.round(330 * clamp(1 - this.wobble * 0.85)) : 0;
    const last = this.tape.results.at(-1);
    const repeat = (last?.move ?? preset[last?.idx])?.key === move.key;
    const multiplier = 1 + 0.25 * this.chain;
    const pts = Math.round(
      (move.value * quality + control + (o.call === move.idx ? 150 : 0)) *
        (repeat ? 0.8 : 1) *
        multiplier,
    );
    this.score += pts;
    this.chain++;
    this.topChain = Math.max(this.chain, this.topChain);
    const rating = grade(Math.max(this.error, o.isLong ? this.wobble : 0), this.catchGrade);
    this.tape.results.push({
      time: this.popTime,
      apex: this.apex,
      gate: this.gate,
      rating,
      pts,
      idx: move.idx,
      ...(this.move && { move }),
      flick: this.flick,
      pop: Math.round(this.popError * this.run.pop * this.speed * 100),
      caughtAt: this.caughtAt,
      // Show actual time relative to this passage's best alignment. The
      // grade above uses the normalized width to keep fast tricks fair.
      catch: Math.round((this.caughtAt - (this.flight?.passes[this.flight.pass].center ?? 0.805)) * 1000),
      ...(this.placement && { placement: this.placement, catchGrade: this.catchGrade }),
      control,
    });
    this.stamp = this.clock;
    if (rating === 'Perfect') this.signal('perfect');
    this.phase = 'land';
    this.bankD = this.d;
    this.save(true);
  }
  step(dt, control = 0) {
    if (this.state !== 'ride') return;
    const o = this.obstacle,
      run = this.run;
    let scale = 1;
    let approach;
    const speedPhase = this.phase;
    if (this.phase === 'pop') {
      const left = (o.takeoff - this.d) / this.speed;
      scale =
        mix(1, [0.43, 0.5, 0.58][run.i], 1 - smooth(left, 0.19, 0.51)) *
        mix(0.48, 1, smooth(this.clock - this.mark.clock, 0.06, 0.58));
      if (this.touch) {
        scale = Math.min(scale, (o.takeoff - this.mark.d) / (this.speed * 1.92));
        // On tightly spaced spots, reserve the glance down and time to
        // load both feet before the wider band reaches the marker.
        const setupLeft = 1.18 - (this.clock - this.mark.clock);
        if (setupLeft > 0 && left > run.pop) scale = Math.min(scale, (left - run.pop) / setupLeft);
      }
    } else if (['catch', 'lock'].includes(this.phase)) {
      if (this.touch) {
        scale =
          this.phase === 'catch' && !this.flight
            ? liveTrickRate(this.idx, this.t, this.trickRate, run.catchMargin, dt, this.flick)
            : this.trickRate;
      } else {
        const focus = smooth(this.t, 0.14, 0.46) * (1 - smooth(this.t, 0.863, 0.991));
        scale = mix(0.83, [0.246, 0.29, 0.34][run.i], focus);
      }
    } else if (this.phase === 'balance') scale = 0.36;
    else if (this.phase === 'release') scale = 0.58;
    else if (this.phase === 'land') scale = 0.32;
    if (this.touch) {
      if (speedPhase !== this.speedPhase) {
        this.speedPhase = speedPhase;
        this.blendAt = this.clock;
        this.blendFrom = this.scale;
      }
      // Blend the rolling approach into the snap and the caught board
      // back into the line. Balance and regrip stay on the real clock.
      // A longer grip window can slow the board substantially. Ease back
      // to the selected pace on the descent once both feet have landed.
      const speedBlend = speedPhase === 'catch' ? 0.19 : speedPhase === 'lock' ? 0.14 : 0.1;
      const elapsed = this.clock + 0.5 * dt - this.blendAt;
      if (elapsed < speedBlend) {
        const blend = smooth(elapsed, 0, speedBlend);
        // Flight computes its own snap rate before easing to the chosen
        // speed. Blend that actual rate with the incoming approach.
        if (this.flight && speedPhase === 'catch') approach = { from: this.blendFrom, blend };
        else scale = mix(this.blendFrom, scale, blend);
      }
    }
    this.clock += dt;
    this.scale = scale;
    const step = dt * scale;
    this.d += this.speed * step;
    if (this.impactAt != null) {
      const age = this.clock - this.impactAt;
      this.impact = this.impactPeak * smooth(age, 0, 0.06) * Math.exp(-8.6 * Math.max(0, age - 0.06));
    }
    if (this.phase === 'out') {
      this.look = mix(this.look, 1, 1 - Math.exp(-dt * 6));
      if (this.d >= 46.43) {
        this.state = 'result';
        this.signal('finish');
        this.save(true);
      } else this.save();
      return;
    }
    if (this.phase === 'pop') {
      if (this.meter().amt > 1)
        return this.fail(
          'Missed the pop',
          this.touch
            ? tricks[this.idx].spin
              ? 'Press both pads. Curve the white scoop toward your heels as your other thumb follows the lime arrow.'
              : 'Press both pads. At the marker, snap the ' + (this.nollie ? 'nose forward' : 'tail back') + ' on white and follow the lime arrow.'
            : 'Press Space or click as the pop marker reaches the band.',
        );
      if (this.touch) {
        const glance = 0.18 + Math.max(0, (o.takeoff - this.mark.d) / this.speed - 0.9);
        this.look = 0.95 * (1 - smooth(this.clock - this.mark.clock, glance, glance + 0.38));
      } else this.look = mix(this.look, 0.95, 1 - Math.exp(-dt * 6));
    } else if (this.phase === 'catch' || this.phase === 'lock') {
      const prev = this.t;
      if (this.flight) {
        this.t = advanceFlight(this.flight, dt, scale, run.catchMargin + freeCatchMargin, approach);
        this.scale = (this.t - prev) / dt;
      } else this.t += step;
      if (prev < 0.411 && this.t >= 0.411) this.signal('snap');
      if (prev < 0.477 && this.t >= 0.477 && (this.flight?.input.roll ?? tricks[this.idx].roll)) this.signal('flick');
      if (prev < 0.636 && this.t >= 0.636) this.apex = this.clock;
      // Crouching advances the pose only. Ease the distance back onto the
      // original trajectory by the apex without jumping forward at release.
      const elapsed = this.t - this.preload * (1 - smooth(this.t, this.preload, 0.636));
      this.d =
        this.startD + elapsed * this.speed - this.distError * 0.79 * smooth(this.t, this.preload, 0.84);
      this.look = this.popLook * (1 - smooth(this.t, this.preload + 0.015, 0.53));
      this.popLift =
        0.052 * (1 - Math.abs(this.popError)) * Math.sin(Math.PI * clamp((this.t - 0.411) / 0.549));
      if (o.isLong) this.height = (o.height - (o.kind === 'rail' ? 0.014 : 0)) * smooth(this.t, 0.411, 0.84);
      if (o.isLong && this.phase === 'lock') this.tilt = this.entryTilt * weightTransfer(this.t);
      if (this.phase === 'catch' && this.t > catchEnd) {
        this.miss = 'late';
        if (this.flight) {
          missFlight(this.flight);
          const advice = missAdvice(this.flight, this.nollie);
          return this.fail('Missed the catch', advice.label + ' · ' + advice.tip);
        }
        return this.fail(
          'Missed the catch',
          this.touch
            ? 'Lift both thumbs after takeoff. Catch one half of the deck with each thumb. Aim for the bolts for a higher score.'
            : 'Press Space or click as the grip comes back up.',
        );
      }
      if (this.t >= 0.96) {
        const move = this.move ?? preset[this.idx];
        if (this.touch && !this.creative && move.idx !== o.call) {
          const grade = this.catchGrade ? this.catchGrade.label + ' catch · ' : '';
          return this.fail('Wrong trick', grade + move.name + ' · This spot calls for ' + trickName(tricks[o.call].name, this.nollie) + '.');
        }
        this.land(1);
        if (!o.isLong) this.bank();
        else {
          this.phase = 'balance';
          this.startBal = this.clock;
          this.gripLost = 0;
          this.wobble = Math.abs(this.tilt) * 0.82;
          this.grind = o.kind === 'rail' ? 1 : 2;
          if (this.grind === 1) this.signal('grindOn');
          this.save(true);
        }
      }
    } else if (this.phase === 'balance') {
      if (this.touch) {
        // Count real time after landing, irrespective of trick slow motion.
        this.gripLost = control?.engaged ? 0 : this.gripLost + dt;
        if (this.gripLost >= regripTime)
          return this.fail(
            'Lost contact',
            'Keep both thumbs on the board until you roll off. If one slips, press that half of the deck again right away.',
          );
      }
      const previous = this.t;
      this.t = Math.min(1.24, this.t + step);
      const elapsed = this.clock - this.startBal;
      const steer = this.touch ? thumbSteer(control) : control;
      this.lean = mix(this.lean, steer, 1 - Math.exp(-dt * 13));
      const drift = this.touch ? 0.55 + 0.11 * run.i : 0.41 + 0.16 * run.i;
      const sway = (this.touch ? 0.18 : 0.32) * Math.sin(elapsed * 5);
      this.tilt += this.entryTilt * (weightTransfer(this.t) - weightTransfer(previous));
      this.tilt +=
        dt * (this.drift * drift + sway + this.tilt * 0.34 + this.lean * (this.touch ? 2.25 : 2.04));
      this.wobble = Math.max(this.wobble, Math.abs(this.tilt) * 0.82);
      if (Math.abs(this.tilt) > 1)
        return this.fail(
          'Lost balance',
          this.touch
            ? 'Slide both thumbs a little ' +
                (this.tilt < 0 ? 'right' : 'left') +
                ' together. Ease back as the board levels out.'
            : 'Tap ' +
                (this.tilt < 0 ? 'D or right' : 'A or left') +
                ' to bring the marker back toward center. Use short taps.',
        );
      this.look = 0.075 * smooth(elapsed, 0, 0.48);
      // Let the nose rise and dip around the rear axle. The existing view
      // pivot holds the back wheels on the pad over this whole range.
      this.manual = o.kind === 'box' ? smooth(elapsed, 0, 0.35) * (1 + 0.28 * this.tilt) : 0;
      if (this.d >= o.end + 0.19) {
        this.phase = 'release';
        this.off = this.d;
        this.dropFrom = this.height;
        if (this.grind === 1) this.signal('grindOff');
        this.grind = 0;
      }
    } else if (this.phase === 'release') {
      this.t = Math.min(1.24, this.t + step);
      this.tilt *= Math.exp(-dt * 12);
      this.lean *= Math.exp(-dt * 9);
      let u = clamp((this.d - this.off) / (this.speed * Math.sqrt((2 * this.dropFrom) / 9.81)));
      this.height = this.dropFrom * (1 - u * u);
      this.manual *= 1 - smooth(u, 0.23, 1);
      if (u >= 1) {
        this.land(1.4);
        this.tilt = this.manual = this.lean = this.height = 0;
        this.bank();
      }
    } else if (this.phase === 'land') {
      this.t = Math.min(1.24, this.t + step);
      this.look = mix(o.isLong ? 0.075 : 0, 0.95, smooth(this.clock - this.stamp, 0.025, 0.56));
      if (this.clock - this.stamp >= 0.55) {
        if (Math.abs(this.move?.spin ?? tricks[this.idx].spin) % 2 === 1) this.reverse = !this.reverse;
        this.gate++;
        this.begin();
      }
    }
    if (this.phase === 'catch' && this.flight && !this.flight.ready) this.prompted = false;
    if (
      !this.prompted &&
      ((this.phase === 'pop' && this.meter().active) ||
        (this.phase === 'catch' && (this.flight?.ready ?? catchReady(tricks[this.idx], this.t, this.flick))))
    ) {
      this.prompted = true;
      this.signal('tick');
    }
    this.save();
  }
  advance(dt, control, plants = null) {
    const n = Math.ceil(dt * 120);
    // The input system updates once per rendered frame. Reconstruct its
    // motion over the smaller simulation steps used to sample the tape.
    if (this.touch && plants && this.caughtAt != null) this.plants ??= { front: 0, back: 0 };
    else this.plants = null;
    const startFront = this.plants?.front,
      startBack = this.plants?.back;
    for (let i = 0; i < n && this.state === 'ride'; i++) {
      if (this.plants) {
        const u = (i + 1) / n;
        this.plants.front = mix(startFront, plants.front, u);
        this.plants.back = mix(startBack, plants.back, u);
      }
      this.step(dt / n, control);
    }
  }
}
