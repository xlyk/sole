// SOLE • procedural sound. Sources are generated locally, in seconds and Hz.
// All event timing follows the audio clock (also works for offline rendering).
let ctx,
  master,
  bed,
  impacts,
  layers,
  enabled = false;
let previous,
  speed = 0,
  dilation = 1,
  lean = 0,
  surface = false;
let wheelPhase = 0,
  lastJoint = -10,
  lastControl = -10,
  lastSpray = -10;
const bank = new Map();
const clip = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const tau = Math.PI * 2;
function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
const vary = random(83654);
function gain(to, value) {
  const node = ctx.createGain();
  node.gain.value = value;
  node.connect(to);
  return node;
}
function pan(to, value) {
  const node = ctx.createStereoPanner();
  node.pan.value = value;
  node.connect(to);
  return node;
}
function filter(to, type, frequency, q) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  node.connect(to);
  return node;
}
function glide(param, value, t, decay = 0.023) {
  param.setTargetAtTime(value, t, decay);
}
function noiseBuffer(contact) {
  const r = random(contact ? 881311 : 3118);
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * (contact ? 2.36 : 4.13)), ctx.sampleRate);
  const out = buffer.getChannelData(0);
  let bumps = 0;
  const fade = Math.exp(-370 / ctx.sampleRate);
  for (let i = 0; i < out.length; i++) {
    // Aggregate striking hard urethane is a train of irregular short bursts.
    if (contact) bumps = Math.min(2.7, bumps * fade + (r() < 246 / ctx.sampleRate ? r() * 1.52 : 0));
    out[i] = (2 * r() - 1) * (contact ? 0.27 + bumps : 1) * Math.min(1, i / 88, (out.length - i - 1) / 88);
  }
  return buffer;
}
function layer(buffer, stereo, freq, q, offset) {
  const output = gain(pan(bed, stereo), 0);
  const eq = filter(output, 'bandpass', freq, q);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.connect(eq);
  src.start(ctx.currentTime, offset);
  return (t, amplitude, rate, hz, smoothing = 0.026) => {
    glide(output.gain, amplitude, t, smoothing);
    glide(src.playbackRate, rate, t, 0.045);
    glide(eq.frequency, hz, t, 0.04);
  };
}
function setup() {
  ctx = new AudioContext();
  master = gain(ctx.destination, 0);
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 9;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.115;
  compressor.connect(master);
  const bus = filter(compressor, 'highpass', 34, 0.72);
  bed = gain(bus, 1);
  impacts = gain(bus, 1);
  // Two pier walls and a softer, later reflection from across the water.
  for (const [time, side, power, cutoff] of [
    [0.017, -0.78, 0.135, 3800],
    [0.043, 0.74, 0.095, 2600],
    [0.106, -0.19, 0.045, 1240],
  ]) {
    const tap = ctx.createDelay(0.2);
    tap.delayTime.value = time;
    impacts.connect(tap).connect(filter(gain(pan(bus, side), power), 'lowpass', cutoff, 0.52));
  }
  const wind = noiseBuffer(false),
    aggregate = noiseBuffer(true);
  layers = {
    front: layer(aggregate, -0.39, 444, 1.64, 0.092),
    rear: layer(aggregate, 0.34, 325, 1.24, 1.713),
    urethane: layer(aggregate, 0.03, 1430, 0.72, 0.853),
    bearing: layer(wind, 0.12, 2900, 4.7, 2.84),
    surf: layer(wind, -0.76, 355, 0.57, 3.3),
    gust: layer(wind, 0.69, 187, 0.64, 0.7),
    spray: layer(wind, -0.33, 1670, 0.92, 1.51),
    scrape: layer(aggregate, 0.27, 697, 1.08, 0.48),
    rail: layer(wind, -0.21, 1580, 7.1, 2.46),
  };
}
export function enable(on) {
  if (!ctx && on) setup();
  if (!ctx) return;
  if (on && ctx.state === 'suspended') ctx.resume();
  if (enabled === !!on) return;
  enabled = !!on;
  previous = null;
  glide(master.gain, enabled ? 0.84 : 0, ctx.currentTime, 0.012);
}

