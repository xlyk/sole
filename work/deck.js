// Measured in meters from the center of the griptape. Travel is toward -X.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PI = Math.PI,
  full = 2 * PI,
  tip = 0.4075,
  thickness = 0.011;
const both = [-1, 1];
const sat = (a) => Math.max(0, Math.min(1, a));
function slope(t) {
  return t <= 0 ? 0 : t >= 1 ? t - 0.5 : t * t * t * (1 - 0.5 * t);
}

export function surface(x, z) {
  const t = Math.abs(x) - 0.245;
  const k = 0.045 * slope(t / 0.045) - 0.02 * slope((t - 0.1425) / 0.02);
  const s = sat((t + 0.024) / 0.177);
  return ((x < 0 ? 0.056 : 0.053) * k) / 0.13 + 0.008 * (z / 0.105) ** 2 * (1 - 0.8 * s * s * (3 - 2 * s));
}
export function halfWidth(x) {
  const a = Math.abs(x),
    shoulder = x < 0 ? 0.279 : 0.292,
    n = x < 0 ? 2.15 : 2.3;
  const h = 0.105 - (x < 0 ? 0.0012 : 0.0021) * sat(a / shoulder) ** 4;
  return h * (1 - sat((a - shoulder) / (tip - shoulder)) ** n) ** (1 / n);
}

