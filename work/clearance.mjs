// Node-only geometric check. Render sampled geometry as height maps on a common 4 mm grid.
// A negative result means the shoe would have to rise that many mm to clear the board.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const code = (
  await build({
    stdin: {
      resolveDir: dir,
      contents: `export * as T from 'three';export * from './motion.js';export * from './flight.js';export * from './deck.js';export {shoe} from './rider.js'`,
    },
    write: false,
    platform: 'node',
    bundle: true,
    format: 'esm',
    plugins: [
      {
        name: 'geometry-only',
        setup(builder) {
          builder.onLoad({ filter: /\/motion\.js$/ }, async ({ path }) => ({
            contents: process.env.MOTION || (await readFile(path, 'utf8')),
          }));
          builder.onLoad({ filter: /\/(deck|rider)\.js$/ }, async ({ path }) => {
            const src = await readFile(path, 'utf8');
            if (path.endsWith('rider.js')) return { contents: src + '\nexport {shoe};' };
            return {
              contents: src.replace(
                /function (gripMaterial|bottomMaterial|edgeMaterial|wheelArt)\(rand\) \{/g,
                '$& return new T.MeshBasicMaterial();',
              ),
            };
          });
        },
      },
    ],
  })
).outputFiles[0].text;
const { T, createDeck, shoe, tricks, pose, END, createFlight, checkFoot, secureFlight, advanceFlight } = await import(
  'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
);
const board = createDeck(),
  shoes = [-1, 1].map((i) => shoe(i, new T.MeshBasicMaterial()));
const n = Number(process.env.N || 300),
  meter = n / 1.2;
const worldToPixels = new T.Matrix4().makeScale(meter, 1000, meter).setPosition(n * 0.5, 0, n * 0.5);
function screen() {
  return { top: new Float32Array(n * n), bottom: new Float32Array(n * n), min: Infinity };
}
function empty(screen) {
  screen.top.fill(-Infinity);
  screen.bottom.fill(Infinity);
  screen.min = Infinity;
}
const transformed = new Float32Array(200000);
const v = new T.Vector3();
function stamp(geo, matrix, screen) {
  const m = new T.Matrix4().multiplyMatrices(worldToPixels, matrix);
  const a = geo.attributes.position,
    p = transformed,
    idx = geo.index?.array;
  for (let i = 0, j = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i).applyMatrix4(m);
    p[j++] = v.x;
    p[j++] = v.y;
    p[j++] = v.z;
    if (v.y < screen.min) screen.min = v.y;
  }
  const len = idx ? idx.length : a.count;
  const { top, bottom } = screen;
  for (let i = 0; i < len; i += 3) {
    const o = idx ? idx[i] * 3 : i * 3,
      b = idx ? idx[i + 1] * 3 : o + 3,
      c = idx ? idx[i + 2] * 3 : o + 6;
    const x = p[o],
      y = p[o + 1],
      z = p[o + 2];
    const left = Math.ceil(Math.min(x, p[b], p[c])),
      right = Math.floor(Math.max(x, p[b], p[c]));
    if (right < left) continue;
    const near = Math.ceil(Math.min(z, p[b + 2], p[c + 2])),
      far = Math.floor(Math.max(z, p[b + 2], p[c + 2]));
    if (far < near) continue;
    const bx = p[b] - x,
      bz = p[b + 2] - z,
      cx = p[c] - x,
      cz = p[c + 2] - z,
      det = bx * cz - bz * cx;
    if (!det) continue;
    for (let j = near; j <= far; j++)
      for (let k = left; k <= right; k++) {
        const u = ((k - x) * cz - (j - z) * cx) / det,
          w = ((j - z) * bx - (k - x) * bz) / det;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const h = y + u * (p[b + 1] - y) + w * (p[c + 1] - y),
          q = j * n + k;
        if (h > top[q]) top[q] = h;
        if (h < bottom[q]) bottom[q] = h;
      }
  }
}
const deck = screen(),
  wheel = screen(),
  front = screen(),
  back = screen();