// Damped, slightly pitch-bending modes and filtered granular transients.
// Build a small reusable mono impulse once per voice. Place each in stereo
// separately so adjacent bolts, trucks and wheels have different arrivals.
function voice(key) {
  if (bank.has(key)) return bank.get(key);
  const rate = ctx.sampleRate;
  const data = new Float32Array(Math.ceil(0.81 * rate));
  let end = 0;
  const r = random([...key].reduce((n, c) => 31 * n + c.charCodeAt(0), 63));
  function pulse(at, hz, duration, level, bend = 0.07, attack = 0.0013) {
    const start = Math.round(at * rate),
      n = Math.round(duration * rate);
    let phase = 0,
      env = level,
      drop = 1;
    const alpha = Math.exp(-6 / n),
      beta = Math.exp(-16 / n);
    for (let j = 0; j < n; j++) {
      phase += (tau * hz * (1 + bend * drop)) / rate;
      data[start + j] += Math.sin(phase) * env * Math.min(1, j / (rate * attack));
      env *= alpha;
      drop *= beta;
    }
    end = Math.max(end, start + n);
  }
  function grain(at, hz, duration, level, width = 1, attack = 0.001, texture = 0) {
    const start = Math.round(at * rate),
      n = Math.round(duration * rate);
    const a = Math.exp((-tau * hz * (0.38 / width)) / rate),
      b = Math.exp((-tau * Math.min(hz * (1.8 * width), rate * 0.44)) / rate);
    const alpha = Math.exp(-5.2 / n),
      beta = Math.exp(-228 / rate);
    let lo = 0,
      hi = 0,
      env = level,
      grit = 1;
    for (let j = 0; j < n; j++) {
      const white = r() * 2 - 1;
      lo = white + (lo - white) * a;
      hi = white + (hi - white) * b;
      if (texture) grit = grit * beta + (r() < 194 / rate ? 1.3 * r() : 0);
      data[start + j] += (hi - lo) * env * Math.min(1, j / (attack * rate)) * (1 + texture * (grit - 0.54));
      env *= alpha;
    }
    end = Math.max(end, start + n);
  }
  const maple = (t, v) => {
    pulse(t, 168, 0.15, 0.23 * v, 0.34);
    pulse(t + 0.001, 417, 0.092, 0.126 * v, 0.095);
    pulse(t + 0.003, 781, 0.064, 0.08 * v, 0.024);
    grain(t, 2110, 0.058, 0.63 * v, 1, 0.00038);
    grain(t + 0.005, 770, 0.116, 0.39 * v);
  };
  const ring = (t, v) => {
    for (const [hz, decay, power] of [
      [1287, 0.34, 0.086],
      [2174, 0.24, 0.053],
      [3428, 0.16, 0.047],
      [704, 0.47, 0.068],
    ])
      pulse(t, hz, decay, v * power, 0.003, 0.0004);
  };
  switch (key) {
    case 'pop':
      maple(0, 1.08);
      grain(0.003, 4900, 0.055, 0.44);
      pulse(0.004, 98, 0.21, 0.19, 0.6);
      grain(0.024, 1950, 0.067, 0.23);
      break;
    case 'grip':
      grain(0, 3200, 0.224, 0.41, 0.97, 0.029, 0.86);
      grain(0.024, 1360, 0.17, 0.32, 0.87, 0.019, 0.87);
      grain(0.061, 5470, 0.073, 0.22);
      break;
    case 'axle':
      grain(0, 910, 0.143, 0.74, 1, 0.0006, 0.34);
      grain(0.001, 4100, 0.059, 0.33);
      pulse(0, 108, 0.18, 0.29, 0.49);
      pulse(0.004, 352, 0.091, 0.12, 0.12);
      grain(0.026, 1320, 0.106, 0.22, 1, 0.004, 0.72);
      break;
    case 'weight':
      pulse(0.004, 59, 0.327, 0.31, 0.89, 0.007);
      grain(0, 224, 0.31, 0.39);
      break;
    case 'catch':
      maple(0, 0.42);
      grain(0.003, 260, 0.18, 0.51);
      grain(0.016, 2620, 0.074, 0.17);
      break;
    case 'step':
      pulse(0.003, 95, 0.22, 0.18, 0.6, 0.012);
      grain(0, 568, 0.32, 0.73, 0.94, 0.014, 0.42);
      grain(0.032, 1980, 0.32, 0.31, 1.06, 0.048, 0.88);
      grain(0.105, 3010, 0.22, 0.18, 1.1, 0.024, 0.77);
      break;
    case 'joint':
      pulse(0.001, 292, 0.063, 0.19, 0.21);
      grain(0, 1530, 0.049, 0.55, 0.83, 0.00045);
      grain(0.004, 480, 0.068, 0.37);
      break;
    case 'clang':
      ring(0.001, 1.37);
      grain(0, 2460, 0.109, 0.55);
      pulse(0, 235, 0.18, 0.17, 0.2);
      break;
    case 'scrape':
      grain(0, 1690, 0.354, 0.57, 0.85, 0.022, 0.95);
      grain(0.05, 617, 0.33, 0.68, 0.96, 0.044, 0.65);
      break;
    case 'perfect':
      grain(0, 4900, 0.113, 0.27);
      grain(0.035, 7200, 0.33, 0.21, 1, 0.049, 0.34);
      pulse(0.002, 1981, 0.26, 0.068, 0.024);
      pulse(0.003, 3075, 0.31, 0.035, 0.011);
      break;
    case 'finish':
      grain(0, 691, 0.69, 0.57, 1.18, 0.104, 0.31);
      grain(0.045, 3560, 0.68, 0.42, 1.1, 0.128, 0.4);
      pulse(0.131, 78, 0.49, 0.35, 1.7);
      grain(0.13, 2320, 0.18, 0.42);
      break;
    case 'tick':
      pulse(0, 942, 0.06, 0.15, 0.4);
      grain(0, 3380, 0.041, 0.29);
      break;
    case 'go':
      pulse(0, 179, 0.24, 0.26, 2.3);
      grain(0.008, 2200, 0.23, 0.48, 1, 0.007);
      grain(0.018, 428, 0.31, 0.43);
      break;
    default:
      grain(0, 1140, 0.081, 0.23);
      pulse(0, 327, 0.08, 0.086, 0.2);
  }
  const buffer = ctx.createBuffer(1, end, rate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < end; i++) samples[i] = Math.tanh(data[i] * 1.18);
  bank.set(key, buffer);
  return buffer;
}
function play(key, delay, amount, side, rate = 1, scale = true) {
  const src = ctx.createBufferSource();
  src.buffer = voice(key);
  const pitch = (scale ? dilation : 1) * rate;
  src.playbackRate.value = pitch * (0.979 + 0.042 * vary());
  src.connect(gain(pan(impacts, clip(side - 0.16 * lean, -1, 1)), amount * (0.96 + 0.08 * vary())));
  src.start(ctx.currentTime + delay / (scale ? dilation : 1));
}
let frontPan = -0.45;
export function orientSound(goofy, fisheye) {
  frontPan = !!goofy !== !!fisheye ? 0.45 : -0.45;
}
export function sound(what) {
  if (!enabled) return;
  const force = 0.87 + 0.21 * clip(speed / 6.4);
  switch (what) {
    case 'snap':
      play('pop', 0, 0.91, 0.27);
      break;
    case 'flick':
      play('grip', 0, 0.84, -0.41);
      break;
    case 'push':
      play('step', 0, 0.86, 0.59);
      break;
    case 'plantFront':
    case 'plantBack':
    case 'catchFront':
    case 'catchBack': {
      const front = what.endsWith('Front');
      const first = what.startsWith('plant');
      play('catch', 0, first ? 0.42 : 0.71, front ? frontPan : -frontPan, front ? 1.14 : 0.93);
      break;
    }
    case 'plant':
      play('catch', 0, 0.33, 0, 1.22);
      break;
    case 'catch':
      play('catch', 0, 0.89, 0.07);
      break;
    case 'land':
      play('axle', 0, 0.86 * force, -0.35);
      play('axle', 0.019, 0.79 * force, 0.36, 1.094);
      play('weight', 0.004, force, 0);
      break;
    case 'grindOn':
      play('axle', 0, 0.51, -0.35, 1.18);
      play(surface === 'box' ? 'pop' : 'clang', 0.013, 0.86, 0.27, 0.92);
      break;
    case 'grindOff':
      play('grip', 0, 0.48, -0.15, 0.79);
      play(surface === 'box' ? 'joint' : 'clang', 0.011, 0.52, 0.41, 1.27);
      break;
    case 'bail':
      play('scrape', 0, 0.84, 0.35, 0.87);
      play('step', 0.04, 0.82, -0.52, 0.78);
      play('pop', 0.119, 0.64, 0.61, 1.17);
      play('weight', 0.146, 0.73, -0.27);
      play('joint', 0.29, 0.66, 0.74, 0.93);
      break;
    case 'perfect':
    case 'finish':
    case 'go':
    case 'tick':
      play(what, 0, what === 'tick' ? 0.75 : 0.9, 0, 1, false);
      break;
    default:
      play('button', 0, 0.62, 0, 1, false);
  }
}