function canvas(w, h) {
  const a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  return a.getContext('2d', { willReadFrequently: true });
}
function texture(c, space = T.SRGBColorSpace) {
  const map = new T.CanvasTexture(c.canvas);
  map.colorSpace = space;
  map.anisotropy = 8;
  return map;
}
function polygon(c, color, ...p) {
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function line(c, color, width, x, y, u, v) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function oval(c, color, x, y, a, b = a) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, a, b, 0, 0, full);
  c.fill();
}
function soft(c, color, x, y, a, b) {
  c.save();
  c.translate(x, y);
  c.scale(a, b);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  oval(c, g, 0, 0, 1);
  c.restore();
}
// Draw a custom italic stencil. Both prints keep their proportions with no font fetch.
function stamp(c, x, y, w, h, color) {
  c.save();
  c.translate(x + 0.09 * w, y - h / 2);
  c.scale(w / 248, h / 62);
  c.transform(1, 0, -0.19, 1, -130, 0);
  polygon(
    c,
    color,
    0,
    10,
    10,
    0,
    58,
    0,
    58,
    15,
    19,
    15,
    19,
    23,
    48,
    23,
    58,
    33,
    58,
    52,
    48,
    62,
    0,
    62,
    0,
    47,
    39,
    47,
    39,
    38,
    10,
    38,
    0,
    28,
  );
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(62, 10);
  for (const [a, b] of [
    [72, 0],
    [113, 0],
    [123, 10],
    [123, 52],
    [113, 62],
    [72, 62],
    [62, 52],
  ])
    c.lineTo(a, b);
  c.closePath();
  c.rect(82, 15, 21, 32);
  c.fill('evenodd');
  polygon(c, color, 128, 0, 149, 0, 149, 46, 183, 46, 183, 62, 128, 62);
  polygon(
    c,
    color,
    187,
    0,
    244,
    0,
    244,
    15,
    207,
    15,
    207,
    23,
    241,
    23,
    241,
    38,
    207,
    38,
    207,
    47,
    244,
    47,
    244,
    62,
    187,
    62,
  );
  c.restore();
}
function drawing() {
  const c = canvas(2048, 576);
  c.translate(1024, 288);
  c.scale(2048 / 880, 2048 / 880);
  return c;
}
// Tile-free fields for the rubbed-in grime and pressure marks. The same fields
// drive pigment, microsurface normals and the width of each specular highlight.
function mottling(w, h, rand) {
  const out = canvas(w, h);
  for (const [k, a] of [
    [54, 1],
    [16, 0.5],
    [5, 0.35],
    [2, 0.25],
  ]) {
    const p = canvas(Math.ceil(w / k), Math.ceil(h / k));
    const pixels = p.createImageData(p.canvas.width, p.canvas.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] = rand() * 255;
      pixels.data[i + 1] = rand() * 255;
      pixels.data[i + 2] = rand() * 255;
      pixels.data[i + 3] = 255;
    }
    p.putImageData(pixels, 0, 0);
    out.globalAlpha = a;
    out.drawImage(p.canvas, 0, 0, w, h);
  }
  return out.getImageData(0, 0, w, h).data;
}
function layers(w, h) {
  const relief = new Float32Array(w * h);
  const polish = new Uint8ClampedArray(w * h);
  function map(bytes, x, y) {
    const t = new T.DataTexture(bytes, x, y, T.RGBAFormat);
    t.flipY = true;
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  function finish(c, depth) {
    const normals = new Uint8Array(4 * w * h),
      rough = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const q = j * w + i;
        const dx = (relief[q - (i ? 1 : 0)] - relief[q + (i < w - 1 ? 1 : 0)]) * depth;
        const dy = (relief[q + (j < h - 1 ? w : 0)] - relief[q - (j ? w : 0)]) * depth;
        const m = 127 / Math.sqrt(1 + dx * dx + dy * dy);
        normals[4 * q] = 128 + m * dx;
        normals[4 * q + 1] = 128 + m * dy;
        normals[4 * q + 2] = 128 + m;
        normals[4 * q + 3] = 255;
        if (j & 1 && i & 1) {
          const p = (j - 1) * w + i * 2 - 1;
          rough[p] = (polish[q] + polish[q - 1] + polish[q - w] + polish[q - w - 1]) / 4;
          rough[p + 2] = 255;
        }
      }
    }
    return new T.MeshStandardMaterial({
      map: texture(c),
      normalMap: map(normals, w, h),
      roughnessMap: map(rough, w / 2, h / 2),
      roughness: 1,
    });
  }
  return { relief, polish, finish };
}
function rimDistance(w) {
  // Approximate signed distance to each rounded edge along a column of texels.
  const rim = [];
  for (let i = 0; i < w; i++) {
    const x = ((i + 0.5 - w / 2) * 0.88) / w;
    const slope = (halfWidth(x + 0.00035) - halfWidth(x - 0.00035)) / 0.0007;
    rim.push([1000 * halfWidth(x), 1 / Math.sqrt(1 + slope * slope), 1000 * (tip - Math.abs(x))]);
  }
  return rim;
}
// Contact wear in deck millimetres. Fine pivot arcs fan out around the
// ball of a planted shoe. Longer runouts follow the slide into the nose.
function contactWear(w, h) {
  let state = 29041;
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const m = drawing();
  m.fillStyle = '#000';
  m.fillRect(-440, -124, 880, 248);
  m.globalCompositeOperation = 'lighter';
  m.lineCap = 'round';
  for (const [x, z, r, a, b] of [
    [-157, -28, 55, -2.95, -0.55],
    [-157, -28, 69, -1.9, 1.55],
    [-152, -21, 98, 0.41, 2.17],
    [-194, 14, 46, 1.15, 2.79],
    [284, 17, 52, 2.61, 5.07],
    [287, 12, 42, -0.92, 1.98],
    [236, -7, 60, 2.76, 4.2],
    [179, -21, 63, -2.25, -0.54],
  ]) {
    for (let i = 0; i < 96; i++) {
      const start = a + (b - a) * rand(),
        d = r + (rand() + rand() - 1) * 26;
      for (let j = 0; j < 5; j++) {
        m.lineWidth = 0.25 + rand() ** 3 * 1.58;
        m.strokeStyle = 'rgba(255,0,0,' + (0.06 + 0.3 * rand() ** 2) + ')';
        m.beginPath();
        m.arc(x, z, d + rand() * 5, start + 0.075 * rand(), start + 0.095 + 0.48 * rand() ** 1.4);
        m.stroke();
      }
    }
  }
  for (let i = 0; i < 125; i++) {
    const x = -135 - rand() * 196,
      z = (rand() + rand() - 1) * 56 + (x + 149) * -0.45 - 8;
    const l = 22 + rand() * 73,
      slope = 0.24 + rand() * 0.57;
    for (let j = 0; j < 11; j++) {
      const dx = rand() * 20,
        y = z + rand() * 7;
      line(
        m,
        'rgba(255,0,0,' + (0.05 + rand() * 0.17) + ')',
        0.27 + rand() ** 3 * 1.62,
        x - dx,
        y + dx * slope,
        x - l,
        y + l * slope + rand() * 2,
      );
    }
  }
  // Broken deposits from the same 12 mm staggered tread as the outsole.
  // Only parts of the sole leave an impression, strongest at the forefoot.
  for (const [x, z, angle, force] of [
    [-169, 7, 0.22, 0.63],
    [-130, 29, 0.3, 0.55],
    [-245, 69, 0.51, 0.42],
    [178, 6, -0.11, 0.69],
    [298, 38, -0.2, 0.75],
    [273, -4, 0.11, 0.32],
  ]) {
    m.save();
    m.translate(x, z);
    m.rotate(angle);
    for (let i = -5; i <= 5; i++)
      for (let j = -9; j <= 9; j++) {
        const u = i * 8.5,
          v = 12 * j + (i % 2) * 6;
        const pressure =
          Math.exp(-((u / 37) ** 2 + ((v + 47) / 49) ** 2)) +
          0.64 * Math.exp(-((u / 31) ** 2 + ((v - 65) / 41) ** 2));
        if (pressure < 0.14 || rand() < 0.14) continue;
        m.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * PI) / 3;
          m.lineTo(u + 5.7 * Math.cos(a), v + 5.7 * Math.sin(a));
        }
        m.closePath();
        m.lineWidth = 1 + rand() * 1.55;
        m.strokeStyle = 'rgba(0,255,0,' + pressure * force * (0.3 + 0.86 * rand()) + ')';
        m.stroke();
      }
    m.restore();
  }
  return m.getImageData(0, 0, w, h).data;
}
function gripMaterial(rand) {
  const c = drawing(),
    wear = drawing(),
    w = c.canvas.width,
    h = c.canvas.height;
  const marks = contactWear(w, h);
  c.fillStyle = '#191b1f';
  c.fillRect(-440, -124, 880, 248);
  // Toe circles, dragged-out heel marks, and the divergent path from the
  // leading bolts to the corner where the flick leaves the nose.
  for (const [x, z, rx, rz, opacity] of [
    [-315, 55, 105, 70, 0.66],
    [-272, -36, 84, 60, 0.46],
    [-184, -33, 112, 87, 0.71],
    [-158, 35, 103, 85, 0.78],
    [-99, 47, 118, 96, 0.67],
    [-58, -15, 67, 51, 0.39],
    [139, -8, 67, 99, 0.4],
    [196, -7, 95, 102, 0.59],
    [297, -28, 96, 91, 0.93],
    [301, 56, 86, 73, 0.54],
    [348, 31, 57, 53, 0.78],
  ])
    soft(wear, 'rgba(255,255,255,' + opacity + ')', x, z, rx, rz);
  for (const [x, y, r, start, end] of [
    [-137, 11, 56, 0.6, 2.85],
    [-132, -19, 70, -1.69, -0.06],
    [-141, -27, 105, 2.26, 3.59],
    [301, -9, 41, -1.9, 0.3],
    [263, -20, 66, 1.65, 3.25],
    [174, 8, 44, 2.5, 4.9],
    [-290, 110, 69, 3.8, 5.9],
  ]) {
    for (let i = 0; i < 150; i++) {
      const l = start + (end - start) * rand();
      wear.beginPath();
      wear.arc(x, y, r + 28 * (rand() + rand() - 1), l, l + 0.055 + rand() * 0.42);
      wear.lineWidth = 0.35 + rand() ** 3 * 2;
      wear.strokeStyle = 'rgba(255,255,255,' + (0.05 + rand() * 0.18) + ')';
      wear.stroke();
    }
  }
  for (let i = 0; i < 900; i++) {
    const x = -108 - rand() * 236,
      y = rand() * 67 - 24 - (x + 155) * 0.32;
    const l = rand() ** 2 * 58;
    line(wear, 'rgba(255,255,255,.11)', 0.3 + rand() * 1.35, x, y, x - l, y + l * rand() * 0.62);
  }
  // Clear-stained top veneer visible between two cut pieces of grip.
  polygon(c, '#090a0a', 99, -120, 111, -120, 84, 120, 72, 120);
  polygon(c, '#da8c3d', 102, -120, 109, -120, 82, 120, 75, 120);
  for (let j = 0; j < 680; j++) {
    const z = rand() * 220 - 110,
      x = 91.9 - z * 0.1125;
    const l = (rand() - 0.5) * 6;
    line(
      c,
      rand() < 0.23 ? '#4f260a71' : '#ffdda34c',
      0.2 + rand() * 0.6,
      x + l,
      z,
      x + l + rand() * 2.7,
      z + 0.02,
    );
  }
  line(c, '#6a350d', 0.76, 107, -120, 80, 120);
  line(c, '#ffe4ac', 0.65, 102, -120, 75, 120);
  stamp(c, 53, 0, 45, 11.5, '#efe6cf');
  // Dust caked in the valleys around the hardware, with a radiating worn ring.
  for (const a of both)
    for (const b of both)
      for (const d of both) {
        const x = 180 * a + 27 * b,
          z = d * 20.6;
        soft(c, 'rgba(152,137,121,.37)', x, z, 18, 18);
        for (let j = 0; j < 43; j++) {
          const angle = rand() * full,
            r = 5 + rand() * 2.1;
          oval(
            c,
            rand() < 0.4 ? '#0b0a09b0' : '#a48b6b8d',
            x + r * Math.sin(angle),
            z + r * Math.cos(angle),
            0.32 + rand() * 0.64,
          );
        }
        oval(c, '#0a0909', x, z, 5.5);
      }
  const rim = rimDistance(w),
    m = mottling(w, h, rand),
    s = wear.getImageData(0, 0, w, h).data;
  const img = c.getImageData(0, 0, w, h),
    p = img.data;
  const { relief, polish, finish } = layers(w, h);
  for (let j = 0; j < h; j++) {
    const z = ((j + 0.5 - h / 2) * 880) / w;
    for (let i = 0; i < w; i++) {
      const q = j * w + i,
        k = q * 4;
      const x = ((i + 0.5 - w / 2) * 880) / w;
      const edge = rim[i];
      const d = Math.min(edge[2], (edge[0] - Math.abs(z)) * edge[1]);
      const soil = (m[k] - 128) * 0.012;
      const grit = rand() + rand() - 1,
        stone = rand();
      const dust = sat((s[k + 3] / 255) * (1.18 + soil * 0.82 + (m[k + 1] - 128) * 0.006));
      const gap = Math.abs(x + z * 0.1125 - 92);
      const bare = gap < 3.56;
      // Loss of aggregate is strongest at the outside of the rails, and
      // around the rounded ends. Jagged chips expose the first maple ply.
      const bite = (m[k + 2] - 128) * 0.024 + soil * 0.63 + (Math.abs(x) > 328 ? 1.35 : 0.25);
      const worn = sat((3.45 + bite - d) * 1.1 + grit * 1.4);
      const chip = sat((1.78 + 2.28 * bite - d) * 1.32 + grit * 1.76);
      if (bare) {
        const v = 6 * grit + (m[k] - 128) * 0.33 + (rand() < 0.03 ? -65 : 0);
        p[k] += v;
        p[k + 1] += v;
        p[k + 2] += v;
        relief[q] = 0.04 * grit - 0.72;
        polish[q] = 142 + 26 * soil;
        continue;
      }
      const speck = stone > 0.963 ? (stone - 0.963) * 3050 : 0;
      const grounded = sat(0.56 + (m[k + 1] - 128) * 0.019 + soil * 0.64 + grit * 0.94);
      const drag = (marks[k] / 255) * (0.25 + 1.14 * grounded);
      const residue = (marks[k + 1] / 255) * grounded;
      const rubbed = dust * (0.9 + 0.67 * grit + 0.38 * soil);
      const abrasion = drag * 24 + residue * 49;
      const darkSpot = stone < 0.025 ? 14 : 0;
      const v = (grit * 45 + soil * 8 + speck + rubbed * 46 + abrasion - darkSpot) * (1 - chip);
      const unit = 1 - chip;
      const wood = grit * 26 + soil * 17;
      p[k] = p[k] * unit + v + chip * (204 + wood) + worn * 22;
      p[k + 1] = p[k + 1] * unit + v - dust * 2 - abrasion * 0.04 + chip * (157 + wood) + worn * 19;
      p[k + 2] = p[k + 2] * unit + v - dust * 5 - abrasion * 0.18 + chip * (98 + wood) + worn * 14;
      relief[q] =
        (0.49 * grit + 0.24 * (stone - 0.5)) * (1 - dust * 0.39 - 0.16 * drag) +
        0.095 * soil -
        0.14 * drag -
        0.68 * chip;
      polish[q] = 193 - 40 * dust - drag * 48 + residue * 34 + 68 * grit - 48 * worn - (speck > 0 ? 87 : 0);
      // A rubbed, sealed shoulder catches the light beside loose, matte chips.
      const rubbedRim = sat((5.2 + soil * 1.7 - d) * 0.45) * (1 - chip);
      polish[q] += (106 + 23 * soil - polish[q]) * rubbedRim + 29 * chip;
    }
  }
  c.putImageData(img, 0, 0);
  return finish(c, 0.96);
}
// Artwork is drawn in millimetres on the same press bed as the original print.
// These paths are shared by the deck and the picker. Each design has its own
// deterministic random stream, independent of the wear and hardware.
function printTools(c, seed) {
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function path(fill, d, stroke, width = 1) {
    const p = new Path2D(d);
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke) {
      c.lineWidth = width;
      c.strokeStyle = stroke;
      c.stroke(p);
    }
  }
  const ground = (color) => {
    c.fillStyle = color;
    c.fillRect(-440, -124, 880, 248);
  };
  function dots(color, x, y, w, h, step, radius) {
    for (let j = 0; j < h / step; j++)
      for (let i = 0; i < w / step; i++) {
        oval(c, color, x + (i + 0.5 * (j % 2)) * step, y + j * step, radius * (0.12 + (0.88 * j * step) / h));
      }
  }
  return { rand, path, ground, dots };
}
function breakwater(c) {
  const ink = '#092645',
    sea = '#247da6',
    foam = '#f6ecd0',
    mist = '#84c6c5';
  const { rand, path, ground, dots } = printTools(c, 21734);
  ground(foam);
  dots('#e59563', -430, -125, 860, 142, 4.6, 1.24);
  oval(c, '#fc7142', 91, -27, 58);
  for (let j = 0; j < 10; j++) line(c, foam, 1 + j * 0.42, 27, -38 + 8 * j, 155, -38 + 8 * j);
  for (let j = 0; j < 30; j++) {
    const x = rand() * 820 - 410,
      y = rand() * 81 - 100;
    polygon(c, '#c4d3bf', x, y, x + rand() * 70 + 25, y, x + 35, y - 1 - rand() * 3);
  }
  path(
    mist,
    'M-440 -40 Q-300 3 -238 -44 L-193 -14 L-134 -29 L-39 2 L12 -6 L113 -1 Q192 -31 213 -19 L258 -39 L303 -12 L328 -30 L440 -5 V130 H-440Z',
  );
  for (let i = 0; i < 45; i++) {
    const x = -436 + 865 * rand(),
      y = rand() * 19;
    line(c, foam, rand() * 2.4, x, y, x + rand() * 49, y);
  }
  groundWave(-260, -7, 0.76, -1);
  groundWave(263, 4, 0.91, 1);
  groundWave(7, 4, 1.02, 1);
  function groundWave(x, y, size, facing) {
    c.save();
    c.translate(x, y);
    c.scale(size * facing, size);
    const body =
      'M-277 58 C-177 31 -152 49 -99 -27 C-49 -99 32 -101 70 -31 C28 -67 -25 -14 25 29 Q69 68 200 12 Q166 37 268 95 L302 116 H-290Z';
    path(ink, body);
    path(
      sea,
      'M-289 67 C-142 52 -147 32 -84 -25 Q-35 -74 17 -68 C-45 -46 -53 4 -13 45 Q34 89 147 56 L238 132 H-284Z',
    );
    path(mist, 'M-207 84 C-97 68 -126 4 -23 -45 C-80 2 -44 49 -148 83Z');
    path(ink, 'M-117 111 Q-78 29 -59 15 Q-80 68 -8 117Z');
    // Tapered carving marks follow the face of the wave into the barrel.
    for (let i = 0; i < 27; i++) {
      const k = i / 27,
        x0 = -230 + k * 337,
        y0 = 105 + rand() * 42;
      const a = -146 + k * 151,
        b = -81 + k * 97;
      const color = i % 6 === 0 ? foam : i % 3 === 1 ? ink : mist;
      const w = 3.2 * rand() + 0.53;
      path(
        color,
        'M' +
          x0 +
          ' ' +
          y0 +
          ' C' +
          a +
          ' 82 ' +
          a +
          ' -14 ' +
          b +
          ' -55 C' +
          (a + w) +
          ' -14 ' +
          (a + w * 1.2) +
          ' 73 ' +
          x0 +
          ' ' +
          y0,
      );
    }
    path(
      foam,
      'M-192 39 C-125 31 -119 -37 -51 -75 C-38 -86 -6 -99 24 -87 Q51 -79 65 -63 L82 -51 L65 -55 Q79 -41 80 -19 L72 -29 L69 -12 Q57 -47 43 -42 L50 -27 Q32 -49 16 -42 L20 -30 Q-4 -39 -7 -8 Q-19 -17 -12 -32 Q-35 -23 -41 -8 Q-39 -34 -18 -49 Q-43 -60 -78 -23 L-71 -45 Q-142 55 -192 39Z',
    );
    path(mist, 'M-110 -4 Q-48 -88 5 -72 Q31 -78 55 -55 Q13 -67 -22 -49 Q-27 -54 -18 -62 Q-55 -54 -110 -4');
    path(ink, 'M-110 -6 Q-49 -68 12 -65 Q-43 -54 -110 -6');
    // Broken rivulets, salt spray and the thin white lip of the next swell.
    for (let j = 0; j < 188; j++) {
      const a = rand() * 3.55 - 0.17,
        R = 77 + rand() ** 3 * 39;
      const x = -5 + R * Math.cos(a),
        y = -19 - R * 0.79 * Math.sin(a);
      oval(c, foam, x, y, 0.42 + rand() ** 2 * 3.15);
    }
    for (let i = 0; i < 8; i++) {
      const y = rand() * 49 + 41;
      path(
        null,
        i % 2
          ? 'M-269 ' + y + ' Q-195 ' + (y - 31) + ' -132 ' + (y + 9)
          : 'M-21 ' + y + ' Q32 ' + (y + 16) + ' 161 ' + (y - 17),
        i % 3 === 0 ? foam : ink,
        1 + rand() * 3,
      );
    }
    c.restore();
  }
  for (const [x, y, r] of [
    [137, -71, 13],
    [167, -81, 10],
    [210, -61, 8],
    [-137, -63, 11],
    [-166, -47, 6],
  ]) {
    c.save();
    c.translate(x, y);
    c.scale(r / 10, r / 10);
    path(ink, 'M-12 -3 Q-5 -4 0 0 Q5 -6 13 -6 Q5 -3 0 4 Q-5 0 -12 -3');
    c.restore();
  }
  // Ribbons of aerated water cross from one swell to the next.
  path(sea, 'M-440 90 Q-321 40 -224 81 T-20 102 Q133 70 206 58 C288 47 310 94 440 47 V125 H-440Z');
  path(ink, 'M-440 106 C-296 23 -165 151 12 98 Q212 30 294 73 Q200 51 -36 120 H-440Z');
  path(mist, 'M-440 86 Q-356 41 -229 83 Q-351 62 -440 99 Z M32 100 C206 69 294 104 441 55 Q337 116 32 100 Z');
  path(
    foam,
    'M-440 87 Q-381 46 -252 76 Q-388 57 -440 93 Z M-168 98 Q-36 113 113 65 Q-45 126 -168 98 Z M124 72 Q217 42 272 62 Q200 53 124 72 Z',
  );
  stamp(c, 302, 52, 57, 14, foam);
}