function calc(trick, t, opts) {
  const [a, b] = opts.goofy ? [shoes[1], shoes[0]] : shoes;
  pose(trick, t, board, a, b, opts);
  empty(deck);
  empty(wheel);
  empty(front);
  empty(back);
  board.updateMatrixWorld();
  for (const part of board.children) {
    if (!part.isInstancedMesh) stamp(part.geometry, part.matrixWorld, deck);
    else {
      const m = new T.Matrix4();
      for (let i = 0; i < part.count; i++) {
        part.getMatrixAt(i, m);
        stamp(part.geometry, m.premultiply(part.matrixWorld), wheel);
      }
    }
  }
  a.updateMatrixWorld();
  b.updateMatrixWorld();
  stamp(a.geometry, a.matrixWorld, front);
  stamp(b.geometry, b.matrixWorld, back);
  let f = Infinity,
    r = Infinity,
    gap = Infinity;
  for (let i = 0; i < n * n; i++) {
    const max = Math.max(deck.top[i], wheel.top[i]);
    f = Math.min(f, front.bottom[i] - max);
    r = Math.min(r, back.bottom[i] - max);
    gap = Math.min(gap, Math.max(front.bottom[i] - back.top[i], back.bottom[i] - front.top[i]));
  }
  return {
    f,
    r,
    wheel: wheel.min,
    deck: deck.min,
    floorF: front.min,
    floorR: back.min,
    feet: gap,
    spread: (b.position.x - a.position.x) * 1000 * (opts.goofy ? -1 : 1),
  };
}
// LIVE=spin,roll tests any launch. PASS=1 picks the second opening.
// Include an unaligned touch just as the grip enters tolerance.
function test(trick, mode, input) {
  const opts = {
    goofy: !!process.env.GOOFY,
    miss: mode === 'late' ? 'late' : mode === 'miss' || mode === 'recover',
  };
  const frames = [];
  let touch;
  if (input && !opts.miss && mode !== 'push') {
    const passes = createFlight(input).passes;
    touch = passes.at(Number(process.env.PASS ?? -1))?.from;
    if (touch == null) opts.miss = 'late';
  }
  const start = mode === 'late' ? 855 : mode === 'miss' ? 610 : mode === 'trick' ? 275 : 0;
  const stop = mode === 'late' ? 1090 : ['miss', 'trick'].includes(mode) ? 1030 : 1000;
  const dt = Number(process.env.STEP || 5);
  function tick(ms) {
    if (mode === 'push' || mode === 'settle' || mode === 'recover')
      opts[mode === 'recover' ? 'settle' : mode] = ms / 1000;
    const t = mode === 'push' ? 0 : mode === 'settle' || mode === 'recover' ? END : ms / 1000;
    if (input && mode !== 'push') {
      const planted = t >= touch;
      const f = createFlight(input, planted ? touch : t);
      if (planted) {
        if (!checkFoot(f) || !secureFlight(f)) throw Error('Missed opening at ' + touch);
        advanceFlight(f, t - touch, 1);
      }
      opts.flight = f;
      opts.caughtAt = planted ? touch : Infinity;
    }
    frames.push([ms, calc(trick, t, opts)]);
  }
  for (let ms = start; ms <= stop; ms += dt) tick(ms);
  if (mode === 'trick') [0, 334, 411, 412, 491, END * 1000].forEach(tick);
  frames.sort((a, b) => a[0] - b[0]);
  const fmt = (x) => (isFinite(x) ? x.toFixed(1) : '-');
  let summary = {};
  for (const field of Object.keys(frames[0][1])) {
    const worst = frames.reduce((a, b) => (a[1][field] < b[1][field] ? a : b));
    let ranges = [],
      last;
    for (const [ms, s] of frames) {
      if (s[field] > -2) continue;
      if (last && ms <= last[1] + dt) last[1] = ms;
      else ranges.push((last = [ms, ms]));
    }
    summary[field] =
      fmt(worst[1][field]) +
      ' @' +
      worst[0] +
      (ranges.length ? ' [' + ranges.map((a) => a.join('..')).join() + ']' : '');
  }
  console.log(mode, trick.name, input || "", summary);
  if (process.env.DETAIL) {
    console.log('ms  front/deck  rear/deck  wheel  deck floorF floorR');
    for (const [ms, s] of frames)
      if (ms >= Number(process.env.FROM || 0) && ms <= Number(process.env.TO || 1300))
        console.log(
          ms,
          ...Object.values(s)
            .slice(0, 6)
            .map((x) => fmt(x).padStart(7)),
        );
  }
}
for (const mode of (process.env.MODE || 'trick').split(',')) {
  const selected = tricks.filter((tr) => !process.env.TRICK || tr.name.includes(process.env.TRICK));
  if (process.env.LIVE) {
    for (const pair of process.env.LIVE.split(';')) {
      const [spin, roll] = pair.split(',').map(Number);
      test(selected[0], mode, { spin, roll });
    }
  } else for (const trick of selected) test(trick, mode);
}