export function rolling(v, air, options = {}) {
  if (!enabled) return;
  const { x, z, carve = 0, grind = false, night = false, slow = 1, paused = false } = options;
  const t = ctx.currentTime;
  const dt = clip(t - lastControl, 0, 0.09);
  lastControl = t;
  const located = Number.isFinite(x) && Number.isFinite(z);
  speed = clip(Math.abs(v) || 0, 0, 12);
  lean = clip(carve, -1, 1);
  surface = grind;
  dilation = Math.pow(clip(slow, 0.25, 1), 0.31);
  const silent = paused || (!located && air && !v);
  const manual = grind === 'box' || options.manual > 0;
  const contact = (!air && !grind || manual) && !silent;
  const pace = clip(speed / 6.4);
  wheelPhase += dt * speed * clip(slow, 0.25, 1);
  const p = located ? x * 0.83 + z * 0.34 : wheelPhase;
  const slab = 0.51 + 0.24 * Math.sin(p * 4.28) + 0.17 * Math.sin(9.7 * p) + 0.08 * Math.sin(26.2 * p);
  const rough = 0.79 + slab * 0.46;
  const load = contact ? Math.sqrt(pace) * rough : 0;
  const spin = (0.36 + pace * 1.35) * dilation;
  const trim = dilation * (0.88 + 0.19 * slab);
  const turn = Math.abs(lean) * pace;
  glide(bed.gain, silent ? 0 : 1, t, 0.03);
  const wobble = Math.sin((wheelPhase * tau) / 0.16965);
  layers.front(t, (manual ? 0 : load) * 0.29 * (1 - 0.2 * lean + 0.08 * wobble), spin, trim * (218 + 450 * pace));
  layers.rear(t, load * (manual ? 0.4 : 0.31) * (1 + 0.2 * lean - 0.066 * wobble), spin * 1.059, trim * (163 + 284 * pace));
  layers.urethane(t, load * (0.081 + 0.093 * turn), spin * 0.926, trim * (1130 + 1180 * pace + 910 * turn));
  layers.bearing(t, pace * (air ? 0.026 : 0.042), 0.97, trim * (1590 + 2510 * pace));
  const water = located ? clip((Math.abs(z) + 2) / 14) : 0.4;
  const swell = 0.65 + 0.19 * Math.sin(t * 0.89) + 0.16 * Math.sin(t * 1.477 + 1.3);
  const harbour = (night ? 0.69 : 1) * (0.73 + water * 0.6);
  layers.surf(t, 0.051 * swell * harbour, 0.87, 311 + swell * 144, 0.21);
  layers.gust(t, (0.036 + 0.069 * pace) * (0.66 + swell * 0.5), 0.73, 184 + 105 * pace, 0.19);
  layers.spray(t, (0.005 * harbour + 0.009 * pace) * swell, 0.91, 1320 + 610 * swell, 0.135);
  const sliding = grind && !manual ? Math.sqrt(Math.max(0.17, pace)) : 0;
  layers.scrape(
    t,
    sliding * (grind === 'rail' ? 0.196 : 0.29),
    0.58 + spin * 0.55,
    trim * (grind === 'rail' ? 1550 : 704),
  );
  layers.rail(t, grind === 'rail' ? 0.224 * sliding : 0, 0.85, trim * (1940 + pace * 412 + 58 * wobble));

  if (located && previous && contact && previous.contact && speed > 0.25) {
    const dx = x - previous.x,
      dz = z - previous.z,
      step = Math.hypot(dx, dz);
    if (step > 0.0001 && step < 0.95) {
      // Same joints as the concrete shader. Two impacts, separated by the
      // actual 36 cm wheelbase. Heading comes from the distance travelled.
      for (const axle of [-1, 1]) {
        if (manual && axle === 1) continue;
        const across = (u, h, offset, period) => {
          const start = u + (0.18 * axle * h) / step + offset;
          return Math.floor(start / period) !== Math.floor((start + h) / period);
        };
        if (
          t - lastJoint > 0.028 &&
          (across(previous.x, dx, 0.59 - 1.9, 3.8) || across(previous.z, dz, 0.35 - 1.765, 3.53))
        ) {
          play('joint', 0, (0.18 + 0.36 * pace) * rough, -axle * 0.35, 1 + axle * 0.059);
          lastJoint = t;
        }
      }
      const stripe = (y) => Math.abs(y + 0.417 + 0.01 * Math.sin(x * 0.43)) < 0.07;
      if (night && t - lastSpray > 0.32 && stripe(z) && !stripe(previous.z)) {
        play('grip', 0, 0.12 + 0.23 * pace, 0.09, 1.37);
        lastSpray = t;
      }
    }
  }
  previous = located ? { x, z, contact } : null;
}