function wildLot(c) {
  const ink = '#171919',
    red = '#f85b42',
    sun = '#e9c555',
    leaf = '#8ebf79',
    sage = '#317b55',
    paper = '#fff0c5';
  const { rand, path, ground } = printTools(c, 630721);
  ground(ink);
  // Shattered pavement and shallow roots.
  for (let i = 0; i < 27; i++) {
    c.save();
    c.translate(rand() * 800 - 400, rand() * 185 - 90);
    c.rotate(rand() * full);
    c.scale(rand() + 0.5, rand() + 0.6);
    polygon(c, '#53534b', 0, 0, 18, -15, 27, -13, 59, -31, 31, -11, 23, -2, 28, -11, 19, -12);
    c.restore();
  }
  for (let i = 0; i < 800; i++) {
    const x = rand() * 814 - 407,
      y = rand() * 210 - 105;
    oval(c, '#b5b090', x, y, rand() ** 4 * 1.24 + 0.21);
  }
  function frond(x, y, angle, length, light) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(length / 60, length / 60);
    path(
      light ? leaf : sage,
      'M0 0 Q12 -13 21 -12 L20 -9 Q38 -19 60 -6 Q47 -3 45 3 L42 2 Q31 11 19 10 L21 7 Q10 10 0 0',
      ink,
      1.2,
    );
    path(ink, 'M-1 1 Q18 -3 49 -6 Q19 -2 0 2');
    for (let j = 0; j < 6; j++) {
      const u = 8 + 6 * j;
      line(c, ink, 0.75, u, -0.09 * u, u + 8, -8 - rand() * 3);
      line(c, ink, 0.77, u, -0.09 * u, u + 8, 2 + rand() * 4);
    }
    c.restore();
  }
  for (const [x, y, size, petals, color, tilt] of [
    [-352, 35, 36, 14, sun, -0.6],
    [-276, -27, 63, 8, red, 0.21],
    [-210, 65, 31, 10, paper, -0.52],
    [-114, 9, 51, 14, sun, 0.36],
    [-56, -67, 34, 8, paper, 0.56],
    [0, 7, 85, 9, red, -0.1],
    [89, -41, 44, 13, paper, 0.17],
    [123, 55, 37, 7, red, 0.65],
    [203, -47, 30, 9, red, -0.1],
    [267, 18, 61, 13, sun, -0.13],
    [344, -27, 42, 8, red, -0.3],
  ]) {
    const dx = x + 47 * Math.sin(tilt);
    path(null, 'M' + x + ' ' + y + ' Q' + (dx - 42) + ' ' + (y + 65) + ' ' + dx + ' 124', leaf, 4.1);
    for (let j = 0; j < 8; j++) {
      const a = rand() * full;
      frond(x + Math.cos(a) * size * 0.72, y + Math.sin(a) * size * 0.67, a - 0.17, rand() * 47 + 37, j % 2);
    }
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(size / 64, size / 69);
    for (let j = 0; j < petals; j++) {
      c.save();
      c.rotate((full * (j + rand() * 0.17)) / petals);
      c.scale((8 / petals) * (0.95 + rand() * 0.16), 0.86 + rand() * 0.23);
      path(
        color,
        'M0 -5 C-14 -13 -31 -39 -21 -59 Q-16 -68 -7 -63 L-3 -60 L0 -65 Q14 -72 21 -56 C26 -29 12 -19 0 -5Z',
        ink,
        1.96,
      );
      path(
        color === red ? '#bf312a' : '#df8c2e',
        'M-5 -8 Q-18 -33 -17 -51 Q-11 -38 -3 -35 L-1 -51 Q0 -31 5 -27 Q13 -31 16 -45 L8 -9Z',
      );
      for (let i = 0; i < 4; i++) {
        const u = (rand() - 0.5) * 30;
        line(c, i % 2 ? ink : paper, 0.77, u * 0.55, -16, u, -33 - rand() * 19);
      }
      c.restore();
    }
    oval(c, ink, 0, 0, 20);
    for (let j = 0; j < 43; j++) {
      const a = j * 2.39996,
        d = Math.sqrt(j) * 2.9;
      oval(c, j % 5 === 0 ? paper : sun, d * Math.cos(a), d * Math.sin(a), 0.95 + rand() * 1.47);
    }
    c.restore();
  }
  polygon(c, ink, 287, 63, 362, 57, 363, 80, 288, 87);
  c.save();
  c.translate(321, 72);
  c.rotate(-0.093);
  stamp(c, 0, 0, 57, 14, paper);
  c.restore();
}

function freeFlight(c) {
  const pink = '#f52273',
    yellow = '#ffcf2f',
    ink = '#302051',
    paper = '#fff3d3';
  const { rand, path, ground, dots } = printTools(c, 145909);
  ground(pink);
  oval(c, yellow, 0, 0, 140);
  for (const k of both) {
    c.save();
    c.scale(k, k);
    polygon(
      c,
      ink,
      86,
      -124,
      240,
      -124,
      114,
      -41,
      398,
      -119,
      400,
      -83,
      172,
      -17,
      440,
      -52,
      440,
      29,
      300,
      24,
      431,
      65,
      385,
      105,
      152,
      51,
      82,
      0,
    );
    polygon(c, yellow, 150, -64, 362, -114, 315, -91);
    polygon(c, paper, 111, -31, 382, -87, 334, -67);
    polygon(c, pink, 220, -25, 437, -41, 394, -11);
    polygon(c, paper, 253, 47, 428, 80, 398, 105);
    dots('#ef4070', 237, -26, 140, 70, 5.2, 2.16);
    c.restore();
  }
  for (let j = 0; j < 87; j++) {
    const a = full * rand(),
      r = 143 + rand() * 212;
    const x = Math.cos(a) * r,
      y = Math.sin(a) * 113;
    polygon(c, j % 2 ? paper : yellow, x, y, x + 12 + rand() * 24, y - 6, x + 8, y - 1);
  }
  // Two swifts bank in opposite directions against one disc of yellow.
  function swift(x, y, size, tilt, body, shade, beak) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(size, size);
    path(
      body,
      'M-35 -5 L-101 -30 L-59 4 L-90 26 L-26 13 Q12 25 41 8 L66 2 L50 -3 C47 -17 31 -19 16 -12 Q-6 -57 -99 -83 L-71 -61 L-91 -65 L-58 -46 L-76 -47 L-46 -30 L-56 -30 Z',
      ink,
      2.1,
    );
    path(
      shade,
      'M-7 7 Q28 -1 48 0 Q34 21 -17 22 L-64 66 L-56 50 L-83 67 L-67 47 L-96 61 L-67 35 L-112 50 Q-74 18 -31 10Z',
      ink,
      1.5,
    );
    polygon(c, shade, -82, -72, 2, -14, -36, -48);
    polygon(c, shade, -72, -55, -11, -11, -31, -18);
    polygon(c, body, -18, 17, -82, 46, -43, 23);
    polygon(c, beak, 48, -4, 68, 2, 47, 4);
    path(beak, 'M-28 -6 Q1 1 29 -8 Q11 13 -28 -6');
    oval(c, beak, 40, -6, 4.28);
    oval(c, ink, 41, -6, 2.4);
    c.restore();
  }
  for (const k of both) {
    c.save();
    c.scale(k, k);
    swift(286, 7, 0.68, -0.2, paper, pink, yellow);
    swift(0, -33, 0.98, -0.08, ink, pink, paper);
    c.restore();
  }
  // A fine split-ink stipple gives the two plates a different texture.
  for (let j = 0; j < 5700; j++) {
    const x = rand() * 818 - 409,
      y = rand() * 214 - 107;
    oval(c, j % 2 ? '#fffcef52' : '#26003954', x, y, 0.18 + rand() * 0.49);
  }
  polygon(c, ink, 252, 55, 328, 52, 323, 75, 247, 77);
  stamp(c, 287, 64, 56, 14, paper);
}

const originalInks = [classicInk, breakwater, wildLot, freeFlight];
function artIndex(index) {
  return Number.isInteger(index) && index >= 0 && index < originalInks.length ? index : 0;
}
export function artPreview(index) {
  const c = canvas(400, 120);
  c.save();
  c.translate(200, 60);
  c.scale(0.484, 0.484);
  c.beginPath();
  for (const s of both)
    for (let i = 0; i <= 256; i++) {
      const x = s * tip * (1 - i / 128);
      c.lineTo(1000 * x, 1000 * s * halfWidth(x));
    }
  c.closePath();
  c.clip();
  c.fillStyle = '#dcab72';
  c.fillRect(-440, -124, 880, 248);
  originalInks[artIndex(index)](c);
  c.restore();
  return c.canvas;
}

function classicInk(c) {
  const red = '#d93c20',
    ivory = '#fff1cc',
    ink = '#151d20';
  polygon(c, red, -385, -124, 390, -124, 318, 124, -442, 124);
  for (const a of both) {
    c.save();
    c.scale(a, a);
    const x = 324;
    for (let i = 0; i < 6; i++) {
      const p = x + i * 10;
      polygon(c, i < 2 ? ivory : ink, p, -124, p + 6, -124, p - 80, 124, p - 74, 124);
    }
    for (let y = -130; y < 130; y += 5.5)
      for (let x = 95; x < 315; x += 5.5) {
        oval(c, 'rgba(52,14,9,.26)', x, y, 1.5 + (x - 210) * 0.011);
      }
    polygon(c, ink, -176, -24, -178, -111, -83, -111, 138, -91, 130, -70);
    polygon(c, ink, -182, -36, -140, -88, 236, -25, 139, -18, 174, 23, 210, 113, -177, 66);
    c.restore();
  }
  oval(c, ivory, 0, 0, 90);
  for (let y = 5; y < 100; y += 9) ((c.fillStyle = red), c.fillRect(-90, y, 180, 3 + y * 0.04));
  polygon(c, ink, -154, -54, 148, -54, 118, 51, -136, 51);
  stamp(c, -1, 5, 242, 79, red);
  stamp(c, -5, -3, 242, 79, ivory);
  for (const a of both) {
    c.save();
    c.scale(a, a);
    polygon(c, ivory, 117, -80, 252, -74, 243, -69, 114, -69);
    polygon(c, ivory, 112, -65, 232, -63, 215, -58, 110, -58);
    c.restore();
  }
}
function bottomMaterial(rand) {
  const c = drawing();
  c.fillStyle = '#dcab72';
  c.fillRect(-440, -124, 880, 248);
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 1300 - 840,
      y = rand() * 248 - 124;
    line(
      c,
      rand() < 0.4 ? 'rgba(116,64,12,.17)' : 'rgba(255,245,178,.19)',
      rand() ** 2 * 1.5,
      x,
      y,
      x + rand() * 460,
      y + rand() * 2,
    );
  }
  const maple = canvas(2048, 576);
  maple.drawImage(c.canvas, 0, 0);
  classicInk(c);
  // Boardslide scars follow one family of cuts across the grain. Their edges
  // are feathered where the transfer has started lifting off the wood.
  const cut = drawing(),
    w = c.canvas.width,
    h = c.canvas.height;
  for (const [x, z, angle, width, wear] of [
    [-76, -30, -0.24, 14, 0.43],
    [-37, 17, -0.13, 12, 0.48],
    [-4, -2, 0.08, 30, 0.67],
    [52, 17, -0.18, 18, 0.74],
    [92, -12, -0.25, 12, 0.47],
    [266, -6, 0.2, 20, 0.32],
    [-278, 12, -0.21, 23, 0.28],
  ]) {
    cut.save();
    cut.translate(x, z);
    cut.rotate(angle);
    soft(cut, 'rgba(255,255,255,' + wear + ')', 0, 0, width * 1.78, 136);
    for (let g = 0; g < 86; g++) {
      const u = (rand() + rand() - 1) * width * 1.26;
      const start = rand() * 225 - 140,
        dist = rand() ** 2 * 100 + 7;
      line(
        cut,
        'rgba(255,255,255,' + (0.1 + rand() * 0.68) + ')',
        0.24 + rand() ** 3 * 1.45,
        u,
        start,
        u + dist * (rand() - 0.5) * 0.14,
        start + dist,
      );
    }
    cut.restore();
  }
  for (const a of both) {
    soft(cut, 'rgba(255,255,255,.99)', a * 407, 0, 56, 108);
    for (let i = 0; i < 410; i++) {
      const z = rand() * 177 - 88;
      line(cut, '#ffffff6c', rand() * 2, a * 415, z, a * (401 - rand() ** 3 * 45), z + rand() * 8 - 2);
    }
    for (const b of both) {
      const x = 180 * a,
        z = b * 77;
      // Grimy wheel wells with semicircular scrape marks from wheel bite.
      soft(c, 'rgba(25,15,12,.56)', x, z, 49, 35);
      for (let i = 0; i < 53; i++) {
        const u = rand() * 29 - 14;
        line(cut, 'rgba(255,255,255,.14)', 0.12 + rand() * 0.75, x - 11, z + u, x + 11, z + u + rand() * 2);
      }
      soft(c, 'rgba(18,9,5,.75)', x, z, 26, 22);
      soft(c, 'rgba(7,5,2,.83)', x, b * 19, 58, 42);
    }
    soft(c, 'rgba(0,0,0,.85)', a * 180, 0, 72, 55);
  }
  const rim = rimDistance(w),
    m = mottling(w, h, rand),
    loss = cut.getImageData(0, 0, w, h).data;
  const wood = maple.getImageData(0, 0, w, h).data,
    img = c.getImageData(0, 0, w, h),
    p = img.data;
  // Save the affine wear pass so alternate inks inherit exactly the same
  // exposed maple and scratches without rebuilding the normals or the mesh.
  const wear = new Uint8ClampedArray(w * h * 4);
  const { relief, polish, finish } = layers(w, h);
  for (let j = 0; j < h; j++) {
    const z = ((j + 0.5 - h / 2) * 880) / w;
    const grain = (rand() - 0.5) * 8;
    for (let i = 0; i < w; i++) {
      const q = j * w + i,
        k = 4 * q;
      const x = ((i + 0.5 - w / 2) * 880) / w;
      const edge = rim[i],
        d = Math.min(edge[2], (edge[0] - Math.abs(z)) * edge[1]);
      const r = rand() + rand() - 1,
        soil = (m[k] - 128) * 0.014,
        groove = (m[k + 1] - 128) * 0.014;
      const end = sat((Math.abs(x) - 318) / 68);
      const bite = (m[k + 2] - 128) * 0.073 + 2 * soil + end * 5;
      const rail = sat((3.6 + bite - d) * 0.46 + r * 0.87);
      const scrape = loss[k + 3] / 255;
      const scar = sat((scrape - 0.41 + (groove + soil) * 0.13 + r * 0.24) * 2.24);
      // The concave underside bears on the rail along its belly. Stretch
      // the existing mottling along the two most worn paths in the cut
      // mask. The raised ink edge holds dirt beside the burnished maple.
      let stripped = 0, streak = 0, lip = 0;
      if (Math.abs(x) < 118) {
        const u = x + 4 + z * 0.08;
        const v = x - 52 - z * 0.18;
        const belly = sat(1 - Math.abs(u) / 51);
        const flank = 0.67 * sat(1 - Math.abs(v) / 34);
        const track = Math.floor(w / 2 + (belly > flank ? u : v) * 4);
        streak = (m[(Math.floor(j / 5) * w + track) * 4 + 2] - 128) * 0.018;
        const pressure = Math.max(belly, flank) * sat(1.03 - 0.000065 * z * z);
        const abrasion = pressure * (0.45 + 0.48 * streak + 0.18 * soil + 0.13 * groove)
          + 0.48 * scrape + 0.035 * r;
        stripped = sat((abrasion - 0.56) * 4.8);
        lip = sat(1 - Math.abs(abrasion - 0.5) * 7) * sat(pressure * 3);
      }
      const through = Math.max(rail, scar, stripped);
      const chalk = sat((scrape + rail) * 1.4) * (1 - through);
      const age = 1 - (0.11 + 0.09 * soil + 0.06 * r + 0.11 * scrape + 0.29 * lip);
      const tones = 1 - 0.24 * through - 0.045 * groove + 0.085 * soil + stripped * (0.08 + 0.075 * streak) - 0.24 * lip;
      const faded = rand() < 0.003 ? 30 : 0;
      const scratch = chalk * (48 + 56 * r + 22 * groove) * (1 - 0.83 * lip) + r * 12 + faded;
      const v = grain + ((j + i * 7) % 29 === 0 ? 12 : 0);
      for (let ch = 0; ch < 3; ch++) {
        const print = p[k + ch] * age;
        const raw = wood[k + ch] * tones + v + 9 * r;
        p[k + ch] = print + (raw - print) * through + scratch;
        wear[k + ch] = raw * through + scratch + 20;
      }
      wear[k + 3] = age * (1 - through) * 255;
      const flake = through > 0.01 && through < 0.88 ? 1 : 0;
      relief[q] = 0.026 * r - 0.25 * through - 0.027 * soil + 0.033 * grain * through + 0.037 * flake
        + 0.06 * lip - stripped * (0.08 + 0.12 * streak);
      polish[q] = 133 + 71 * through + soil * 22 + groove * 9 + 22 * r - 21 * chalk - 76 * stripped + 36 * lip;
    }
  }
  c.putImageData(img, 0, 0);
  const mat = finish(c, 0.51);
  const inks = [mat.map];
  mat.userData.printArt = (index) => {
    if (!inks[index]) {
      const fresh = drawing();
      originalInks[index](fresh);
      for (const a of both) {
        for (const b of both) {
          soft(fresh, 'rgba(25,15,12,.56)', a * 180, b * 77, 49, 35);
          soft(fresh, 'rgba(18,9,5,.75)', a * 180, b * 77, 26, 22);
          soft(fresh, 'rgba(7,5,2,.83)', a * 180, b * 19, 58, 42);
        }
        soft(fresh, 'rgba(0,0,0,.85)', a * 180, 0, 72, 55);
      }
      const print = fresh.getImageData(0, 0, w, h),
        pixels = print.data;
      for (let k = 0; k < pixels.length; k += 4) {
        const density = wear[k + 3] / 255;
        for (let ch = 0; ch < 3; ch++) pixels[k + ch] = density * pixels[k + ch] + wear[k + ch] - 20;
      }
      fresh.putImageData(print, 0, 0);
      inks[index] = texture(fresh);
    }
    mat.map = inks[index];
  };
  return mat;
}
function edgeMaterial(rand) {
  const w = 4096,
    h = 64,
    c = canvas(w, h);
  const plies = ['#393335', '#f7dda4', '#994828', '#e5b981', '#f5dba0', '#ad3623', '#dc9e66', '#ffe4b5'];
  plies.forEach((v, i) => {
    c.fillStyle = v;
    c.fillRect(0, i * 8, w, 8);
    c.fillStyle = '#3a231bea';
    c.fillRect(0, i * 8, w, 1);
  });
  // A tiny ink stamp on the middle ply on both sides of the board.
  for (const x of [1024, 3072]) {
    c.save();
    c.translate(x, 35);
    c.scale(0.25, 1);
    c.fillStyle = '#563425';
    c.fillRect(-252, -16, 504, 32);
    stamp(c, -155, 0, 113, 20, '#f4d8af');
    c.font = 'bold 24px monospace';
    c.fillStyle = '#e8bc89';
    c.fillText('7 PLY  /  8.25 × 32', -88, 8);
    c.restore();
  }
  for (let k = 0; k < 5300; k++) {
    const x = rand() * w,
      y = rand() * h;
    line(
      c,
      rand() < 0.62 ? '#fed79e50' : '#57381272',
      1 + rand() ** 4 * 6,
      x,
      y,
      x + rand() * 11,
      y + rand() * 2,
    );
  }
  const { relief, polish, finish } = layers(w, h);
  const m = mottling(w, h, rand),
    img = c.getImageData(0, 0, w, h),
    p = img.data;
  for (let i = 0; i < w; i++) {
    const n = Math.min(i, w - i, Math.abs(i - w / 2));
    const end = sat((156 - n) / 120);
    for (let j = 0; j < h; j++) {
      const q = j * w + i,
        k = 4 * q,
        grit = rand() + rand() - 1;
      const worn = sat((m[k + 2] - 159) * 0.027 + 0.23 * grit + 0.048 * (j - 45) + end * 0.78);
      const v = (m[k] - 128) * 0.33 + grit * 23;
      for (let ch = 0; ch < 3; ch++) p[k + ch] += (170 - 38 * ch - p[k + ch]) * worn + v;
      relief[q] = 0.12 * grit - 0.17 * worn + 0.11 * (j % 8 > 1 ? 1 : -1) * (1 - worn);
      const shoulder = sat(1 - Math.min(Math.abs(j - 11), Math.abs(j - 55)) / 11);
      polish[q] = 144 + 61 * worn + 28 * grit - shoulder * (47 - 30 * worn);
    }
  }
  c.putImageData(img, 0, 0);
  return finish(c, 0.66);
}
function mesh(group, geometry, material) {
  const m = new T.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  return m;
}
function grid(nx, ny, point, reverse = false) {
  const pos = [],
    uv = [],
    index = [];
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= ny; j++) {
      const [x, y, z, u, v] = point(i, j);
      pos.push(x, y, z);
      uv.push(u, v);
      if (i < nx && j < ny) {
        const a = i * (ny + 1) + j,
          b = a + ny + 1;
        if (reverse) index.push(a, b, b + 1, a, b + 1, a + 1);
        else index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
function plank(group, rand) {
  const nx = 118,
    ny = 20;
  const rows = Array.from({ length: nx + 1 }, (_, i) => {
    const x = tip * Math.sin(PI * (i / nx - 0.5));
    return [x, Math.max(0.00001, halfWidth(x))];
  });
  const bevel = [
    [0.00145, 0],
    [0.0006, -0.00026],
    [0.0004, -0.00125],
    [0.00008, -0.00196],
    [0, -0.003],
    [0, -0.0088],
    [0.00035, -0.0102],
    [0.001, -0.0108],
    [0.002, -thickness],
  ];
  const section = ([x0, z0], d, sgn) => {
    const [inset, drop] = bevel[d];
    const x = x0 * (1 - inset / tip),
      z = z0 * (1 - inset / 0.105) * sgn;
    return [x, surface(x, z) + drop, z];
  };
  for (const side of both) {
    const g = grid(
      nx,
      ny,
      (i, j) => {
        const [x, y, z] = section(rows[i], side === 1 ? 0 : bevel.length - 1, (2 * j) / ny - 1);
        return [x, y, z, 0.5 + x / 0.88, 0.5 - (side * z) / 0.2475];
      },
      side < 0,
    );
    mesh(group, g, side === 1 ? gripMaterial(rand) : bottomMaterial(rand));
  }
  const perimeter = rows.map(([x, z]) => [x, -z]).concat(rows.slice().reverse());
  perimeter.push(perimeter[0]);
  const d = [0];
  for (let i = 1; i < perimeter.length; i++) {
    const [x, z] = perimeter[i],
      [x0, z0] = perimeter[i - 1];
    d.push(d[i - 1] + Math.hypot(x - x0, z - z0));
  }
  const edges = grid(
    perimeter.length - 1,
    bevel.length - 1,
    (i, j) => {
      return [...section(perimeter[i], j, 1), d[i] / d.at(-1), 1 + bevel[j][1] / thickness];
    },
    true,
  );
  mesh(group, edges, edgeMaterial(rand));
}

// The base, front hanger and rear hanger share one atlas. A grind cuts
// across the underside of a hanger, perpendicular to the axle. Each fresh
// cut exposes brighter metal with a tighter reflection and a raised lip.
function castMetal(rand) {
  if (typeof document === 'undefined') return new T.MeshStandardMaterial({ vertexColors: true });
  const w = 1024,
    h = 512,
    c = canvas(w, h);
  const { relief, polish, finish } = layers(w, h);
  const field = mottling(w, h, rand);
  // Scratch depth in the left half, then two 256 px circumferential unwraps.
  c.fillStyle = '#808080';
  c.fillRect(0, 0, w, h);
  for (let k = 0; k < 850; k++) {
    const x = rand() * 512,
      y = rand() * h,
      length = rand() ** 2 * 71;
    line(
      c,
      rand() < 0.38 ? '#241c176e' : '#fffced96',
      0.26 + rand() ** 2 * 1.03,
      x,
      y,
      x + length * (rand() - 0.5) * 0.24,
      y + length,
    );
  }
  for (let truck = 0; truck < 2; truck++) {
    const mid = 512 + truck * 256 + 190;
    const anchor = truck ? 146 : 348;
    for (let k = 0; k < 370; k++) {
      const y = k < 180 ? anchor + (rand() + rand() - 1) * 54 : 42 + rand() * 428;
      const x = mid + 32 * (rand() + rand() - 1);
      const len = 3 + rand() ** 2 * 32;
      const dy = len * ((rand() - 0.5) * 0.24 + (truck ? 0.05 : -0.07));
      const thickness = 0.35 + rand() ** 3 * 1.9;
      line(c, '#f6f9ff87', thickness + 0.32, x - len * 0.5, y - 1, x + len * 0.5, y + dy - 1);
      line(c, k % 4 === 0 ? '#403c36a0' : '#080605cc', thickness, x - len * 0.5, y, x + len * 0.5, y + dy);
    }
  }
  const img = c.getImageData(0, 0, w, h),
    p = img.data;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const q = j * w + i,
        k = q * 4,
        grain = rand() + rand() - 1;
      const oxide = (field[k] - 128) * 0.015;
      const mark = (p[k] - 128) / 128;
      let albedo = 207 + 20 * grain + 22 * oxide + 57 * mark;
      let depth = 0.066 * grain + 0.027 * oxide + 0.13 * mark;
      let rough = 109 + 21 * grain + 26 * oxide - 47 * mark;
      if (i >= 512) {
        const truck = i >= 768;
        const distance = Math.abs((i % 256) - 190);
        const z = Math.abs(j - 256);
        const strip = j - (truck ? 146 : 348);
        const trench = Math.exp(-(strip * strip) / 1900);
        const rock = (field[k + 1] - 128) * 0.039;
        const shoulder = 1 - sat((z - 155) / 88);
        const radius = (13 + 13 * trench + 6 * (1 - z / 256) + 1.35 * Math.sin(j * 0.109)) * shoulder;
        const grind = sat((radius - distance + 1.7 * rock + 2.5 * grain) * 0.28);
        const lip = sat(1 - Math.abs(distance - radius - rock) / 4) * shoulder;
        const pock = sat((oxide + grain - 1.06) * 3.4);
        const grime = sat((z - 141) / 86);
        albedo = 192 + 24 * oxide + 17 * grain - 49 * grime - 83 * pock;
        albedo += grind * (57 + 100 * mark - 13 * oxide - 10 * grain) + lip * 24;
        depth =
          (0.081 * grain - 0.14 * pock + 0.065 * oxide) * (1 - 0.86 * grind) +
          0.09 * lip +
          grind * (0.225 * mark - 0.18);
        rough = 124 + 18 * grain + 23 * oxide + 22 * grime - grind * (61 + 43 * mark);
      }
      p[k] = albedo + 1;
      p[k + 1] = albedo + 1;
      p[k + 2] = albedo - 1;
      relief[q] = depth;
      polish[q] = rough;
    }
  c.putImageData(img, 0, 0);
  const mat = finish(c, 1.7);
  mat.vertexColors = true;
  mat.metalness = 0.82;
  return mat;
}
function parts(uScale = 1) {
  const cache = [];
  function add(g, col, x, y, z) {
    if (uScale !== 1) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * uScale);
    }
    if (g.index) g = g.toNonIndexed();
    const color = new T.Color(col);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    if (!g.attributes.color) g.setAttribute('color', new T.BufferAttribute(colors, 3));
    cache.push(g.translate(x, y, z));
  }
  function rod(a, b, r1, r2, col, count = 16) {
    const va = new T.Vector3(...a),
      vb = new T.Vector3(...b),
      axis = vb.clone().sub(va);
    const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.clone().normalize());
    const g = new T.CylinderGeometry(r2, r1, axis.length(), count);
    add(g.applyQuaternion(rotation), col, ...va.lerp(vb, 0.5).toArray());
  }
  function spun(center, axis, profile, col, count = 22, theta = 0) {
    const g = new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r * 0.001, y * 0.001)),
      count,
      theta,
    );
    const orientation = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      new T.Vector3(...axis).normalize(),
    );
    g.applyQuaternion(orientation);
    if (count === 6) {
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      add(flat, col, ...center);
    } else add(g, col, ...center);
  }
  const box = (w, h, d, r, col, x, y, z, rz = 0) =>
    add(new RoundedBoxGeometry(w, h, d, 1, r).rotateZ(rz), col, x, y, z);
  function bake(group, material) {
    if (cache.length) mesh(group, mergeGeometries(cache), material);
  }
  return { add, rod, spun, box, bake };
}
// The upper edges of real countersunk screw heads get polished by the soles.
// Use a round rim transitioning into a six-sided recess with a dark floor.
function screwHeads(bright, rand, x, z) {
  const start = rand() * full;
  const rings = [
    [5.1, -0.21, '#514940'],
    [4.95, 0.2, '#d4c8b5'],
    [4.48, 0.41, '#faf3de'],
    [4.14, 0.443, '#a59f93'],
    [3.36, 0.452, '#797b79'],
    [2.4, 0.43, '#a9a698'],
    [2.07, 0.24, '#4d4b46'],
    [1.86, 0.05, '#181719'],
    [0, 0.05, '#111113'],
  ];
  const verts = [],
    n = 30,
    glint = rand() * 0.25 + 0.78;
  const g = grid(
    n,
    rings.length - 1,
    (i, j) => {
      const a = (i * full) / n + start;
      const [r, h, c] = rings[j];
      const m = new T.Color(c).multiplyScalar(glint * (0.875 + 0.18 * Math.sin(a * 6) + 0.21 * rand()));
      verts.push(m.r, m.g, m.b);
      const R = 0.001 * r * (j >= 5 ? Math.cos(PI / 6) / Math.cos((((i % 5) / 5 - 0.5) * PI) / 3) : 1);
      const u = R * Math.sin(a),
        v = R * Math.cos(a);
      return [u, surface(x + u, z + v) + 0.001 * h, v, 0.5 + u * 95, 0.5 - v * 95];
    },
    true,
  );
  g.setAttribute('color', new T.Float32BufferAttribute(verts, 3));
  bright.add(g, '#ffffff', x, 0, z);
}
// Sculpt the tapered webs of a cast hanger in cross sections along the
// axle. The wide root surrounds the kingpin seat, with a shorter rib at
// the pivot cup. Below the lip the casting is recessed and less exposed.
function hangerWeb(sign, pivot) {
  const length = pivot ? 35 : 51;
  const side = pivot ? sign : -sign;
  const pitch = pivot ? 1.04 : 0.58;
  const c = Math.cos(pitch),
    s = Math.sin(pitch);
  const colors = [];
  const g = grid(
    36,
    20,
    (i, j) => {
      const z = length * (i / 18 - 1),
        u = Math.abs(z / length);
      const a = (j * full) / 20;
      // Round off the central peak where the rib surrounds the bushing.
      const fillet = sat(1 - (Math.sqrt(u * u + 0.012) - 0.11) / 0.9);
      const reach = (pivot ? 32 : 35) * fillet ** 1.13 + 4;
      const radius = 3.4 + 5.3 * fillet;
      const t = 0.5 + 0.5 * Math.cos(a);
      const roll = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.59;
      const ridge = Math.exp(-(((t - 0.865) / 0.105) ** 2));
      const recessed = Math.exp(-(((t - 0.57) / 0.215) ** 2));
      const d = reach * t;
      const h = roll * radius * (1 + 0.24 * ridge - 0.22 * recessed);
      const seat = 1 - 0.44 * sat(1 - Math.hypot(d - 31, z) / 23);
      const shade =
        (0.92 + 0.29 * ridge - 0.36 * recessed) * (1 - 0.59 * sat((t - 0.81) * 6)) * (0.73 + 0.27 * roll);
      colors.push(shade * 0.68 * seat, shade * 0.695 * seat, shade * 0.713 * seat);
      return [side * (d * c + h * s) * 0.001, (d * s - h * c) * 0.001, z * 0.001, j / 20, 0.5 + z / 110];
    },
    side > 0,
  );
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return g;
}
function trucks(group, rand) {
  const metal = parts(0.5),
    bright = parts(),
    dark = parts();
  const steel = '#b7b7b4',
    polished = '#f4f2eb',
    cast = '#c8c9c7',
    shade = '#71706d';
  const ox = '#32312d',
    black = '#111418',
    pu = '#b94823';
  for (const sign of both) {
    const x = 0.18 * sign;
    dark.box(0.071, 0.0017, 0.056, 0.0006, black, x, -0.0114, 0);
    metal.box(0.071, 0.004, 0.055, 0.001, cast, x, -0.014, 0);
    metal.box(0.061, 0.005, 0.036, 0.002, steel, x, -0.017, 0);
    for (const b of both) {
      metal.box(0.041, 0.003, 0.006, 0.001, shade, x, -0.016, 0.021 * b);
      bright.box(0.034, 0.002, 0.002, 0.0006, polished, x, -0.017, 0.023 * b);
    }
    for (const a of both)
      for (const b of both) {
        const u = x + a * 0.027,
          v = b * 0.0206;
        screwHeads(bright, rand, u, v);
        const center = [u, -0.016, v],
          dir = [0, -1, 0];
        bright.spun(
          center,
          dir,
          [
            [5.1, 0],
            [5.2, 0.45],
            [4.7, 0.75],
            [3, 0.75],
          ],
          polished,
          14,
        );
        bright.spun(
          center,
          dir,
          [
            [4.4, 0.65],
            [4.9, 1.1],
            [4.9, 3.7],
            [4.2, 4.3],
            [3.3, 4.3],
          ],
          steel,
          6,
          rand(),
        );
        dark.spun(
          center,
          dir,
          [
            [3.5, 3.7],
            [3.5, 4.6],
            [2.3, 4.95],
          ],
          black,
          12,
        );
        bright.spun(
          center,
          dir,
          [
            [2.42, 0],
            [2.42, 5.4],
            [2.04, 5.8],
            [0, 5.8],
          ],
          shade,
          12,
        );
      }
    // The pivot cup and two compressed urethane bushings share the actual
    // truck's tilted axes. Turned rims catch a thin edge of sky reflection.
    const i = x + sign * 0.021,
      k = x - sign * 0.021;
    const pivot = [i, -0.017, 0],
      down = [0, -1, 0];
    metal.spun(
      pivot,
      down,
      [
        [14, 0],
        [14, 3],
        [13, 6],
        [12, 7],
        [9, 7],
      ],
      cast,
    );
    dark.spun(
      pivot,
      down,
      [
        [10, 6],
        [10, 7.2],
        [9, 8.3],
        [7, 8.4],
      ],
      black,
    );
    metal.rod([i, -0.024, 0], [x, -0.063, 0], 0.007, 0.014, cast);
    const kp = [k, -0.017, 0],
      axis = [-sign * 0.011, -0.049, 0];
    metal.spun(
      kp,
      axis,
      [
        [16, 0],
        [15, 6],
        [13, 11],
        [11, 11],
      ],
      shade,
    );
    bright.spun(
      kp,
      axis,
      [
        [12.8, 10.5],
        [14.2, 11],
        [14.35, 13.3],
        [13.6, 13.9],
        [12.5, 12.7],
      ],
      polished,
    );
    dark.spun(
      kp,
      axis,
      [
        [12, 12],
        [12.8, 13],
        [13.35, 16.5],
        [13.2, 20],
        [12.5, 24],
        [11.9, 26],
      ],
      pu,
    );
    dark.spun(
      kp,
      axis,
      [
        [12.9, 13.7],
        [13.35, 14.2],
        [13.3, 14.9],
      ],
      '#692911',
    );
    metal.spun(
      kp,
      axis,
      [
        [12, 24.6],
        [14.6, 25.7],
        [15.1, 29.5],
        [13.8, 32.3],
        [10.1, 32.6],
      ],
      steel,
    );
    dark.spun(
      kp,
      axis,
      [
        [12, 32],
        [12.6, 33],
        [12.2, 35.2],
        [10.4, 40],
        [9, 42.1],
      ],
      pu,
    );
    bright.spun(
      kp,
      axis,
      [
        [10.7, 40],
        [11.2, 40.7],
        [10.7, 42.7],
        [9.4, 43.9],
        [7, 43.9],
      ],
      polished,
    );
    bright.spun(
      kp,
      axis,
      [
        [7.8, 43.5],
        [8.8, 44.2],
        [8.8, 48.4],
        [7.7, 49.3],
        [5.6, 49.3],
      ],
      steel,
      6,
      0.18,
    );
    dark.spun(
      kp,
      axis,
      [
        [5.7, 48],
        [5.8, 49.2],
        [5.4, 49.7],
        [4.5, 49.7],
      ],
      ox,
    );
    bright.spun(
      kp,
      axis,
      [
        [4.6, 48],
        [4.6, 49.9],
        [4.3, 50.5],
        [3.72, 50.5],
        [3.45, 50.16],
      ],
      polished,
      18,
    );
    metal.spun(
      kp,
      axis,
      [
        [3.54, 50.12],
        [2.34, 50.12],
        [2.24, 50.21],
        [0, 50.21],
      ],
      steel,
      18,
    );
    // Leave a gutter between islands so oblique mip levels stay clean.
    const slot = sign < 0 ? 1 : 1.5;
    const hanger = grid(32, 36, (j, k) => {
      const a = (full * k) / 36;
      const z = (j / 16 - 1) * 0.065,
        u = Math.abs(z) / 0.065;
      const r = 0.0092 + 0.0035 * (1 - u) ** 1.2 + 0.00042 * Math.exp(-(((u - 0.92) / 0.042) ** 2));
      const dx = r * Math.cos(a),
        dy = r * Math.sin(a);
      const scored = 0.0008 * Math.exp(-(((u - 0.53) / 0.225) ** 2));
      return [
        dx,
        Math.max(-0.0101 + scored, dy),
        z,
        slot + (4 + (248 * k) / 36) / 512,
        (6 + (500 * j) / 32) / 512,
      ];
    });
    const colors = [];
    for (let j = 0; j <= 32; j++)
      for (let k = 0; k <= 36; k++) {
        const u = Math.abs(j / 16 - 1);
        const color = new T.Color(Math.sin((k / 36) * full) < -0.89 ? '#fffefb' : '#d6d8da');
        color.multiplyScalar((0.97 + 0.08 * rand()) * (1 - 0.48 * sat((u - 0.72) * 4)));
        colors.push(color.r, color.g, color.b);
      }
    hanger.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    metal.add(hanger, cast, x, -0.063, 0);
    metal.add(hangerWeb(sign, false), cast, x, -0.063, 0);
    metal.add(hangerWeb(sign, true), cast, x, -0.063, 0);
    for (const b of both) {
      const axis = [0, 0, b],
        hub = [x, -0.063, 0];
      bright.spun(
        hub,
        axis,
        [
          [9.6, 63],
          [9.3, 66.3],
          [8.6, 66.9],
          [6.7, 67.1],
        ],
        polished,
      );
      bright.spun(
        hub,
        axis,
        [
          [6.8, 66.9],
          [6.9, 68],
          [6.2, 69.5],
        ],
        steel,
      );
      bright.spun(
        hub,
        axis,
        [
          [10.3, 68],
          [11.3, 68.5],
          [11.3, 94.2],
          [10.9, 94.8],
          [9.6, 95],
        ],
        polished,
      );
      dark.spun(
        hub,
        axis,
        [
          [9.9, 93.5],
          [9.9, 94.8],
          [9.2, 95.1],
          [6.6, 95.1],
        ],
        black,
      );
      bright.spun(
        hub,
        axis,
        [
          [7.2, 94.7],
          [7.22, 95.6],
          [6.8, 95.9],
          [4.2, 95.9],
        ],
        polished,
      );
      bright.spun(
        hub,
        axis,
        [
          [6.8, 95.8],
          [7.6, 96.5],
          [7.6, 100.4],
          [6.7, 101.3],
          [5.1, 101.4],
        ],
        steel,
        6,
        0.93,
      );
      dark.spun(
        hub,
        axis,
        [
          [5.4, 100.8],
          [5.4, 101.9],
          [4.1, 102.3],
        ],
        ox,
      );
      bright.spun(
        hub,
        axis,
        [
          [4.2, 99.8],
          [4.2, 102.9],
          [3.8, 103.7],
          [0, 103.7],
        ],
        polished,
        16,
      );
    }
  }
  metal.bake(group, castMetal(rand));
  bright.bake(group, new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.76, roughness: 0.26 }));
  dark.bake(group, new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.025, roughness: 0.55 }));
}
function wheelArt(rand) {
  // Outboard print on the left, plain moulded inboard face on the right.
  const c = canvas(1024, 512);
  c.translate(256, 256);
  c.scale(2, 2);
  c.fillStyle = '#e1d5b8';
  c.fillRect(-128, -128, 512, 256);
  for (const x of [0, 256]) {
    oval(c, '#f6ebcd', x, 0, 86);
    oval(c, '#ddc39c', x, 0, 48);
    oval(c, '#94755d', x, 0, 41);
  }
  for (let i = 0; i < 2; i++) {
    c.rotate(PI);
    stamp(c, 0, -63, 55, 15, '#262625');
    c.strokeStyle = '#cb4324';
    c.lineWidth = 12;
    c.beginPath();
    c.arc(0, 0, 63, -1.02, 1.02);
    c.stroke();
    c.strokeStyle = '#28221f';
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(0, 0, 75, -1.22, 1.22);
    c.stroke();
    c.save();
    c.rotate(PI / 2);
    c.font = 'bold 12px sans-serif';
    c.fillStyle = '#fce6c1';
    c.textAlign = 'center';
    c.fillText(i ? '99A' : '54', 0, -59);
    c.restore();
  }
  // Compressed urethane has a darker running band between clean, rounded
  // shoulders. Recesses pick up grit while hard contact polishes the crown.
  const w = 1024,
    h = 512;
  const { relief, polish, finish } = layers(w, h);
  const m = mottling(w, h, rand);
  const img = c.getImageData(0, 0, w, h),
    p = img.data;
  const groove = Array.from({ length: 80 }, () => rand() - 0.5);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const q = j * w + i,
        k = q * 4;
      const inner = i >= 512;
      const r = Math.hypot((i % 512) - 256, j - 256) * 0.5;
      const grit = rand() + rand() - 1;
      const dirt = (m[k] - 128) * 0.014;
      const fleck = (m[k + 1] - 128) * 0.024;
      const patch = (m[k + 2] - 128) * 0.019;
      const tread = inner ? 0 : sat((r - 87) / 7) * sat((126 - r) / 6);
      // On the rolling surface each millimetre spans 1.9 radial units.
      // A flat, road-stained crown blends into less worn ivory shoulders.
      const across = Math.abs(r - 107 + 3.3 * patch + 1.2 * dirt);
      const pressure = sat((18 - across) / 7);
      const contact = pressure * pressure * (3 - 2 * pressure);
      const edge = sat((r - 74) / 13);
      const track = groove[Math.max(0, Math.min(79, Math.floor((r - 87) * 2)))];
      // Narrow streaks of clean urethane where a slide has scrubbed the road film off.
      const scrub = sat(1 - Math.abs(across - 7) / 3.5) * sat(0.45 - dirt + 0.4 * fleck);
      const pit = sat((grit + fleck * 0.69 + patch * 0.35 - 0.92) * 3.3);
      const shoulder = sat(1 - Math.abs(r - 83) / 4);
      const mould = inner ? sat(1 - Math.abs(r - 68) * 0.67) + 0.78 * sat(1 - Math.abs(r - 60) * 1.1) : 0;
      const dust = sat(((inner ? 58 : 51) - r) / 15);
      const seal = inner ? sat(1 - Math.abs(r - 51) * 0.355) : 0;
      // Very fine lines where the wheel was turned. Flat spots break the
      // circumference instead of leaving a continuous stripe.
      const lathe = Math.sin(2.3 * r + 0.23 * fleck) * sat(0.61 + 0.47 * patch);
      const wear = sat((patch + grit - 0.87) * 2.5) * (1 - edge);
      const body = 1 - 0.05 * dirt - 0.06 * grit - 0.26 * mould - 0.37 * dust - 0.085 * edge - 0.35 * seal;
      const band =
        1 -
        0.444 * contact +
        0.28 * scrub -
        0.178 * patch -
        0.072 * dirt -
        0.086 * grit +
        0.133 * track +
        0.057 * lathe -
        0.46 * pit;
      for (let ch = 0; ch < 3; ch++) {
        const face = p[k + ch] * body * (1 - wear) + (213 - 18 * ch) * wear + shoulder * 23;
        p[k + ch] = face * (1 - tread) + (194 - (14 - 6 * contact) * ch) * tread * band;
      }
      relief[q] =
        0.023 * grit -
        0.052 * wear -
        0.037 * dirt +
        0.16 * mould -
        0.19 * seal +
        tread * (0.048 * grit + 0.046 * track + 0.019 * lathe - 0.21 * pit);
      polish[q] =
        137 +
        18 * grit +
        16 * dirt +
        11 * edge +
        41 * dust -
        29 * shoulder +
        tread * (36 - 79 * contact + 34 * scrub + 37 * pit + 18 * patch);
    }
  c.putImageData(img, 0, 0);
  return finish(c, 1.45);
}
function wheels(group, rand) {
  // Section from the inner bearing lip around the rolling surface to the outboard lip.
  const p = [
    [11, -14.5],
    [12, -16],
    [16, -16],
    [23, -14.7],
    [26, -12.5],
    [27, -10],
    [27, 10],
    [26, 12.5],
    [23, 14.7],
    [19, 16],
    [16, 16.4],
    [13, 15.8],
    [11.7, 14.6],
    [11, 10],
    [11, -14.5],
  ];
  // Keep the original lathe normals. Split UVs at the inner shoulder so
  // the tread goes once from the outermost texture ring to the side graphic.
  const lathe = new T.LatheGeometry(
    p.map(([x, y]) => new T.Vector2(x * 0.001, y * 0.001)),
    44,
  );
  lathe.rotateX(PI / 2);
  const g = lathe.toNonIndexed();
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i += 3) {
    const inner = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3 < -0.01;
    for (let n = i; n < i + 3; n++) {
      const x = position.getX(n),
        y = position.getY(n);
      const radius = Math.hypot(x, y),
        z = position.getZ(n) * 1000;
      const ring = radius > 0.0269 && !inner ? 107 - 1.9 * z : radius * 3240;
      const scale = ring / (radius * 256);
      uv.setXY(n, (inner ? 0.75 : 0.25) + 0.5 * x * scale, 0.5 + y * scale);
    }
  }
  const set = new T.InstancedMesh(g, wheelArt(rand), 4);
  set.castShadow = set.receiveShadow = true;
  group.add(set);
  const M = new T.Matrix4(),
    R = new T.Matrix4().makeRotationY(PI);
  group.userData.roll = (distance) => {
    let k = 0;
    for (const a of both)
      for (const b of both) {
        M.makeRotationZ(distance / 0.027 + (a * 1.7 + b) * 0.853);
        if (b < 0) M.multiply(R);
        set.setMatrixAt(k++, M.setPosition(a * 0.18, -0.063, b * 0.082));
      }
    set.instanceMatrix.needsUpdate = true;
  };
  group.userData.roll(0);
}
export function createDeck() {
  let seed = 893323;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const skate = new T.Group();
  skate.name = 'SOLE • 8.25 x 32';
  plank(skate, rand);
  trucks(skate, rand);
  wheels(skate, rand);
  const [base] = skate.children;
  skate.userData.setArt = (index) => {
    base.material.userData.printArt?.(artIndex(index));
  };
  return skate;
}
