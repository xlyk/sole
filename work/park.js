// Pier 07. All dimensions in metres. Static detail is batched by surface so
// repeated beams, trusses, window frames, etc. don't add to the draw count.
import * as THREE from 'three';
import { pierLamps, lampSpread } from './pier-light.js';
import brickURL from './park-brick.jpg';
import cementURL from './park-cement.jpg';
import ironURL from './park-iron.jpg';

import crownURL from './harbor-crown.webp';
import crownMaskURL from './harbor-crown-mask.webp';
import barkURL from './harbor-trunk.webp';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const white = 0xffffff;
const { sin, cos, PI, hypot } = Math;
const tau = PI * 2;

function tile(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createPark() {
  const group = new THREE.Group();
  group.name = 'Pier 07 / harbor';
  let state = 1438321;
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const r = (a, b) => a + (b - a) * rand();
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const loader = new THREE.TextureLoader();
  const tex = (url) => {
    const t = loader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const materials = [];
  function batch(label, span, options = {}, shadow = true, basic = false) {
    const Factory = basic ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial;
    const b = {
      label,
      span,
      shadow,
      p: [],
      n: [],
      uv: [],
      c: [],
      i: [],
      material: new Factory({ vertexColors: true, ...options }),
    };
    materials.push(b);
    return b;
  }
  const nightLights = [];
  function nightSurface(name, emissive, amount, other = {}) {
    const m = batch(name, 1, { emissive, emissiveIntensity: 0, ...other }, false);
    nightLights.push([m.material, amount]);
    return m;
  }
  const lamps = nightSurface('sodium lamps', 0xffbf6f, 8);
  const pierLED = nightSurface('quayside LEDs', 0x77d8ff, 7.2);
  const beacon = nightSurface('red beacon', 0xff2307, 6);
  const lit = nightSurface('interior', 0xffb45e, 1.68, { metalness: 0.18, roughness: 0.32 });
  const fluorescent = nightSurface('service lights', 0xe3ffff, 4.1);
  let twilight = 0;
  group.userData.setDusk = (amount = 0) => {
    twilight = amount;
    halo.material.opacity = 0.49 * amount;
    scatterer.material.opacity = 0.195 * amount;
    halo.material.visible = scatterer.material.visible = amount > 0.001;
    for (const [mat, brightness] of nightLights) mat.emissiveIntensity = amount * brightness;
  };
  const wall = batch('fired brick', 3, { map: tex(brickURL) });
  const concrete = batch('aggregate', 2.5, { map: tex(cementURL) });
  const oxide = tex(ironURL);
  const steel = batch('weathered steel', 2.6, { map: oxide, roughness: 0.66, metalness: 0.25 });
  const paint = batch('enamel', 1, { roughness: 0.79 });
  const metal = batch('galvanized', 1, { metalness: 0.58, roughness: 0.43 });

  wall.material.bumpMap = wall.material.map;
  wall.material.bumpScale = 0.046;
  steel.material.bumpMap = steel.material.map;
  steel.material.bumpScale = 0.013;
  concrete.material.bumpMap = concrete.material.map;
  concrete.material.bumpScale = 0.032;
  const glass = batch('workshop glass', 1, { metalness: 0.56, roughness: 0.22 });
  const far = batch('port', 1, {}, false);
  const city = batch('distant structures', 1, {}, false);
  // Local x is along each facade, +z faces the skater.
  let ox = 0,
    oz = 0,
    c = 1,
    s = 0;
  function frame(x = 0, z = 0, a = 0) {
    ox = x;
    oz = z;
    c = cos(a);
    s = sin(a);
  }
  const world = (x, y, z) => V(ox + x * c + z * s, y, oz - x * s + z * c);
  const norm = V(0, 0, 0),
    scratch = V(0, 0, 0),
    col = new THREE.Color();
  function quad(m, tint, a, b, d, e, w = 1, h = 1, u = 0, v = 0, shade = 1) {
    const j = m.p.length / 3;
    m.p.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z, e.x, e.y, e.z);
    norm.subVectors(b, a).cross(scratch.subVectors(e, a)).normalize();
    col.set(tint);
    for (let k = 0; k < 4; k++) {
      const val = k < 2 ? shade : 1;
      m.n.push(norm.x, norm.y, norm.z);
      m.c.push(col.r * val, col.g * val, col.b * val);
    }
    m.uv.push(u, v, u + w, v, u + w, v + h, u, v + h);
    m.i.push(j, j + 1, j + 2, j, j + 2, j + 3);
  }
  function panel(m, tint, x, y, z, w, h, scale = m.span, shade = 1) {
    quad(
      m,
      tint,
      world(x - w / 2, y - h / 2, z),
      world(x + w / 2, y - h / 2, z),
      world(x + w / 2, y + h / 2, z),
      world(x - w / 2, y + h / 2, z),
      w / scale,
      h / scale,
      0,
      0,
      shade,
    );
  }
  function box(m, tint, x, y, z, w, h, d, shade = 1) {
    const x0 = x - w / 2,
      x1 = x + w / 2,
      y0 = y - h / 2,
      y1 = y + h / 2,
      z0 = z - d / 2,
      z1 = z + d / 2;
    const a = world(x0, y0, z1),
      b = world(x1, y0, z1),
      f = world(x0, y1, z1),
      g = world(x1, y1, z1);
    const j = world(x0, y0, z0),
      k = world(x1, y0, z0),
      l = world(x0, y1, z0),
      o = world(x1, y1, z0);
    w /= m.span;
    h /= m.span;
    d /= m.span;
    quad(m, tint, a, b, g, f, w, h, x0 / m.span, y0 / m.span, shade);
    quad(m, tint, k, j, l, o, w, h, x0 / m.span, y0 / m.span, shade);
    quad(m, tint, b, k, o, g, d, h, z0 / m.span, y0 / m.span, shade);
    quad(m, tint, j, a, f, l, d, h, z0 / m.span, y0 / m.span, shade);
    quad(m, tint, f, g, o, l, w, d, x0 / m.span, z0 / m.span);
    quad(m, tint, j, k, b, a, w, d, x0 / m.span, z0 / m.span);
  }
  function rod(m, tint, a, b, width, end = width, n = 6) {
    const start = world(...a),
      stop = world(...b),
      axis = stop.clone().sub(start);
    const length = axis.length();
    axis.normalize();
    const u = V(0, 0, 0)
      .crossVectors(axis, Math.abs(axis.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0))
      .normalize();
    const v = V(0, 0, 0).crossVectors(axis, u);
    let p, q;
    for (let i = 0; i <= n; i++) {
      const angle = (tau * i) / n;
      const dir = u.clone().multiplyScalar(cos(angle)).addScaledVector(v, sin(angle));
      const d = start.clone().addScaledVector(dir, width);
      const e = stop.clone().addScaledVector(dir, end);
      if (i)
        quad(
          m,
          tint,
          p,
          d,
          e,
          q,
          (tau * width) / (n * m.span),
          length / m.span,
          (i * tau * width) / (n * m.span),
        );
      p = d;
      q = e;
    }
  }
  function cable(m, tint, a, b, droop = 0.7, thickness = 0.013, steps = 10) {
    let p = a;
    for (let j = 1; j <= steps; j++) {
      const t = j / steps,
        q = a.map((v, k) => v * (1 - t) + b[k] * t);
      q[1] -= droop * 4 * t * (1 - t);
      rod(m, tint, p, q, thickness, thickness, 3);
      p = q;
    }
  }
  // Translucent contact patches at the foot of static objects.
  const ao = batch(
    'contact',
    1,
    {
      transparent: true,
      depthWrite: false,
      map: tile(96, 96, (g) => {
        const a = g.createRadialGradient(48, 48, 1, 48, 48, 48);
        a.addColorStop(0, 'rgba(12,11,10,.73)');
        a.addColorStop(0.45, 'rgba(19,14,8,.35)');
        a.addColorStop(1, 'rgba(23,15,5,0)');
        g.fillStyle = a;
        g.fillRect(0, 0, 96, 96);
      }),
    },
    false,
    true,
  );
  function contact(x, z, w, d, y = 0.003) {
    quad(
      ao,
      white,
      world(x - w / 2, y, z + d / 2),
      world(x + w / 2, y, z + d / 2),
      world(x + w / 2, y, z - d / 2),
      world(x - w / 2, y, z - d / 2),
    );
  }
  const net = batch('chain link', 0.95, {
    map: tile(512, 512, (g, w, h) => {
      // Overlapping strands, flanked by sky and ground reflections.
      for (let j = -16; j <= 16; j++) {
        for (const [ink, size, offset] of [
          ['#343431', 4, 0],
          ['#969892', 2, -1],
        ]) {
          g.strokeStyle = ink;
          g.lineWidth = size;
          g.beginPath();
          g.moveTo(0, j * 64 + offset);
          g.lineTo(w, j * 64 + h + offset);
          g.moveTo(0, j * 64 + offset);
          g.lineTo(w, j * 64 - h + offset);
          g.stroke();
        }
      }
    }),
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  function fence(x0, x1, z, height = 2.08) {
    const count = Math.ceil((x1 - x0) / 2.85),
      spacing = (x1 - x0) / count;
    for (let i = 0; i <= count; i++) {
      const x = x0 + i * spacing;
      rod(metal, 0x817f74, [x, 0, z], [x, height + 0.08, z], 0.037, 0.037, 8);
      rod(metal, 0xbbb7a5, [x, height + 0.03, z], [x, height + 0.09, z], 0.045, 0.016, 8);
      box(metal, 0x54564d, x, 0.025, z, 0.16, 0.05, 0.15);
      contact(x, z, 0.54, 0.53);
      if (i < count) {
        panel(net, white, x + spacing * 0.5, height * 0.5 + 0.027, z - 0.018, spacing, height - 0.075);
        if (i === 0 || i === count - 1)
          rod(metal, 0x9c9a91, [x, 0.12, z], [x + spacing, height - 0.04, z], 0.019);
      }
    }
    for (const y of [height, 0.08]) rod(metal, 0x98988e, [x0, y, z], [x1, y, z], 0.027, 0.027, 8);
  }
  // Painted warehouse letters. The chipped texture reveals masonry underneath.
  function word(text, aspect, ink, block = false) {
    return batch(
      text,
      1,
      {
        map: tile(1024, Math.round(1024 / aspect), (g, w, h) => {
          g.fillStyle = ink;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.font = '900 ' + h * 0.98 + 'px "Arial Black", Impact, sans-serif';
          g.translate(w / 2, h / 2);
          g.scale((0.98 * w) / g.measureText(text).width, 1.25);
          g.fillText(text, 0, h * 0.04);
          g.resetTransform();
          g.globalCompositeOperation = 'destination-out';
          for (let j = 0; j < w * h * 0.027; j++)
            g.fillRect(rand() * w, rand() * h, rand() ** 3 * 6, rand() * 3);
          if (block) {
            g.globalCompositeOperation = 'destination-over';
            g.fillStyle = block;
            g.fillRect(0, 0, w, h);
          }
        }),
        alphaTest: 0.45,
      },
      false,
    );
  }
  function sign(m, x, y, z, w, h, tint = white) {
    quad(
      m,
      tint,
      world(x - w * 0.5, y - h * 0.5, z),
      world(x + w * 0.5, y - h * 0.5, z),
      world(x + w * 0.5, y + h * 0.5, z),
      world(x - w * 0.5, y + h * 0.5, z),
    );
  }
  const pier = word('PIER 07', 3.25, '#e6dfbc'),
    freight = word('FREIGHT  /  TRANSFER', 7, '#253232');
  const striped = batch('warning stripes', 0.45, {
    map: tile(128, 128, (g) => {
      g.fillStyle = '#222626';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#e4a645';
      g.rotate(PI / 4);
      for (let i = -2; i < 4; i++) g.fillRect(i * 90.51, -160, 45.25, 320);
    }),
  });
  const caution = batch(
    'danger',
    1,
    {
      map: tile(512, 384, (g, w, h) => {
        g.fillStyle = '#e8e2c7';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ac3221';
        g.fillRect(10, 10, w - 20, 130);
        g.textAlign = 'center';
        g.fillStyle = '#f8eed7';
        g.font = '900 99px Arial';
        g.fillText('CAUTION', 256, 111, 452);
        g.fillStyle = '#2a2e2c';
        g.font = '900 72px Arial';
        g.fillText('DEEP WATER', 256, 224, 450);
        g.font = '900 60px Arial';
        g.fillText('NO DIVING', 256, 307);
        for (const x of [21, 491])
          for (const y of [21, 363]) {
            g.beginPath();
            g.arc(x, y, 6, 0, tau);
            g.fill();
          }
      }),
    },
    false,
  );
  // Quay coping, rails, granite curbs and sections of chain link.
  box(concrete, 0xaeaba2, 0, -0.95, -14.52, 56, 1.89, 1.2, 0.38);
  box(concrete, 0xdbd5ca, 0, -0.3, 22.4, 92, 0.595, 15, 0.57);
  for (const end of [-1, 1]) {
    box(concrete, 0xbbb8a8, 37 * end, -0.25, 0, 18, 0.497, 30, 0.66);
    frame(end * 26.48, 0, (-PI / 2) * end);
    fence(-14, 14, 0, 2.13);
    for (const x of [-10.75, -2, 6.4, 12]) {
      const h = x === 12 ? 0.36 : 0.46;
      box(concrete, 0xe1ddd2, x, h / 2, 0.78, 3.95, h, 0.72, 0.56);
      box(steel, 0xdddacc, x, h - 0.02, 1.154, 3.95, 0.045, 0.046);
      contact(x, 0.84, 6.2, 1.9);
    }
    frame();
  }
  for (let i = 0; i < 20; i++) {
    const x = -26.6 + 2.8 * i;
    box(concrete, 0xeee8db, x, 0.083, -14.02, 2.786, 0.166, 0.54, 0.63);
    contact(x, -14, 5, 0.95);
  }
  for (let i = -10; i <= 10; i++) {
    const x = i * 2.8,
      z = -14.08;
    box(steel, white, x, 0.204, z, 0.185, 0.085, 0.178);
    rod(metal, 0x546065, [x, 0.21, z], [x, 1.12, z], 0.042);
    if (i % 5 === 0) {
      box(steel, white, x, 0.742, z + 0.054, 0.562, 0.428, 0.041);
      sign(caution, x, 0.742, z + 0.076, 0.558, 0.42);
    }
    if (i !== 10)
      for (let k = 1; k < 9; k++) {
        const p = x + (k * 2.8) / 9;
        rod(metal, 0x57615e, [p, 0.32, z], [p, 1.14, z], 0.012, 0.012, 4);
      }
    if (i % 3 === 0) {
      rod(steel, white, [x, -1.95, -15.4], [x, 0.55, -15.4], 0.29, 0.244, 10);
      rod(metal, 0x5e554d, [x, 0.5, -15.4], [x, 0.58, -15.4], 0.27, 0.26, 10);
      rod(metal, 0x696259, [x, 0.58, -15.4], [x, 0.63, -15.4], 0.26, 0.003, 10);
    }
  }
  for (const y of [0.33, 1.135])
    rod(metal, 0x727977, [-28, y, -14.08], [28, y, -14.08], y > 0.6 ? 0.041 : 0.024);
  frame(0, 14.34, PI);
  fence(-26.48, 26.48, 0, 2.05);
  frame();
  // Pier furniture is outside the riding envelope. Scuffed wood, galvanized
  // fasteners and drips of rust are visible close to the guard rails.
  const faded = batch('scuffed pigments', 2.8, { map: oxide, roughness: 0.73, metalness: 0.12 });
  faded.material.color.setRGB(6.1, 7.9, 9.3);
  const timber = batch('worn cedar', 1.83, {
    map: tile(512, 256, (g, w, h) => {
      g.fillStyle = '#b3926d';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) {
        const x = rand() * w,
          y = rand() * h;
        g.globalAlpha = r(0.05, 0.4);
        g.strokeStyle = pick(['#503e2b', '#554839', '#ead4b2', '#975e42']);
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x + 34, y + r(-2, 3), x + 52, y + r(-3, 4), x + r(69, 306), y);
        g.stroke();
      }
    }),
    roughness: 0.79,
  });
  const serial = word('WL  0 7  /  1 8 3 4', 6.7, '#e3ddd1');
  const reflector = batch('reflectors', 1, { roughness: 0.41 });
  function cone(x, z, s = 1) {
    box(paint, 0x333532, x, 0.023 * s, z, 0.355 * s, 0.046 * s, 0.355 * s, 0.52);
    rod(faded, 0xd45624, [x, 0.043 * s, z], [x, 0.542 * s, z], 0.143 * s, 0.042 * s, 12);
    rod(reflector, 0xe3dfc8, [x, 0.267 * s, z], [x, 0.363 * s, z], 0.103 * s, 0.083 * s, 12);
    rod(faded, 0xf26625, [x, 0.54 * s, z], [x, 0.552 * s, z], 0.046 * s, 0.041 * s, 12);
    rod(steel, 0x413f37, [x, 0.552 * s, z], [x, 0.553 * s, z], 0.029 * s, 0.001, 10);
    contact(x, z, 0.76, 0.75);
  }
  function bench(x, z) {
    for (const end of [-1, 1]) {
      const a = x + end * 0.68;
      box(steel, white, a, 0.035, z, 0.115, 0.07, 0.54);
      box(metal, 0x434948, a, 0.231, z, 0.084, 0.38, 0.34, 0.42);
      box(metal, 0x55534e, a, 0.411, z, 0.081, 0.061, 0.53);
      rod(steel, white, [a, 0.18, z + 0.1], [a, 0.9, z + 0.34], 0.044, 0.034, 7);
      contact(a, z, 0.84, 1.26);
    }
    for (let j = 0; j < 4; j++) {
      const k = z - 0.175 + j * 0.123;
      box(timber, 0xc9c2b8, x, 0.472, k, 2.14, 0.066, 0.115, 0.57);
      for (const dx of [-0.68, 0.68])
        rod(metal, 0xb6b4a6, [x + dx, 0.504, k], [x + dx, 0.511, k], 0.011, 0.001);
    }
    for (let j = 0; j < 3; j++)
      box(timber, 0xc6bfad, x, 0.589 + j * 0.137, z + 0.17 + j * 0.043, 2.14, 0.118, 0.056, 0.74);
    contact(x, z, 3.4, 1.34);
  }
  function locker(x, z) {
    box(concrete, 0xa9a89c, x, 0.084, z, 1.17, 0.168, 0.62, 0.53);
    box(faded, 0xa4ada5, x, 0.83, z, 0.993, 1.34, 0.472, 0.61);
    box(faded, 0xbcc1ad, x, 1.48, z, 1.032, 0.048, 0.511);
    for (const side of [-1, 1]) {
      const k = x + side * 0.236;
      box(metal, 0x474c4b, k, 0.837, z + 0.236, 0.466, 1.2, 0.013, 0.54);
      box(faded, 0x9aa69d, k, 0.837, z + 0.245, 0.447, 1.174, 0.018, 0.74);
      box(metal, 0x30312d, x + side * 0.058, 0.87, z + 0.268, 0.024, 0.113, 0.03);
      for (let i = 0; i < 7; i++) box(metal, 0x444944, k, 0.38 + i * 0.028, z + 0.259, 0.302, 0.013, 0.022);
    }
    sign(serial, x + 0.24, 1.32, z + 0.261, 0.28, 0.052);
    box(paint, 0xc99731, x - 0.23, 1.16, z + 0.259, 0.123, 0.114, 0.01);
    contact(x, z, 2.63, 1.21);
  }
  function pallet(x, z, n) {
    for (let i = 0; i < n; i++) {
      const y = 0.166 * i;
      for (const dx of [-0.51, 0, 0.51]) box(timber, 0xbdb8a7, x + dx, y + 0.06, z, 0.1, 0.12, 1, 0.51);
      for (let j = 0; j < 6; j++)
        box(timber, 0xd7cbb2, x, y + 0.14, z - 0.425 + j * 0.164, 1.21, 0.04, 0.133, 0.65);
    }
    contact(x, z, 2.53, 1.8);
  }
  for (const [x, z] of [
    [-8, 13.64],
    [8.7, 13.61],
    [14.27, 13.7],
  ])
    bench(x, z);
  frame(0, 14.21, PI);
  for (const [x, z] of [
    [6.1, 0.7],
    [-22.13, 0.67],
  ])
    locker(x, z);
  for (const [x, z, n] of [
    [-15.6, -1.7, 4],
    [-14.17, -1.79, 2],
    [9, -1.07, 5],
    [10.31, -1.08, 2],
    [17.6, -1.13, 3],
  ])
    pallet(x, z, n);
  for (const [x, z] of [
    [4.9, 0.93],
    [-17, -1.32],
    [-17.35, -1.91],
    [7.9, -1.26],
  ])
    cone(x, z);
  frame(-26.54, 0, PI / 2);
  pallet(-8.1, -1.8, 6);
  pallet(-6.76, -1.68, 3);
  locker(-6.72, 0.55);
  locker(2.2, -1.64);
  cone(-5.73, 0.75);
  cone(1.63, 0.79);
  cone(2.09, 0.65, 0.81);
  frame(26.54, 0, -PI / 2);
  pallet(-8, -2.06, 3);
  pallet(5, -1.62, 4);
  cone(4.83, -1.03);
  cone(5.62, -1.03);
  frame();
  // Life rings, hanging line, steel mounting clips and reflective tape.
  for (const k of [-5, 5]) {
    const x = k * 2.8 + 1.4,
      z = -13.94;
    const center = [x, 0.711, z];
    const ringPoint = (a, rad, offset) => [x + cos(a) * rad, center[1] + sin(a) * rad, z + offset];
    for (let i = 0; i < 36; i++) {
      const a = (tau * i) / 36,
        b = (tau * (i + 1)) / 36;
      const tape = i % 9 === 4 || i % 9 === 5;
      rod(
        tape ? reflector : faded,
        tape ? 0xf3edda : 0xe96427,
        ringPoint(a, 0.294, 0),
        ringPoint(b, 0.294, 0),
        0.068,
        0.068,
        7,
      );
      rod(
        paint,
        0xe4dac0,
        ringPoint(a, 0.346 + 0.06 * (0.5 + 0.5 * cos(a * 4)), 0.028),
        ringPoint(b, 0.346 + 0.06 * (0.5 + 0.5 * cos(b * 4)), 0.028),
        0.009,
      );
    }
    for (const q of [-1, 1]) box(metal, 0x687069, x + q * 0.128, 1.02, -14.028, 0.056, 0.241, 0.09);
  }
  for (let i = -10; i <= 10; i++) {
    const x = 2.8 * i;
    for (let side of [-1, 1]) {
      rod(
        metal,
        0x737c76,
        [x + side * 0.069, 0.24, -14.033],
        [x + side * 0.069, 0.263, -14.033],
        0.017,
        0.017,
        6,
      );
      rod(metal, 0x92978a, [x, 0.29, -14.08], [x, 0.36, -14.08], 0.051, 0.051, 9);
    }
    if (i % 3 === 0) {
      for (let j = 0; j < 8; j++) {
        const y = 0.164 + j * 0.039;
        rod(timber, 0x998c72, [x, y, -15.4], [x, y + 0.037, -15.4], 0.284, 0.281, 11);
      }
      if (i < 9) cable(steel, white, [x, 0.27, -15.4], [x + 8.4, 0.27, -15.4], 0.75, 0.025, 16);
    }
  }
  for (const x of [-23.5, -4, 18, -19.6, 19.6]) {
    const z = Math.abs(x) === 19.6 ? -13.43 : 13.47;
    for (let i = 0; i < 3; i++) {
      const y = 1.25 + i * 0.085;
      rod(faded, pick([0xe4c479, 0x3b4243, 0xd9d4b6]), [x, y, z], [x, y + 0.056, z], 0.085, 0.085, 9);
    }
    box(steel, white, x, 0.91, z - Math.sign(z) * 0.067, 0.123, 0.33, 0.082);
    for (const q of [-1, 1])
      for (const p of [-1, 1])
        rod(
          metal,
          0x8c887e,
          [x + q * 0.122, 0.51, z + p * 0.122],
          [x + q * 0.122, 0.54, z + p * 0.122],
          0.021,
          0.019,
          6,
        );
  }
  // Elevated riveted water tank and fire stairs across the yard.
  frame(33.61, 9.32, -PI / 2);
  for (const q of [-1, 1])
    for (const p of [-1, 1]) {
      const x = q * 1.38,
        z = p * 1.38;
      rod(steel, white, [x, 9.54, z], [x * 0.77, 13.7, z * 0.77], 0.102, 0.089, 6);
      rod(steel, white, [x, 9.64, z], [-x * 0.77, 13.51, z * 0.77], 0.032, 0.032, 4);
      rod(steel, white, [x, 9.64, z], [x * 0.77, 13.51, -z * 0.77], 0.032, 0.032, 4);
    }
  rod(faded, 0x66594a, [0, 12.49, 0], [0, 13.68, 0], 0.16, 2.1, 24);
  rod(timber, 0xbbb3a2, [0, 13.65, 0], [0, 17.52, 0], 2.12, 2.086, 32);
  for (let j = 0; j <= 9; j++) {
    const y = 13.72 + j * 0.411;
    rod(steel, white, [0, y, 0], [0, y + 0.053, 0], 2.13, 2.13, 32);
  }
  rod(steel, white, [0, 17.45, 0], [0, 18.4, 0], 2.39, 0.002, 32);
  box(beacon, 0x8e2c1f, 0, 18.54, 0, 0.18, 0.28, 0.18);
  for (const q of [-1, 1]) rod(metal, 0x969388, [q * 0.26, 9.4, 2.3], [q * 0.26, 17.69, 2.3], 0.042);
  for (let y = 9.6; y < 17.61; y += 0.32) rod(metal, 0x828481, [-0.26, y, 2.3], [0.26, y, 2.3], 0.026);
  frame();
  // Warm dust and water vapor lit beneath the yard lights. The spill is
  // additive and softly attenuated, unlit when the lamps are off.
  const halo = batch(
    'salt air',
    1,
    {
      map: tile(128, 128, (g) => {
        const a = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        for (const [k, v] of [
          [0, 1],
          [0.035, 0.94],
          [0.09, 0.56],
          [0.19, 0.28],
          [0.42, 0.105],
          [0.72, 0.034],
          [1, 0],
        ]) {
          a.addColorStop(k, 'rgba(255,255,255,' + v + ')');
        }
        g.fillStyle = a;
        g.fillRect(0, 0, 128, 128);
      }),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      fog: false,
    },
    false,
    true,
  );
  const scatterer = batch(
    'floodlit mist',
    1,
    {
      map: tile(256, 256, (g, w, h) => {
        const buf = g.createImageData(w, h);
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const k = 4 * (i + j * w),
              y = j / h,
              d = (Math.abs(i / w - 0.5) * 2) / (0.2 + 0.8 * y);
            buf.data[k] = buf.data[k + 1] = buf.data[k + 2] = 255;
            buf.data[k + 3] = Math.pow(Math.max(0, 1 - d * d), 2.8) * Math.pow(1 - y, 2.1) * 220;
          }
        g.putImageData(buf, 0, 0);
      }),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      forceSinglePass: true,
      side: THREE.DoubleSide,
      fog: false,
    },
    false,
    true,
  );
  const haze = (m, x, y, z, w, h, color, reach = 0) => {
    quad(
      m,
      color,
      world(x - w * 0.5, y - h, z + reach),
      world(x + w * 0.5, y - h, z + reach),
      world(x + w * 0.5, y, z),
      world(x - w * 0.5, y, z),
    );
  };
  function pool(x, z, w, d, color) {
    quad(
      halo,
      color,
      world(x - w, 0.011, z + d),
      world(x + w, 0.011, z + d),
      world(x + w, 0.011, z - d),
      world(x - w, 0.011, z - d),
    );
  }
  function glow(x, y, z, w, c) {
    haze(halo, x, y + w * 0.5, z, w, w, c);
  }
  // Open housings and recessed parabolic reflectors, rather than a solid
  // rectangle at the top of a pole. Extra structure reads against the sky.
  for (const [x, z, h] of [
    [-41, 11.38, 16.2],
    [-45, 18.3, 13.1],
    [-43, -19, 12.46],
    [35, -13, 10.4],
  ]) {
    frame(x, z, (-Math.sign(x) * PI) / 2);
    rod(metal, 0x5c5c57, [0, -0.05, 0], [0, h, 0], 0.157, 0.071, 10);
    box(steel, white, 0, h - 0.35, 0, 3.1, 0.139, 0.19);
    box(steel, white, 0, h - 1.15, 0, 3.1, 0.139, 0.19);
    for (let j = 0; j < 4; j++) {
      const a = (j - 1.5) * 0.805;
      rod(steel, white, [a, h - 1.48, 0], [a, h + 0.05, 0], 0.053);
      rod(metal, 0x70695a, [0, h - 2.27, 0], [a, h - 0.47, 0], 0.039);
      for (const y of [h - 0.3, h - 1.11]) {
        const at = [a, y - 0.09, 0.36];
        rod(metal, 0x464937, [a, y + 0.074, -0.16], at, 0.146, 0.345, 12);
        rod(steel, white, at, [a, y - 0.105, 0.393], 0.352, 0.311, 12);
        rod(metal, 0xe6dec0, [a, y - 0.105, 0.393], [a, y - 0.068, 0.276], 0.31, 0.172, 12);
        rod(
          j % 2 === 0 ? lamps : fluorescent,
          0xc6bea7,
          [a, y - 0.068, 0.277],
          [a, y - 0.099, 0.365],
          0.167,
          0.002,
          12,
        );
        glow(a, y - 0.109, 0.462, 2.73, j % 2 === 0 ? 0xffcc80 : 0xc0e5ff);
      }
    }
    haze(scatterer, 0, h - 0.43, 0.47, 12, 14, 0xffe4ba, 7.9);
    glow(0, h - 0.77, 0.59, 11, 0xffdfa7);
    box(beacon, 0xab2c1c, 0, h + 0.19, 0, 0.145, 0.287, 0.145);
    frame();
  }
  halo.material.visible = scatterer.material.visible = false;
  function warehouse(count, H, banner) {
    const bay = 6.5,
      W = count * bay;
    // Rain gutters, rooftop safety rails and steel monitor roofs with
    // clerestory runs. All faces have thickness and a recessed soffit.
    for (let j = 0; j < count; j++) {
      const a = bay * (j + 0.5 - count / 2);
      const tall = j % 3 === 2 ? 0.87 : 1.91;
      box(faded, 0x676c6c, a, H + tall * 0.5, -4, bay - 0.064, tall, 5, 0.58);
      box(steel, white, a, H + tall, -3.82, bay, 0.13, 5.51, 0.49);
      for (let k = 0; k < 7; k++) {
        box(
          j === 1 && k > 2 ? lit : glass,
          0x899599,
          a - 2.7 + 0.897 * k,
          H + tall * 0.614,
          -1.46,
          0.788,
          tall * 0.52,
          0.098,
          0.54,
        );
      }
      for (const q of [-1, 1])
        rod(metal, 0x3d4241, [a + 3.21 * q, H, -1.02], [a + 3.21 * q, H + 1.1, -1.02], 0.039);
      for (const y of [H + 0.73, H + 1.09])
        rod(metal, 0x454944, [a - 3.25, y, -1.02], [a + 3.25, y, -1.02], 0.038);
    }
    for (const y of [1.21, H - 3.48, H - 0.61]) {
      box(steel, 0xafa99e, 0, y - 0.124, 0.208, W, 0.078, 0.232, 0.59);
    }
    // At each third bay a maintenance ladder and upper access platform.
    for (let j = 2; j < count; j += 3) {
      const a = bay * (j - count / 2) - 0.18;
      for (const side of [-1, 1]) {
        rod(metal, 0x4c4e4a, [a + side * 0.273, 1.78, 0.609], [a + side * 0.273, H + 0.69, 0.609], 0.04);
        for (let y = 2; y < H; y += 2)
          rod(steel, white, [a + side * 0.273, y, 0.081], [a + side * 0.273, y, 0.609], 0.033);
      }
      for (let y = 1.82; y < H + 0.69; y += 0.313)
        rod(metal, 0x7b7d76, [a - 0.28, y, 0.609], [a + 0.28, y, 0.609], 0.021);
      box(faded, 0x323632, a, H - 2.78, 0.612, 1.97, 0.114, 0.911, 0.51);
      for (let i = -1; i <= 1; i++)
        rod(steel, white, [a + i * 0.93, H - 2.78, 1.01], [a + i * 0.93, H - 1.84, 1.01], 0.035);
      for (let y of [H - 2.39, H - 1.84]) rod(steel, white, [a - 0.93, y, 1.01], [a + 0.93, y, 1.01], 0.039);
    }
    box(wall, white, 0, H * 0.5, -7, W, H, 14, 0.57);
    box(concrete, 0xc0b6a2, 0, 0.55, 0.035, W, 1.1, 0.13, 0.43);
    for (const [y, h, d] of [
      [H - 0.68, 0.13, 0.32],
      [H, 0.29, 0.45],
      [H - 3.53, 0.13, 0.36],
    ])
      box(concrete, 0xe3dccc, 0, y, 0.095, W + 0.13, h, d, 0.7);
    box(steel, white, 0, H + 0.157, 0, W + 0.29, 0.057, 0.677);
    for (let i = 0; i <= count; i++) {
      const x = bay * (i - count / 2);
      box(wall, 0xd8d6c9, x, H * 0.5, 0.13, 0.58, H, 0.31, 0.51);
      for (const y of [H, H - 3.52, 0.71]) box(concrete, 0xc9c2af, x, y, 0.15, 0.71, 0.209, 0.48, 0.67);
      if (i % 2 === 0) {
        const a = x + 0.37;
        rod(steel, white, [a, 0.24, 0.26], [a, H - 0.21, 0.26], 0.082);
        for (let y = 1; y < H - 0.5; y += 2.32)
          rod(metal, 0x54585a, [a, y, 0.26], [a, y + 0.045, 0.26], 0.092);
        rod(steel, white, [a, 0.28, 0.26], [a, 0.13, 0.46], 0.082);
      }
    }
    for (let i = 0; i < count; i++) {
      const x = bay * (i + 0.5 - count * 0.5);
      const name = (banner === 0 && i === 0) || (banner === 1 && i === 1);
      if (!name) {
        const w = 5.15,
          h = 2.22,
          y = H - 2.03;
        box(paint, 0x242b2b, x, y, 0.026, w + 0.17, h + 0.15, 0.063);
        box(concrete, 0xbfb6a6, x, y - h * 0.5 - 0.08, 0.114, w + 0.34, 0.13, 0.335);
        for (let j = 0; j < 8; j++)
          for (let k = 0; k < 4; k++) {
            const tone = pick([0x7d9294, 0x789092, 0x637375, 0x667c7d, 0x404d4f, 0x344149]);
            panel(
              ((i + j + banner) % 5 === 3 && k < 3) || (i === 3 && k === 1) ? lit : glass,
              tone,
              x + w * ((j + 0.5) / 8 - 0.5),
              y + h * ((k + 0.5) / 4 - 0.5),
              0.063,
              w / 8 - 0.034,
              h / 4 - 0.033,
              1,
              0.7,
            );
          }
      } else if (banner === 0) sign(pier, x, H - 2.075, 0.046, 5.28, 2);
      else sign(freight, x, H - 2.075, 0.048, 5.27, 1);
      const shut = pick([0x697771, 0x495c5b, 0x536566, 0x687779, 0x5c6766]);
      const h = H - 4.15;
      box(paint, 0x131b1a, x, h / 2, 0.095, 4.62, h, 0.19);
      box(faded, shut, x, h / 2, 0.14, 4.45, h - 0.1, 0.17, 0.45);
      // An inset door, safety stripe, wheel guides and registration plate.
      const inset = i % 3 === 0;
      if (inset) {
        const a = x - 1.25;
        box(steel, white, a, 1.19, 0.25, 1.17, 2.39, 0.072);
        box(faded, 0x44514d, a, 1.18, 0.29, 1.06, 2.27, 0.056, 0.57);
        box(glass, 0x94a4ab, a, 1.703, 0.32, 0.72, 0.53, 0.018);
        rod(metal, 0xa6a6a0, [a + 0.33, 1.1, 0.35], [a + 0.33, 0.91, 0.35], 0.023);
        sign(serial, a, 1.242, 0.334, 0.72, 0.119);
      }
      if (i % 2 === 1) {
        box(striped, white, x, 0.28, 0.253, 4.36, 0.16, 0.026, 0.56);
        for (let j = -1; j <= 1; j++) {
          const a = x + j * 1.29;
          box(steel, white, a, 1.8, 0.26, 1.12, 0.52, 0.064);
          box(i === 1 ? lit : glass, 0x647878, a, 1.8, 0.302, 1.02, 0.42, 0.025);
        }
      }
      box(paint, 0x242925, x + 1.68, h - 0.66, 0.25, 0.98, 0.47, 0.058);
      sign(serial, x + 1.68, h - 0.66, 0.286, 0.73, 0.13);
      for (let j = 0.17; j < h; j += 0.121) panel(paint, 0x2c3633, x, j, 0.231, 4.45, 0.019);
      for (const q of [-1, 1]) {
        box(steel, white, x + q * 2.35, h / 2, 0.155, 0.135, h, 0.2);
        const bx = x + q * 2.53;
        rod(paint, 0xc59232, [bx, 0.02, 0.87], [bx, 1, 0.87], 0.091, 0.086, 10);
        rod(paint, 0xdcb76c, [bx, 1, 0.87], [bx, 1.04, 0.87], 0.086, 0.001, 10);
        rod(paint, 0x343433, [bx, 0.72, 0.87], [bx, 0.84, 0.87], 0.098, 0.092, 10);
        contact(bx, 0.87, 0.59, 0.61, 0.002);
        contact(x + q * 1.3, 0.22, 4.9, 1.7, 0.002);
      }

      haze(scatterer, x, h - 0.027, 0.46, 5.06, h, 0xffb275, 1.21);
      pool(x, 1.34, 3.29, 2.1, 0xffb169);
      for (const q of [-1.36, 1.36]) glow(x + q, h - 0.081, 1.02, 2.67, 0xffd899);
      if (i === 2 || i === count - 1) {
        const p = x + 2.64;
        box(faded, 0x495258, p, 1.62, 0.344, 0.45, 0.708, 0.278, 0.57);
        for (let j = 0; j < 6; j++) box(steel, white, p, 1.53 + 0.067 * j, 0.495, 0.36, 0.028, 0.033);
        for (const k of [-0.12, 0, 0.12])
          rod(metal, 0xa1917a, [p + k, 0.08, 0.36], [p + k, 1.34, 0.36], 0.026);
      }
      // Shelter, lamps, fascia, diagonal stays.
      box(metal, 0x343b3d, x, h + 0.09, 0.76, 5.13, 0.129, 1.66);
      box(steel, white, x, h + 0.03, 1.54, 5.21, 0.129, 0.14);
      for (const q of [-1.98, 1.98]) {
        rod(metal, 0x535755, [x + q, h + 0.49, 0.07], [x + q, h + 0.1, 1.36], 0.022);
        box(fluorescent, 0xd0c7a5, x + q * 0.68, h - 0.011, 0.86, 0.71, 0.067, 0.17);
      }

      if ((i + banner) % 3 === 0) {
        for (let q = 0; q < 3; q++) {
          const y = H + 0.38 + q * 0.208;
          rod(steel, white, [x - 3.25, y, -0.6], [x + 3.25, y, -0.6], 0.076);
          for (const dir of [-1, 1])
            rod(steel, white, [x + dir * 3.25, H, -0.6], [x + dir * 3.25, y, -0.6], 0.079);
        }
      }
      if (i % 2 === 1) {
        box(paint, 0x9fa59e, x, H + 0.56, -1.38, 2.46, 1.42, 1.46, 0.71);
        for (let k = 0; k < 8; k++) box(paint, 0x333b40, x, H + 0.31 + k * 0.119, -0.643, 2, 0.051, 0.027);
      } else {
        rod(metal, 0x8e8e80, [x, H, -2.57], [x, H + 1.77, -2.57], 0.32, 0.32, 12);
        rod(metal, 0x929481, [x, H + 1.64, -2.57], [x, H + 1.9, -2.57], 0.51, 0.04, 12);
      }
    }
  }
  frame(31.4, 1, -PI / 2);
  warehouse(4, 9.56, 1);
  frame(7.8, 18.7, PI);
  warehouse(6, 8.76, 0);
  frame(-27, 28.5, PI);
  warehouse(4, 11.3, 0);
  frame();

  // Extra fascia for the loading dock, silhouette readable in the long view.
  const title = word('PIER 07', 4.68, '#ebe4cc', '#36474a');
  frame(31.4, 0, -PI / 2);
  box(steel, white, 0, 10.22, -0.11, 9.07, 2.22, 0.295);
  sign(title, 0, 10.22, 0.05, 8.81, 2.03);
  for (let i = -4; i <= 4; i += 2) rod(steel, white, [i, 11.14, -0.3], [i, 9.48, -2.58], 0.054);
  frame();
  function lamp({ at: [x, y, headZ], cool }) {
    const side = -Math.sign(headZ);
    const z = headZ - 1.33 * side;
    const foot = 0x565b56;
    for (const p of [-lampSpread, lampSpread]) {
      glow(x + p, y - 0.1, headZ + side * 0.21, 3.25, cool ? 0x76d6ff : 0xffc779);
      haze(scatterer, x + p, y - 0.03, headZ, 4.47, 7.12, cool ? 0x83d7ff : 0xffc783, side * 0.3);
    }
    box(concrete, 0xc8bca8, x, 0.22, z, 0.59, 0.44, 0.59, 0.53);
    box(steel, white, x, 0.475, z, 0.32, 0.08, 0.32);
    contact(x, z, 1.39, 1.35);
    rod(metal, foot, [x, 0.47, z], [x, 7.14, z], 0.082, 0.048, 10);
    for (const k of [-1, 1]) {
      rod(metal, foot, [x, 6.91, z], [x + 0.38 * k, 7.5, z + 0.62 * side], 0.048, 0.04);
      rod(
        metal,
        foot,
        [x + 0.38 * k, 7.5, z + 0.62 * side],
        [x + lampSpread * k, 7.61, z + 1.15 * side],
        0.04,
      );
      box(paint, 0x454c49, x + lampSpread * k, 7.59, z + 1.33 * side, 0.391, 0.155, 0.78);
      box(cool ? pierLED : lamps, 0xe5dfcf, x + lampSpread * k, y, headZ, 0.34, 0.077, 0.613);
    }
  }
  for (const post of pierLamps) lamp(post);

  // Utility poles, porcelain insulators and sagging service drops.
  for (const [x, z, angle] of [
    [-29.4, 3, PI / 2],
    [0, 20.4, 0],
  ]) {
    frame(x, z, angle);
    for (const i of [-1, 0, 1]) {
      const px = i * 16;
      rod(steel, 0xd1c4b3, [px, -0.12, 0], [px, 10.72, 0], 0.158, 0.101, 8);
      box(steel, white, px, 10.21, 0, 0.129, 0.16, 2.74);
      for (const q of [-1.07, -0.43, 0.43, 1.07]) {
        rod(metal, 0xd9e3df, [px, 10.31, q], [px, 10.53, q], 0.07, 0.056);
        if (i < 1) cable(paint, 0x242729, [px, 10.5, q], [px + 16, 10.5, q], 1.2 + 0.05 * q, 0.016);
      }
      if (i < 1) cable(paint, 0x2e2924, [px, 8.37, 0], [px + 16, 8.37, 0], 1.5, 0.028);
      if (!i) {
        rod(metal, 0x898f85, [px, 7.2, 0.38], [px, 8.11, 0.38], 0.275, 0.275, 12);
        rod(metal, 0x434a49, [px, 8.09, 0.38], [px, 8.23, 0.38], 0.304, 0.289, 12);
      }
    }
  }
  frame();

  // Box stacks on a working pier, cast iron portals and a pair of cranes.
  const patina = batch('freight paint', 4.3, { map: oxide, roughness: 0.66, metalness: 0.22 }, false);
  patina.material.color.setRGB(6.1, 7.9, 9.3);
  // Each intermodal car has a folded steel shell, end doors, latches and
  // individually painted ISO labels. The atlas keeps all four colorways in
  // the same draw call. Fine corrosion runs down from bolts and door edges.
  function saltAir(g, w, h) {
    for (let j = 0; j < 560; j++) {
      const x = rand() * w,
        y = rand() ** 3 * h,
        len = r(3, 67);
      const stain = g.createLinearGradient(x, y, x, y + len);
      stain.addColorStop(0, pick(['rgba(60,25,8,.53)', 'rgba(111,54,9,.42)', 'rgba(205,174,132,.32)']));
      stain.addColorStop(1, 'rgba(87,39,13,0)');
      g.fillStyle = stain;
      g.fillRect(x, y, r(0.4, 3.1), len);
    }
    for (let j = 0; j < 4300; j++) {
      g.fillStyle = pick(['rgba(50,31,22,.52)', 'rgba(50,32,19,.23)', 'rgba(221,203,178,.26)']);
      g.fillRect(rand() * w, rand() * h, r(0.4, 4.3), r(0.6, 2.1));
    }
    const edge = g.createLinearGradient(0, 0, 0, h);
    edge.addColorStop(0, 'rgba(22,19,16,.51)');
    edge.addColorStop(0.12, 'rgba(5,4,3,.03)');
    edge.addColorStop(0.72, 'rgba(10,8,5,0)');
    edge.addColorStop(1, 'rgba(11,9,6,.61)');
    g.fillStyle = edge;
    g.fillRect(0, 0, w, h);
  }
  const door = batch(
    'car doors',
    1,
    {
      map: tile(1024, 1024, (g) => {
        const colors = ['#a24e32', '#336275', '#c6beb2', '#b98831'];
        for (let i = 0; i < 4; i++) {
          g.save();
          g.translate((i % 2) * 512, Math.floor(i / 2) * 512);
          g.beginPath();
          g.rect(0, 0, 512, 512);
          g.clip();
          g.fillStyle = '#363533';
          g.fillRect(0, 0, 512, 512);
          for (let d = 0; d < 2; d++) {
            const x = 17 + 243 * d;
            g.fillStyle = colors[i];
            g.fillRect(x, 19, 233, 470);
            g.fillStyle = 'rgba(246,238,215,.26)';
            g.fillRect(x, 21, 5, 462);
            for (let j = 0; j < 5; j++) {
              const y = 30 + 91 * j;
              g.fillStyle = 'rgba(24,18,14,.65)';
              g.fillRect(x + 12, y, 209, 81);
              g.fillStyle = 'rgba(221,217,201,.34)';
              g.fillRect(x + 17, y + 6, 204, 75);
              g.fillStyle = colors[i];
              g.fillRect(x + 19, y + 8, 196, 65);
              g.fillStyle = 'rgba(5,2,1,.22)';
              g.fillRect(x + 19, y + 8, 196, 65);
            }
          }
          for (const x of [9, 454])
            for (const y of [49, 145, 240, 337, 429]) {
              g.fillStyle = '#353936';
              g.fillRect(x, y, 53, 18);
              g.fillStyle = '#958c7b';
              g.fillRect(x, y, 51, 12);
            }
          for (const x of [57, 209, 300, 452]) {
            g.fillStyle = '#262827';
            g.fillRect(x - 8, 9, 20, 483);
            g.fillStyle = '#858880';
            g.fillRect(x - 6, 11, 11, 477);
            g.fillStyle = '#d3ccae';
            g.fillRect(x - 4, 13, 4, 475);
            for (const y of [38, 136, 260, 375, 456]) {
              g.fillStyle = '#3b3932';
              g.fillRect(x - 13, y, 29, 21);
              g.fillStyle = '#b3a792';
              g.fillRect(x - 12, y + 4, 25, 8);
            }
            const shift = x === 209 || x === 452 ? -69 : 0;
            g.fillStyle = '#282d29';
            g.fillRect(x + shift, 340, 70, 16);
            g.fillStyle = '#d9ccae';
            g.fillRect(x + shift, 340, 70, 8);
          }
          g.fillStyle = i > 1 ? '#23231f' : '#f4eed2';
          g.font = '900 22px monospace';
          g.fillText(['WLU 291035', 'LTU 021736', 'KEU 156610', 'CTX 973113'][i], 313, 81, 129);
          g.font = 'bold 16px monospace';
          g.fillText('22G1   /   07', 317, 107, 118);
          g.font = 'bold 12px monospace';
          for (const [j, t] of ['MAX GROSS', 'TARE', 'NET', 'CU CAP'].entries())
            g.fillText(t, 319, 191 + j * 18);
          g.fillStyle = '#252622';
          g.fillRect(81, 164, 101, 62);
          g.fillStyle = '#e5bc44';
          g.fillRect(84, 167, 95, 56);
          g.fillStyle = '#252622';
          g.font = '900 18px Arial';
          g.fillText('CAUTION', 87, 190, 89);
          g.fillText('2.6m HIGH', 87, 211, 89);
          g.fillStyle = '#e3ded1';
          g.fillRect(78, 415, 54, 32);
          g.fillStyle = '#bdafa0';
          g.fillRect(141, 415, 28, 32);
          saltAir(g, 512, 512);
          g.restore();
        }
      }),
      roughness: 0.71,
      metalness: 0.12,
    },
    false,
  );
  const sides = batch(
    'cargo ribs',
    1,
    {
      map: tile(1024, 512, (g, w, h) => {
        g.fillStyle = '#efefeb';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 21; i++) {
          const x = i * 48 + 9;
          for (const [off, width, grey] of [
            [0, 7, '#858380'],
            [7, 21, '#d2d2c9'],
            [28, 5, '#ffffff'],
            [33, 10, '#d1cbc0'],
          ]) {
            g.fillStyle = grey;
            g.fillRect(x + off, 19, width, 469);
          }
        }
        for (const y of [15, 485]) {
          g.fillStyle = '#43433d';
          g.fillRect(0, y, w, 7);
        }
        saltAir(g, w, h);
      }),
      roughness: 0.64,
      metalness: 0.18,
    },
    false,
  );
  function loadingCar(a, y, b, style) {
    const tint = [0x995841, 0x386570, 0xc6bbb3, 0xa17732][style];
    box(patina, tint, a, y + 1.282, b - 3.04, 2.427, 2.559, 6.08, 0.51);
    quad(
      door,
      white,
      world(a - 1.207, y + 0.017, b + 0.011),
      world(a + 1.207, y + 0.017, b + 0.011),
      world(a + 1.207, y + 2.539, b + 0.011),
      world(a - 1.207, y + 2.539, b + 0.011),
      0.498,
      0.498,
      (style % 2) * 0.5 + 0.001,
      style < 2 ? 0.501 : 0.001,
    );
    for (const side of [-1, 1]) {
      box(far, 0x474139, a + side * 1.166, y + 1.278, b + 0.026, 0.054, 2.52, 0.082);
      for (const h of [0.08, 2.48])
        box(far, 0x534c41, a + side * 1.146, y + h, b + 0.082, 0.134, 0.125, 0.138);
      for (const k of [0.229, 0.917]) {
        const x = a + side * k;
        rod(far, 0xb9b598, [x, y + 0.066, b + 0.071], [x, y + 2.483, b + 0.071], 0.026, 0.026, 5);
        rod(
          far,
          0x978967,
          [x, y + 0.847, b + 0.091],
          [x + side * (k < 0.5 ? 0.253 : -0.29), y + 0.847, b + 0.091],
          0.03,
          0.03,
          5,
        );
      }
      const x = a + side * 1.218;
      const section = side === 1 ? [0, 1] : [1, 0];
      const left = b - section[0] * 6.078,
        right = b - section[1] * 6.078;
      quad(
        sides,
        tint,
        world(x, y + 0.001, left),
        world(x, y + 0.001, right),
        world(x, y + 2.551, right),
        world(x, y + 2.551, left),
        1,
        1,
        0,
        0,
        0.53,
      );
    }
    if (y === 0) contact(a, b, 3.95, 2.59, 0.013);
  }
  const shipping = [0xaa6044, 0x66818c, 0x6c8986, 0x974837, 0xbab1a1, 0x536571, 0xb69253];
  const line = word('W  /  L', 3.22, '#e3dbc0');
  function container(x, y, z, detailed) {
    const tint = pick(shipping),
      w = 6.08,
      h = 2.56;
    box(patina, tint, x, y + h / 2, z, w, h, 2.39, 0.44);
    quad(
      sides,
      tint,
      world(x - w / 2, y, z + 1.208),
      world(x + w / 2, y, z + 1.208),
      world(x + w / 2, y + h, z + 1.208),
      world(x - w / 2, y + h, z + 1.208),
      1,
      1,
      0,
      0,
      0.65,
    );
    if (!detailed) return;
    if (y === 0) contact(x, z + 1.22, 10.21, 3.8, 0.011);
    box(far, 0x55534f, x, y + 0.11, z, w - 0.045, 0.095, 2.421);
    box(far, tint, x, y + 2.46, z, w, 0.085, 2.465);
    for (const q of [-1, 1]) {
      for (const f of [-0.82, -0.25, 0.25, 0.82])
        rod(far, 0x86847b, [x + q * 3.06, y + 0.09, z + f], [x + q * 3.06, y + 2.46, z + f], 0.023);
      box(far, 0x54514c, x + q * 2.97, y + 1.28, z + 1.226, 0.09, 2.54, 0.084);
      box(far, 0x292b2b, x + q * 2.97, y + 2.441, z + 1.269, 0.06, 0.11, 0.015);
    }
    sign(serial, x + 2.18, y + 2.16, z + 1.246, 1.12, 0.18);
    if (y > 0.1) sign(line, x - 0.46, y + 1.47, z + 1.244, 3.3, 0.89);
  }
  frame(-35, 0, PI / 2);
  container(-11.87, 0, -1.62, true);
  container(-11.87, 2.575, -1.62, true);
  container(11.89, 0, -1.13, true);
  for (const [i, depth, stack] of [
    [-3, -1.1, [1, 0, 2]],
    [-2, -1.2, [2, 1]],
    [-1, 0.12, [0]],
    [0, -0.7, [3, 0]],
    [1, -0.55, [1]],
    [2, -0.02, [0, 2, 1]],
    [3, -0.015, [2, 3]],
  ]) {
    stack.forEach((style, j) => loadingCar(i * 2.503, j * 2.567, depth, style));
  }
  frame();
  box(far, 0x827f72, -58, -1.41, 3, 49, 2.79, 50, 0.22);
  box(far, 0x717876, -51, -1.24, 39, 82, 2.46, 40, 0.36);
  box(concrete, 0xbfb5ad, -28.2, -0.31, 21, 38, 0.61, 12, 0.47);
  // Keep the distant skyline visible through gaps in the fence.
  for (const side of [-1, 1]) {
    frame(side * 47, 38, (-PI / 2) * side);
    for (let j = -3; j <= 3; j++) {
      const height = 7.1 + 3.1 * sin(j * 27.2);
      const cx = 7.1 * j,
        y = height * 0.76;
      box(patina, 0x8d9392, cx, height * 0.5, -7, 7, height, 19, 0.31);
      box(far, 0x495053, cx, height - 0.18, -7, 7.21, 0.28, 19.22);
      box(patina, 0x7a8282, cx, height, -7, 7.35, 0.17, 19.36);
      box(far, 0x454b49, cx, y, 2.56, 6.55, 0.83, 0.1);
      for (let k = -2; k <= 2; k++)
        box((k + j) % 4 === 0 ? lit : glass, 0x869799, cx + k * 1.26, y, 2.624, 1.15, 0.62, 0.034);
      if (Math.abs(j) === 3) {
        const xx = cx + Math.sign(j) * 3.54;
        box(far, 0x404346, xx, y, -7, 0.12, 0.85, 18.48);
        for (let k = -5; k <= 5; k++)
          box(
            (k + j) % 6 === 0 ? lit : glass,
            0x768587,
            xx + Math.sign(j) * 0.075,
            y,
            -7 + 1.62 * k,
            0.057,
            0.63,
            1.51,
          );
      }
    }
  }
  frame(-63, -6, PI / 2);
  for (let j = 0; j < 3; j++) {
    for (let i = -1; i <= 2; i++) {
      const n = pick([1, 2, 3, 4]);
      for (let k = 0; k < n; k++) container(6.21 * i, k * 2.58, -j * 2.63, false);
    }
  }
  frame();

  const port = word('WESTLINE', 5.64, '#324046');
  function crane(x, z, a, scale) {
    frame(x, z, a);
    const red = 0xbf5734,
      rust = 0x9f3f26,
      cableTone = 0x494342;
    const p = (x, y, z) => [x * scale, y * scale, z * scale];

    const girder = (a, b, r, t = red) => {
      rod(r > 0.12 ? patina : far, t, p(...a), p(...b), r * scale, r * scale, 4);
      if (r > 0.56)
        for (const v of [0.17, 0.62, 0.94]) {
          const a1 = a.map((e, i) => e * (1 - v) + b[i] * v),
            a2 = a.map((e, i) => e * (1 - v - 0.012) + b[i] * (v + 0.012));
          rod(far, rust, p(...a1), p(...a2), r * 1.078 * scale, r * 1.078 * scale, 4);
        }
    };
    const block = (t, x, y, z, w, h, d) => box(far, t, ...p(x, y, z), w * scale, h * scale, d * scale, 0.78);
    for (const i of [-1, 1]) {
      const v = i * 3.84;
      for (const j of [-1, 1]) {
        block(rust, j * 8, 1.09, v, 3.65, 2.11, 1.55);
        girder([j * 8.17, 1.1, v], [j * 5.21, 20.21, v * 0.78], 1.07);
        girder([j * 7, 10, v * 0.88], [0, 20, v * 0.78], 0.44, rust);
        girder([j * 8, 2.1, v], [j * 8, 2.1, -v], 0.58);
        girder([j * 7, 10, v * 0.88], [j * 7, 10, -v * 0.88], 0.48);
        girder([j * 6.86, 12, v * 0.88], [j * 5.38, 19, -v * 0.72], 0.41);
      }
      girder([-7, 10, v * 0.88], [7, 10, v * 0.88], 0.486);
      girder([-5.21, 20, v * 0.78], [1.77, 33, v * 0.73], 0.87);
      girder([5.21, 20, v * 0.78], [1.77, 33, v * 0.73], 0.82);
      girder([-14.3, 20, v * 0.78], [35, 20, v * 0.78], 0.62);
      girder([-14.3, 21.87, v * 0.78], [35, 21.87, v * 0.78], 0.361);
      for (let j = 0; j < 20; j++) {
        const k = -14 + 2.45 * j;
        girder([k, j % 2 ? 20 : 21.87, v * 0.78], [k + 2.45, j % 2 ? 21.87 : 20, v * 0.78], 0.137);
      }
      girder([35, 20, v * 0.78], [35, 21.87, v * 0.78], 0.19);
      girder([-14.3, 22.98, v * 0.78], [35, 22.98, v * 0.78], 0.044);
      for (let k = -14; k <= 35; k += 2.45) girder([k, 21.87, v * 0.78], [k, 22.98, v * 0.78], 0.049);
      girder([5.8, 10, v * 0.92], [5.8, 20, v * 0.92], 0.102, rust);
      girder([6.44, 10, v * 0.92], [6.44, 20, v * 0.92], 0.102, rust);
      for (let k = 10; k < 20; k += 0.42) girder([5.8, k, v * 0.92], [6.44, k, v * 0.92], 0.063, rust);
      for (const q of [-14, -12, 16, 24, 34])
        girder([1.77, 32.86, v * 0.73], [q, 21.8, v * 0.78], 0.068, cableTone);
    }
    for (let k = -14; k < 35; k += 4.9) girder([k, 20, 3.08], [k, 20, -3.08], 0.21, rust);

    // Maintenance walkways, folded plate stiffeners and hoist cable reels.
    for (const i of [-1, 1]) {
      for (const x of [-12, -5, 1, 14, 24, 34]) {
        block(rust, x, 20.13, i * 3, 0.4, 1.23, 0.97);
        block(0x52392a, x, 20.05, i * 3.51, 0.18, 0.35, 0.05);
      }
      for (const x of [-13, -6, 1, 7, 15, 24, 34]) {
        box(lamps, 0xffddac, ...p(x, 19.52, i * 3.39), 0.28 * scale, 0.18 * scale, 0.23 * scale);
      }
      for (let j = 0; j < 13; j++) {
        const h = 1.56 + j * 0.69;
        const k = -8.22 + h * 0.15;
        girder([k, h, i * 4.26], [k + 0.66, h, i * 4.26], 0.057, rust);
      }
      girder([-7.98, 1.56, i * 4.26], [-6.66, 10, i * 4.26], 0.084, rust);
      girder([-7.32, 1.56, i * 4.26], [-6, 10, i * 4.26], 0.084, rust);
      girder([-6.51, 10.66, i * 3.51], [6.51, 10.66, i * 3.51], 0.051, rust);
      girder([-6.51, 11.33, i * 3.51], [6.51, 11.33, i * 3.51], 0.051, rust);
      for (let j = -6; j <= 6; j += 1.5) girder([j, 10, i * 3.51], [j, 11.33, i * 3.51], 0.048, rust);
      for (const x of [-12.53, -10.18, -7.8, -5.46]) block(0x4f4140, x, 21.95, i * 3.38, 0.23, 4.42, 0.18);
      for (const x of [-13.39, -10.81, -8.61, -6.17]) {
        for (const h of [22.18, 22.38]) block(0x413838, x, h, i * 3.13, 1.17, 0.109, 0.09);
      }
      girder([34.84, 20, i * 3.09], [34.84, 23.16, i * 3.09], 0.14, rust);
      box(beacon, 0xd95326, ...p(34.84, 23.27, i * 3.09), 0.22 * scale, 0.25 * scale, 0.19 * scale);
      rod(steel, white, p(1.77, 33.5, i * 2.58), p(1.77, 35.61, i * 2.58), 0.075, 0.04, 6);
      box(beacon, 0xbc4836, ...p(1.77, 35.66, i * 2.58), 0.28 * scale, 0.27 * scale, 0.28 * scale);
    }
    for (const x of [-6.38, -2.61, 10.81, 19.28]) {
      rod(steel, white, p(x, 20.34, -3.25), p(x, 20.34, 3.25), 0.34 * scale, 0.34 * scale, 8);
    }
    // Side flanges on built-up tapered legs. Steel battens separate the
    // lit lip, deep red web and dark back plate of the girders.
    for (const j of [-1, 1]) {
      for (const [xa, ya, xb, yb, za, zb, radius] of [
        [8.17 * j, 1.1, 5.21 * j, 20.21, 3.84, 3, 1.07],
        [5.21 * j, 20, 1.77, 33, 3, 2.81, 0.843],
      ]) {
        for (const side of [-1, 1]) {
          const off = radius * side * 0.63;
          girder(
            [xa + off, ya, za + 0.431],
            [xb + off, yb, zb + 0.431],
            0.122,
            side < 0 ? 0x692d23 : 0xe26a41,
          );
        }
        for (let m = 1; m < 10; m++) {
          const u = m / 10,
            x1 = xa * (1 - u) + xb * u,
            y1 = ya * (1 - u) + yb * u,
            z1 = za * (1 - u) + zb * u;
          girder([x1 - 0.59 * radius, y1, z1 + 0.51], [x1 + 0.59 * radius, y1, z1 + 0.51], 0.088, 0x743023);
        }
      }
      // Trussed maintenance landing, access ladder and beam reinforcement.
      block(0x6f3827, j * 5.63, 18.1, 3.11, 3.29, 0.24, 2.03);
      for (let i = -1; i <= 1; i++)
        girder([j * 5.63 + i * 1.54, 18, 4], [j * 5.63 + i * 1.54, 19.2, 4], 0.067);
      girder([j * 5.63 - 1.56, 19.16, 4], [j * 5.63 + 1.56, 19.16, 4], 0.061);
      girder([j * 5.63 - 1.56, 18.54, 4], [j * 5.63 + 1.56, 18.54, 4], 0.052);
      if (j === 1)
        for (let i = 0; i <= 6; i++) {
          const x1 = 6 + i * 4.6;
          girder([x1, 20, 3.04], [x1 + 1.72, 21.86, -3.04], 0.138, 0x6e2d23);
          girder([x1, 20, -3.04], [x1 + 1.72, 21.86, 3.04], 0.138, 0x582718);
        }
    }
    // Hanging insulated festoon loops beneath the main trolley track.
    for (let j = 0; j < 13; j++) {
      const x1 = -6.9 + j * 1.81;
      cable(
        far,
        0x302822,
        p(x1, 19.59, 3.21),
        p(x1 + 1.81, 19.59, 3.21),
        (0.72 + 0.13 * sin(j)) * scale,
        0.033,
        5,
      );
    }
    for (const q of [1.23, 11.12, 21.46, 31.61]) {
      haze(scatterer, q * scale, 19.4 * scale, 3.54 * scale, 7.46 * scale, 11.9 * scale, 0xffcf94, 1.2);
      glow(q * scale, 19.46 * scale, 3.57 * scale, 3.61, 0xffcf7a);
    }
    // Weather screens and a wheeled inspection gantry behind the cabin.
    for (const i of [-1, 1]) {
      rod(steel, white, p(20.19, 20.91, i * 2.64), p(20.19, 20.91, i * 3.54), 0.42 * scale, 0.42 * scale);
      block(0x343940, 20.16, 20.84, i * 3.29, 1.56, 0.794, 0.41);
      for (const j of [-1, 1]) block(0x76554b, 18 + j * 1.44, 19.82, i * 3.26, 0.285, 1.77, 0.27);
    }
    for (const x1 of [-14.03, -4.02]) {
      block(0x433f39, x1, 23.79, 3.143, 0.171, 3.72, 0.285);
      for (let i = 0; i < 4; i++)
        block(0x747a76, x1 + 0.61 * (x1 < -10 ? 1 : -1), 25.14 - i * 0.13, 3.143, 0.81, 0.066, 0.205);
    }
    block(red, 1.77, 33, 0, 1.21, 1.16, 6.48);
    block(0xafa897, -9, 23.75, 0, 10, 3.86, 6.14);
    if (scale < 0.8) sign(port, ...p(-9, 24, 3.1), 7.2 * scale, 1.54 * scale);
    block(0x525d59, -9, 25.73, 0, 10.6, 0.22, 6.57);
    for (const q of [-1, 1]) block(0x9f9b94, -9 + q * 2.35, 26.28, 0, 2, 0.95, 3.54);
    for (let j = 0; j < 5; j++) block(0x49524d, -12.4 + j * 1.71, 22.91, 3.11, 1.57, 0.28, 0.08);
    block(rust, -8, 20, 0, 13, 1.48, 6.83);
    block(0xb1b4aa, 7, 18.76, 2.38, 2.62, 2.53, 2.38);
    block(0x414d4d, 7.33, 19, 2.49, 2.1, 1.35, 2.34);
    block(cableTone, 18, 19.49, 0, 3, 0.87, 6.46);
    for (const q of [-1, 1])
      for (const i of [-1, 1]) girder([18 + q, 19, i * 2.76], [18 + q, 11.39, i * 2.76], 0.044, cableTone);
    block(0xdf9c38, 18, 11.28, 0, 2.85, 0.87, 6.39);
    box(striped, white, ...p(18, 11.32, 3.23), 3 * scale, 0.47 * scale, 0.09 * scale);
    frame();
  }
  crane(-52, -8, PI / 2, 0.75);
  crane(-75, 11.5, PI / 2, 0.76);
  // Purpose-built glass, precast, brick and aluminum window patterns. Day and
  // night maps share the same blind heights, light fixtures and spandrel grid.
  function facade(style) {
    const cols = [16, 10, 14, 9][style],
      rows = 9;
    const cw = 512 / cols,
      ch = 512 / rows;
    const frames = Array.from({ length: cols * rows }, (_, k) => ({
      bright: r(0.27, 0.85),
      blind: r(0.08, 0.78),
      lit: rand() < (Math.floor(k / cols) % 4 === 0 ? 0.52 : 0.17),
      hue: pick(['#ffd191', '#ffdc99', '#aad1ef', '#e8f8f2', '#ffe3c8']),
    }));
    function draw(g, night) {
      const base = ['#4c6067', '#7f766b', '#465059', '#78645a'][style];
      g.fillStyle = night ? '#000' : base;
      g.fillRect(0, 0, 512, 512);
      frames.forEach((p, i) => {
        const x = (i % cols) * cw,
          y = Math.floor(i / cols) * ch;
        const padX = [0.95, 5.4, 0.69, 6.38][style],
          padY = [1.2, 7.88, 6.7, 8.5][style];
        if (night && !p.lit) return;
        g.globalAlpha = p.bright;
        g.fillStyle = night ? p.hue : style === 3 ? '#3f4b4e' : '#91a3aa';
        g.fillRect(x + padX, y + padY, cw - 2 * padX, ch - 2 * padY);
        g.globalAlpha = 1;
        g.fillStyle = night ? 'rgba(6,9,13,.84)' : 'rgba(26,28,29,.47)';
        g.fillRect(x + padX, y + padY, cw - 2 * padX, (ch - 2 * padY) * p.blind);
        g.fillRect(x + cw * 0.47, y + padY, 1.6, ch - padY * 2);
        if (!night) {
          g.fillStyle = 'rgba(218,213,194,.26)';
          g.fillRect(x, y + ch - 2, cw, 1.75);
          g.fillRect(x, y, 1.5, ch);
          g.fillStyle = 'rgba(10,13,13,.52)';
          g.fillRect(x, y, cw, 3.5);
        }
      });
    }
    const m = nightSurface('skyline ' + style, 0xfff6e3, 2.55, {
      map: tile(512, 512, (g) => draw(g, false)),
      emissiveMap: tile(512, 512, (g) => draw(g, true)),
      roughness: [0.21, 0.48, 0.31, 0.66][style],
      metalness: [0.58, 0.3, 0.5, 0.16][style],
    });
    m.span = 18.7;
    return m;
  }
  const facades = [0, 1, 2, 3].map(facade);
  // Window tint and reflections follow story height, so neighboring towers
  // catch different parts of the sky. Reduce the horizon haze on upper floors.
  for (const { material } of facades) {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 cityPos;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n cityPos=position;');
      shader.fragmentShader =
        'varying vec3 cityPos;\n' +
        shader.fragmentShader
          .replace(
            '#include <opaque_fragment>',
            `
           float story=smoothstep(2.,34.,cityPos.y);
           float blinds=fract(sin(dot(floor(cityPos.xy*vec2(.91,.53)),vec2(27.12,39.58)))*827.15);
           outgoingLight*=mix(vec3(.52,.63,.72),vec3(1.2,1.36,1.56),story)*(.78+.46*blinds);
           outgoingLight+=story*blinds*blinds*vec3(.06,.083,.105)*(1.-.67*min(1.,length(totalEmissiveRadiance)));
           #include <opaque_fragment>
        `,
          )
          .replace(
            '#include <fog_fragment>',
            `
          #ifdef USE_FOG
          float haze=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth*(.71-.38*story));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,haze);
          #endif
        `,
          );
    };
  }
  const reflection = [];
  box(city, 0x695f50, 0, -0.14, -131, 460, 3.04, 32, 0.28);
  for (let j = 0; j < 3; j++) {
    let x = -178 + r(-10, 6);
    while (x < 179) {
      const style = j === 0 ? pick([1, 3, 3, 2]) : pick([0, 1, 2, 3, 0]);
      const w = r(5, 14),
        d = r(8, 13);
      const y =
        j === 0 ? r(3.5, 8) : r(7, 16) + (j === 2 ? r(13, 35) : r(0, 15)) * Math.exp(-((x - 28) ** 2 / 2200));
      const z = -122 - 16 * j;
      const mat = facades[style];
      const tint = pick([0xb7bfc1, 0xad9b83, 0x9caeb4, 0x7e8d96, 0x747677, 0x6c7171]);
      const tone = pick([0xa9a5a0, 0xd8caba, 0xc6c8be, 0x9bb6c1]);
      box(mat, tone, x, y / 2, z, w, y, d, 0.48);
      box(city, tint, x, y - 0.14, z, w + 0.16, 0.34, d + 0.16);
      if (y > 10) {
        const strips = style === 0 ? 4 : 2;
        for (let k = 0; k <= strips; k++) {
          box(city, tint, x + w * (k / strips - 0.5), y / 2, z + d / 2, 0.154, y, 0.196, 0.42);
        }
        box(city, tint, x + w * 0.16, y + 0.68, z - 0.7, w * 0.45, 1.36, d * 0.47);
        if (style === 2) {
          box(mat, 0x93a9b5, x - w * 0.19, y * 0.54, z, w * 0.32, y * 1.14, d + 1.31, 0.36);
          for (let k = 1; k < 4; k++) box(city, tint, x, (y * k) / 4, z, w + 0.14, 0.3, d + 0.21);
        }
        if (rand() < 0.33) {
          rod(city, tint, [x, y + 0.2, z], [x, y + 6, z], 0.12, 0.046);
          box(beacon, 0xa63a24, x, y + 6, z, 0.226, 0.24, 0.216);
        }
      }
      reflection.push([x, w, y, tint]);
      x += w + r(0.18, 3.7);
    }
  }
  // Asymmetric landmark silhouettes above the roofline.
  for (const [x, h, w, j] of [
    [15, 48, 13, 2],
    [34, 56, 8, 0],
    [68, 40, 9, 1],
    [-30, 37, 7, 0],
  ]) {
    const z = -163;
    box(facades[j], 0xabbdc3, x, h * 0.5, z, w, h, 11, 0.37);
    box(facades[2], 0xbfc6bf, x - w * 0.36, h * 0.42, z, w * 0.45, h * 0.84, 15, 0.42);
    box(city, 0x8a908c, x, h + 0.3, z, w + 0.11, 0.67, 11.2);
    for (let i = 0; i < 5; i++)
      box(city, 0x798287, x + w * (i * 0.25 - 0.5), h * 0.5, z + 5.59, 0.2, h, 0.21, 0.57);
    if (j === 0) {
      rod(city, 0x525d5a, [x, h, z], [x, h + 9, z], 0.2, 0.041);
      box(beacon, 0xd6402b, x, h + 9, z, 0.27, 0.27, 0.27);
    }
  }
  // A tidal quay with a row of transit sheds in front of the high-rises.
  // Their shadowed overhangs, pilings and pipe bundles catch the evening light.
  for (let i = -12; i <= 13; i++) {
    const x = i * 12.7,
      z = -112.45;
    box(patina, 0x425256, x, 1.35, z, 12.3, 0.23, 2.96, 0.27);
    for (const dx of [-4.85, -1.61, 1.61, 4.85]) {
      rod(patina, 0x3e4644, [x + dx, -1.67, z + 0.81], [x + dx, 1.42, z + 0.81], 0.35, 0.29, 6);
      rod(patina, 0x736350, [x + dx, 0.47, z + 0.81], [x + dx, 0.68, z + 0.81], 0.37, 0.37, 6);
    }
    if (i % 3 === 1 || i % 3 === -1) continue;
    box(far, 0x6e7065, x, 1.97, z - 1.02, 12.7, 3.45, 1.33, 0.46);
    box(patina, 0x424747, x, 3.78, z - 0.36, 12.84, 0.31, 3.32);
    for (const dx of [-4, -1.42, 1.42, 4]) {
      box(steel, white, x + dx, 2.51, z, 2.48, 1.81, 0.7, 0.29);
      box(i % 2 === 0 ? lit : glass, 0x93a4af, x + dx, 2.77, z + 0.41, 2.17, 0.66, 0.157);
      box(city, 0x333f40, x + dx, 2.77, z + 0.51, 0.086, 0.7, 0.06);
    }
    glow(x, 3.69, z + 1.56, 6.7, 0xf6bd7f);
  }
  for (const [x, size] of [
    [-26, 1],
    [45, 0.81],
    [94, 1.07],
  ]) {
    const z = -122.4;
    for (const dx of [-4, 0, 4]) {
      const h = (12.62 + 0.45 * dx) * size;
      rod(patina, 0xbbad98, [x + dx, 0, z], [x + dx, h, z], 1.89, 1.89, 16);
      rod(patina, 0x716c5a, [x + dx, h, z], [x + dx, h + 1.45, z], 1.99, 0.46, 16);
      rod(city, 0x585a59, [x + dx, h + 1.29, z], [x + dx, h + 2.09, z], 0.36, 0.39, 10);
      for (let k = 1; k < 5; k++)
        rod(far, 0x464a48, [x + dx, (k * h) / 5, z], [x + dx, (k * h) / 5 + 0.119, z], 1.92, 1.92, 16);
    }
    box(patina, 0x394043, x, 16.63 * size, z, 14.12, 0.568, 1.07);
    for (const q of [-1, 1])
      rod(city, 0x605e54, [x + q * 6.11, 0, z], [x + q * 6.11, 16.62 * size, z], 0.179, 0.128);
  }
  // Crown antennae, sloping shoulder and service floors.
  for (const [x, height, w, j] of [
    [15, 48, 13, 2],
    [34, 56, 8, 0],
    [68, 40, 9, 1],
    [-30, 37, 7, 0],
  ]) {
    const z = -163;
    const steps = x === 34 ? 3 : x === 15 ? 1 : x === 68 ? 0 : 2;
    for (let i = 1; i <= steps; i++) {
      box(
        facades[j],
        0x8fa0a9,
        x + w * 0.03 * i,
        height + i * 2.66 - 1.13,
        z,
        w * (1 - i * 0.193),
        2.87,
        11 - i * 1.6,
        0.49,
      );
      box(
        city,
        0x4c5350,
        x + w * 0.03 * i,
        height + i * 2.66 + 0.38,
        z,
        w * (1 - i * 0.193) + 0.17,
        0.37,
        11.21 - i * 1.6,
      );
    }
    if (x === 34) {
      rod(city, 0x656f6f, [x, height + 8.9, z], [x, height + 15, z], 0.147, 0.025);
      box(beacon, 0xad3924, x, height + 15, z, 0.184, 0.24, 0.184);
    }
    for (let k = 1; k < height * 0.52; k++) {
      const dy = k * 1.91;
      box(city, 0x455256, x, dy, z + 5.52, w, 0.21, 0.12, 0.5);
      if (k % 4 === 0) box(lit, 0xbac5c1, x + w * 0.48, dy, z + 5.81, 0.176, 1.31, 0.11);
    }
  }
  // Low trestle over the mouth of the channel and a row of service lights.
  frame(-103, -79, 0.49);
  // Stone footings, pier caps, lattice beams, web stiffeners and lower service
  // galleries break up the long, sunlit silhouette of the railway trestle.
  const granite = batch('salt stained pier', 3.56, { map: concrete.material.map, roughness: 0.97 }, false);
  box(patina, 0x354247, 0, 5.63, 0, 158, 0.8, 6.4, 0.39);
  for (const q of [-1, 1]) {
    box(granite, 0xb4ada1, q * 81, 2.06, 0, 28, 7.16, 8.53, 0.29);
    box(granite, 0x817d71, q * 81, 1.41, 0, 28.86, 5.85, 9.21, 0.42);
    for (const h of [4.89, 5.93]) box(patina, 0x455055, 0, h, 3.35 * q, 134, 0.263, 0.59, 0.48);
    box(patina, 0x748287, 0, 5.39, 3.24 * q, 134, 0.98, 0.15, 0.58);
    for (const h of [6.47, 6.89]) box(city, 0x677677, 0, h, q * 3.47, 133, 0.086, 0.095);
    for (let k = -33; k <= 33; k++) {
      box(city, 0x4a585b, k * 2, 5.94, q * 3.44, 0.111, 1.94, 0.174, 0.42);
      if (k % 3 === 1 || k % 3 === -1) box(city, 0x5f6869, k * 2, 5.42, q * 3.41, 0.262, 1.15, 0.38, 0.42);
    }
    for (let k = -3; k <= 3; k++) {
      const x = 22 * k;
      rod(granite, 0x9c9486, [x, -1.67, q * 2.08], [x, 4.26, q * 2.08], 1.14, 0.856, 8);
      rod(granite, 0x736e61, [x, -0.78, q * 2.08], [x, 0.025, q * 2.08], 1.18, 1.11, 8);
      box(patina, 0x4b575a, x, 6.42, q * 3.16, 0.67, 1.64, 0.36, 0.58);
      box(patina, 0x41484b, x, 11.34, q * 3.16, 0.67, 0.58, 0.46);
      if (k < 3) {
        rod(city, 0x646868, [x, 11.56, q * 3.11], [x, 13.72, q * 3.11], 0.046);
        cable(city, 0x2f3435, [x, 13.44, q * 3.11], [x + 22, 13.44, q * 3.11], 0.77, 0.019, 8);
        box(lamps, 0xa59782, x, 12.18, q * 3.24, 0.315, 0.156, 0.31);
      }
    }
    rod(city, 0x646868, [66, 11.56, q * 3.11], [66, 13.72, q * 3.11], 0.046);
  }
  for (let k = -3; k <= 3; k++) {
    const x = k * 22;
    box(granite, 0x888580, x, -1.09, 0, 3.1, 1.68, 7.42, 0.36);
    box(granite, 0xd7d0bf, x, 4.36, 0, 2.67, 0.7, 7.23, 0.46);
    box(patina, 0x43464a, x, 4.79, 0, 1.66, 0.5, 6.46, 0.45);
    rod(city, 0x566164, [x, 2.03, -2.08], [x, 2.03, 2.08], 0.37, 0.37, 4);
    if (k < 3) {
      for (let n = 0; n < 6; n++) {
        const y = x + (22 * n) / 6;
        rod(city, 0x414d50, [y, 11.51, -3], [y + 22 / 6, 11.51, 3], 0.091, 0.091, 4);
        rod(city, 0x414d50, [y + 22 / 6, 11.51, -3], [y, 11.51, 3], 0.091, 0.091, 4);
      }
    }
  }
  for (let j = -3; j <= 3; j++) {
    const x = j * 22;

    for (const q of [-1, 1]) {
      rod(city, 0x3b515a, [x, 5.8, 3 * q], [x, 11.5, 3 * q], 0.21, 0.21, 4);
      if (j < 3) rod(city, 0x3b515a, [x, 11.5, 3 * q], [x + 22, 11.5, 3 * q], 0.18, 0.18, 4);
      if (j < 3)
        for (let k = 0; k < 6; k++) {
          rod(
            city,
            0x3b515a,
            [x + (k * 22) / 6, k % 2 ? 11.5 : 5.8, 3 * q],
            [x + ((k + 1) * 22) / 6, k % 2 ? 5.8 : 11.5, 3 * q],
            0.16,
            0.16,
            4,
          );
        }
    }
    rod(city, 0x435259, [x, 11.5, -3], [x, 11.5, 3], 0.21, 0.21, 4);
  }
  frame();
  box(city, 0x686e65, -146, -0.48, -22, 127, 3.83, 56, 0.38);
  for (let x = -92; x < 167; x += 9) {
    box(city, 0x565f64, x, 1.06, -112.3, 0.41, 8.45, 0.39);
    box(lamps, 0x555f5f, x, 5.25, -112.3, 1.66, 0.31, 0.48);
    box(city, 0x474942, x, 0.82, -113.41, 8.95, 0.96, 1.49);
  }
  // A small moored work vessel, grounded against the darker waterline.
  frame(34, -61, -0.21);
  // Stern winch, towline drum, companionway and rigging.
  for (const q of [-1, 1]) {
    rod(patina, 0x5c6463, [-5.88, 1.07, q * 0.93], [-5.88, 1.07, q * 1.21], 0.57, 0.57, 10);
    rod(patina, 0xb2b1a9, [0.07, 2.45, q * 1.3], [0.07, 5.96, q * 1.3], 0.043);
    cable(city, 0x272d2c, [-6.93, 1.11, q * 1.31], [3, 6.18, q * 0.18], 0.36, 0.027, 8);
    cable(city, 0x272d2c, [3, 6.19, q * 0.18], [7.71, 1.31, q * 2.68], 0.31, 0.027, 8);
    rod(city, 0x484f51, [1.43, 2.53, q * 1.95], [1.43, 3.31, q * 1.95], 0.051);
    rod(city, 0x535858, [1.43, 3.31, q * 1.95], [5.16, 3.31, q * 1.95], 0.046);
    rod(city, 0x535858, [5.16, 3.31, q * 1.95], [5.16, 2.45, q * 1.95], 0.044);
    box(city, 0x813a25, 2.76, 4.09, q * 1.73, 2.97, 0.147, 0.11);
    for (let j = 0; j < 9; j++) box(city, 0x434443, -2.4 + j * 0.88, 0.82, q * 2.27, 0.37, 0.29, 0.06);
  }
  rod(steel, white, [-5.88, 1.07, -0.96], [-5.88, 1.07, 0.96], 0.43, 0.43, 10);
  for (let j = 0; j < 6; j++)
    rod(
      city,
      0x575f59,
      [-3.53 + j * 0.154, 0.63 + 0.29 * j, 2.29],
      [-3.53 + j * 0.154, 0.63 + 0.29 * j, 2.86],
      0.067,
    );
  for (const q of [2.31, 2.87]) rod(city, 0x535959, [-3.63, 0.55, q], [-2.57, 2.46, q], 0.066);
  box(city, 0x778180, 2.62, 1.38, 2.288, 1.09, 1.66, 0.073, 0.73);
  box(city, 0x252b30, 2.62, 1.89, 2.352, 0.78, 0.51, 0.08);
  box(city, 0x454f4e, 1.27, 1.35, 2.31, 1.37, 0.135, 0.06);
  for (let j = 0; j < 4; j++)
    rod(city, 0x474f51, [1.9 + j * 0.41, 4.1, -0.44], [1.9 + j * 0.41, 4.91 + j * 0.211, -0.44], 0.032);
  box(lamps, 0xcabd9f, 3.51, 4.61, 0.23, 0.82, 0.19, 0.19);
  rod(city, 0x424c4c, [3.51, 4.09, 0.23], [3.51, 4.61, 0.23], 0.069);
  for (let j = -7; j <= 7; j += 2) {
    rod(city, 0x55544c, [j - 0.37, 0.53, 3.06], [j, -0.37, 3.13], 0.04);
    rod(city, 0x55544c, [j + 0.37, 0.53, 3.06], [j, -0.37, 3.13], 0.04);
  }
  sign(serial, 6.99, -0.47, 3.404, 1.14, 0.28);
  // Tapered hull and forecastle, molded bow rail and cutwater.
  for (const side of [-1, 1]) {
    const edge = side * 2.97;
    const a = world(7.79, -1.56, edge),
      b = world(10.41, -1.55, 0.01 * side),
      d = world(11.14, 0.65, 0.01 * side),
      e = world(7.91, 0.42, edge);
    if (side === 1) quad(patina, 0x374341, a, b, d, e, 1, 1, 0, 0, 0.34);
    else quad(far, 0x374341, b, a, e, d, 1, 1, 0, 0, 0.34);
    rod(far, 0x6c6f66, [7.94, 0.43, edge], [11.14, 0.65, 0], 0.142);
    rod(far, 0x6d726c, [7.94, 1.32, edge], [11.14, 1.51, 0], 0.052);
    for (let j = 0; j < 4; j++)
      rod(
        far,
        0x687169,
        [7.94 + 0.8 * j, 0.43 + 0.056 * j, edge * (1 - j * 0.25)],
        [7.94 + 0.8 * j, 1.32 + 0.048 * j, edge * (1 - j * 0.25)],
        0.044,
      );
    rod(far, 0x7e3124, [7.94, -1.32, edge], [10.62, -1.31, 0], 0.148);
  }
  for (let i = -2; i <= 4; i++) box(far, 0x595c51, i, 1.94, 2.31, 0.096, 0.91, 0.11);
  for (let i = 1.35; i < 5; i += 0.69) box(far, 0x565b52, i, 3.51, 1.766, 0.073, 0.82, 0.08);
  box(fluorescent, 0xd9d7c9, 3, 6.42, 0, 0.14, 0.071, 0.14);
  box(beacon, 0xc53724, 3, 7.18, 0, 0.179, 0.2, 0.18);
  box(patina, 0x353b3a, 0, -0.71, 0, 16, 1.96, 5.95, 0.44);
  box(patina, 0x893b24, 0, -1.42, 0, 16.12, 0.36, 6.02);
  box(patina, 0x4f5046, 0, 0.38, 0, 16.28, 0.34, 6.16);
  box(patina, 0x9d9b8e, 1, 1.36, 0, 7.28, 1.84, 4.51, 0.65);
  box(lit, 0x2b3331, 1, 2.02, 0, 7.46, 0.71, 4.57);
  box(patina, 0x88877b, 1, 2.49, 0, 7.81, 0.18, 4.93);
  box(patina, 0xd2d2c9, 3, 3.11, 0, 3.68, 1.45, 3.4);
  box(lit, 0x2b3331, 3, 3.55, 0, 3.82, 0.62, 3.52);
  box(patina, 0xbfc7c1, 3, 3.99, 0, 4.02, 0.33, 3.68);
  rod(far, 0x40484b, [3, 4, 0], [3, 7.1, 0], 0.083, 0.047);
  rod(far, 0x40484b, [2.31, 6, 0], [3.62, 6, 0], 0.09);
  for (const q of [-1, 1]) {
    rod(far, 0xb45c3a, [-1.55, 2.46, q * 1.59], [-1.81, 4.01, q * 1.59], 0.32, 0.32, 8);
    rod(far, 0x343a3c, [-1.81, 4.01, q * 1.59], [-1.99, 4.71, q * 1.59], 0.33, 0.33, 8);
  }
  for (let x = -7; x <= 7; x += 2) {
    box(far, 0x474945, x, 0.98, 2.88, 0.066, 0.88, 0.066);
    rod(far, 0x1d2326, [x, -0.39, 3.02], [x, -0.39, 3.37], 0.5, 0.5, 9);
    rod(far, 0x1d2326, [x, -0.39, 3.37], [x, -0.39, 3.38], 0.5, 0.22, 9);
  }
  box(far, 0x534d43, 0, 1.43, 2.88, 14.11, 0.083, 0.091);
  frame();
  // Small wavelets use a repeating two-channel normal field. Reflections fade
  // out as the viewer gets further from the opposite quay.
  const wave = tile(256, 256, (g, w, h) => {
    const field = new Float32Array(w * h);
    const lut = new Float32Array(w);
    for (let f = 0; f < 52; f++) {
      const x = Math.floor(r(-8, 8)),
        z = Math.floor(r(3, 77)),
        a = r(0, tau);
      const amp = 6.5 * (1 - z / 124);
      for (let i = 0; i < w; i++) lut[i] = amp * cos(a + (i * tau) / w);
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) field[j * w + i] += lut[(j * z + x * i) & 255];
      }
    }
    const data = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      data.data[i * 4] = 128 + field[(i + 9254) % (w * h)] * 0.67;
      data.data[i * 4 + 1] = 128 + field[i];
      data.data[i * 4 + 2] = 243;
      data.data[i * 4 + 3] = 255;
    }
    g.putImageData(data, 0, 0);
  });
  wave.colorSpace = THREE.NoColorSpace;
  const sea = batch(
    'channel',
    27,
    {
      map: tile(2048, 256, (g, w, h) => {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#b4c3bf');
        grad.addColorStop(0.67, '#72959c');
        grad.addColorStop(1, '#45666c');
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
        g.globalAlpha = 0.28;
        for (const [x, width, height, tint] of reflection) {
          g.fillStyle = '#' + tint.toString(16);
          for (let j = 0; j < height * 2.4; j++)
            g.fillRect(
              ((x - width / 2 + 190) / 380) * w + r(-3, 3) * (j * 0.084 + 1),
              j,
              (width / 380) * w,
              1,
            );
        }
        for (let j = 0; j < 22000; j++) {
          g.globalAlpha = rand() * 0.18;
          g.fillStyle = rand() > 0.4 ? '#e3f0ed' : '#0e5462';
          g.fillRect(rand() * w, rand() * h, r(1, 13), 0.8);
        }
      }),
      normalMap: wave,
      normalScale: new THREE.Vector2(0.74, 0.9),
      roughness: 0.29,
      metalness: 0.19,
    },
    false,
  );
  wave.repeat.set(22, 5);
  quad(sea, white, V(-190, -1.51, -14.4), V(190, -1.51, -14.4), V(190, -1.51, -121), V(-190, -1.51, -121));
  // Independent glides, wing beats and banking turns along two arcs of the
  // estuary. Only a few hundred wing vertices stream each frame.
  const gullPos = [],
    gullColors = [],
    indices = [],
    birds = [];
  const bodyColor = new THREE.Color(0xe2ddd1),
    wingColor = new THREE.Color(0x909ea0),
    tipColor = new THREE.Color(0x242829);
  for (let k = 0; k < 9; k++) {
    const j = gullPos.length / 3;
    const vertex = (color) => {
      gullPos.push(0, 0, 0);
      gullColors.push(color.r, color.g, color.b);
    };
    for (let i = 0; i < 5; i++) vertex(bodyColor);
    indices.push(
      j,
      j + 1,
      j + 3,
      j + 1,
      j + 3,
      j + 4,
      j,
      j + 2,
      j + 3,
      j + 2,
      j + 3,
      j + 4,
      j,
      j + 1,
      j + 2,
      j + 1,
      j + 2,
      j + 4,
    );
    for (let side = 0; side < 2; side++) {
      const start = gullPos.length / 3;
      for (let i = 0; i < 5; i++) {
        vertex(i === 4 ? tipColor : wingColor);
        vertex(i === 4 ? tipColor : wingColor);
        const a = start + 2 * i;
        if (i) indices.push(a - 2, a - 1, a, a, a - 1, a + 1);
      }
    }
    birds.push({
      j,
      k,
      phase: k < 4 ? 2.3 + k * 0.096 : 3.32 + k * 0.131,
      rate: k < 4 ? 0.128 + k * 0.003 : 0.172 - k * 0.0014,
    });
  }
  const flockGeometry = new THREE.BufferGeometry();
  const flying = new THREE.Float32BufferAttribute(gullPos, 3);
  flying.setUsage(THREE.DynamicDrawUsage);
  flockGeometry.setAttribute('position', flying);
  flockGeometry.setAttribute('color', new THREE.Float32BufferAttribute(gullColors, 3));
  flockGeometry.setIndex(indices);
  const flock = new THREE.Mesh(
    flockGeometry,
    new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }),
  );
  flock.name = 'Harbor gulls';
  flock.frustumCulled = false;
  group.add(flock);
  function moveBirds(time) {
    for (const { j, k, phase, rate } of birds) {
      const t = time * rate + phase,
        px = cos(t),
        pz = sin(t);
      const beat = time * (11.3 + 0.08 * k) + 2.8 * k;
      const strength = Math.max(0, sin(0.97 * time + k * 2.14));
      const x = (k < 4 ? 9 : -4) + (35 + k * 0.81) * px;
      const z = (k < 4 ? -47 : -27) + (19 + k * 0.42) * pz;
      const y = (k < 4 ? 6 : 11) + 1.13 * sin(2 * t) + 2.57 * cos(1.74 * k) + 0.053 * sin(beat) * strength;
      const sx = cos(t) * 0.55,
        sz = sin(t),
        m = 1 / hypot(sx, sz);
      const point = (idx, span, fore, height) => {
        flying.setXYZ(
          j + idx,
          x + (sx * span - sz * fore) * m,
          y + height + 0.16 * span,
          z + (sz * span + sx * fore) * m,
        );
      };
      point(0, 0, 0.26, 0.015);
      point(1, -0.073, 0.02, -0.017);
      point(2, 0.073, 0.02, -0.017);
      point(3, 0, 0.03, 0.076);
      point(4, 0, -0.24, 0.023);
      for (let q = 0; q < 2; q++) {
        const wing = q === 1 ? 1 : -1;
        for (let a = 0; a < 5; a++) {
          const u = a * 0.25,
            span = 0.704 * wing * u;
          const dy = 0.154 * sin(PI * u) - 0.082 * u + strength * sin(beat - u * 0.72) * u * 0.32;
          const lead = 0.095 + 0.084 * sin(u * PI) - 0.143 * u * u;
          const idx = 5 + q * 10 + a * 2;
          point(idx, span, lead, dy);
          point(idx + 1, span, lead - 0.222 * (1 - u ** 2) - 0.018, dy - 0.033);
        }
      }
    }
    flying.needsUpdate = true;
    flockGeometry.computeVertexNormals();
  }
  moveBirds(0);
  // Reflected light trails under the lit skyline and a narrow, broken wake
  // alongside the work boat. Both drift with the same fine ripple normals.
  // Layer the skyline at its measured world coordinates in a small strip
  // texture. The water shader projects a reflected view ray onto this strip.
  // One texture read replaces a second full-scene reflection render.
  const shore = tile(2048, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (const [x, width, height, tint] of reflection.slice().reverse()) {
      const a = ((x - width / 2 + 190) * w) / 380,
        b = (width * w) / 380,
        y = h - height * 6.6;
      g.fillStyle = '#' + tint.toString(16);
      g.fillRect(a, y, b, h);
      g.fillStyle = 'rgba(15,33,42,.64)';
      g.fillRect(a, y, b * 0.26, h);
      for (let yy = y + 3; yy < h; yy += 8)
        for (let xx = a + 2; xx < a + b - 1; xx += 7) {
          g.fillStyle = sin(xx * 64 + yy * 48) > 0.61 ? '#eed497' : '#39596b';
          g.fillRect(xx, yy, 4, 5);
        }
    }
    g.fillStyle = '#262f31';
    g.fillRect(0, h - 13, w, 13);
  });
  const tide = { value: 0 };
  const night = { value: 0 };
  sea.material.onBeforeCompile = (shader) => {
    shader.uniforms.shore = { value: shore };
    shader.uniforms.tideTime = tide;
    shader.uniforms.nightLevel = night;
    shader.vertexShader =
      'varying vec3 harborPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      harborPos=position;
    `,
      );
    shader.fragmentShader =
      'varying vec3 harborPos; uniform float tideTime,nightLevel;uniform sampler2D shore;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 waveUV=harborPos.xz;
      vec2 wave2=(texture2D(normalMap,waveUV*.031+vec2(.009,-.041)*tideTime).xy-.5);
      vec2 wave3=(texture2D(normalMap,waveUV*vec2(.089,.061)+vec2(-.014,.16)*tideTime).xy-.5);
      float glint=clamp((wave2.y+wave3.y)*4.5,0.,1.);
      // Long swells, shoaling wavelets and short cross chop.
      float dist=max(.1,cameraPosition.z-waveUV.y);
      vec2 chop=(texture2D(normalMap,waveUV*vec2(.013,.068)+vec2(-.015,.025)*tideTime).xy-.5);
      vec2 ripple=(wave2*.85+wave3*.77+chop*.75);
      float shoreDist=max(.5,((cameraPosition.z+130.)/dist));
      float hit=(cameraPosition.y+1.51)*(shoreDist-1.)-1.51;
      float skylineX=cameraPosition.x+(waveUV.x-cameraPosition.x)*shoreDist;
      vec4 buildings=texture2D(shore,vec2((190.+skylineX+ripple.x*11.+chop.y*4.)/380.,
                         clamp((hit+ripple.y*39.)/77.57,.001,.999)));
      vec3 tower=buildings.rgb*mix(vec3(.42,.62,.78),vec3(.25,.31,.38),nightLevel);
      float fresnel=pow(1.-clamp((cameraPosition.y+1.51)/length(cameraPosition-harborPos),0.,1.),3.4);
      vec3 skyTint=mix(vec3(.57,.72,.78),vec3(.14,.18,.32),nightLevel);
      vec3 deep=mix(vec3(.042,.156,.184),vec3(.013,.027,.053),nightLevel);
      vec3 reflected=mix(skyTint,tower,buildings.a*.78);
      vec3 water=mix(deep,reflected,clamp(fresnel-.12+ripple.y*.68,0.,1.));
      float streak=pow(clamp((chop.y+wave2.y)*3.5+.16,0.,1.),4.);
      float metallicGlint=pow(clamp((1.-abs(ripple.y-.094))*1.003,0.,1.),61.);
      water+=mix(vec3(.25,.227,.168),vec3(.1,.14,.181),nightLevel)*(streak+.22*metallicGlint);
      vec3 viewRay=normalize(harborPos-cameraPosition);
      float sunset=pow(max(0.,dot(normalize(viewRay.xz),normalize(vec2(-1.,-.4)))),22.);
      water+=sunset*vec3(3.1,1.88,.71)*streak*(1.-nightLevel);
      outgoingLight=mix(outgoingLight,water,.81);
      vec2 tow=waveUV-vec2(34.,-61.);
      vec2 hull=vec2(dot(tow,vec2(.978,.208)),dot(tow,vec2(-.208,.978)));
      float outer=length(max(vec2(0.),abs(hull)-vec2(7.52,2.42)));
      float wake=exp2(-max(0.,outer-.57)*1.5);
      float crease=abs(hull.y)-3.23+min(0.,hull.x+6.8)*.19;
      float foam=exp2(-abs(crease+wave2.x*1.47)*2.83)*smoothstep(-29.,-6.,hull.x)*(1.-smoothstep(-4.,9.,hull.x));
      outgoingLight*=1.-.67*wake;
      outgoingLight+=vec3(.26,.31,.29)*foam*glint*(1.-.79*nightLevel);
      float parallax=((-113.-cameraPosition.z)/(harborPos.z-cameraPosition.z));
      float path=cameraPosition.x+(harborPos.x-cameraPosition.x)*parallax;
      float jitter=wave2.x*6.1+wave3.x*10.4;
      float lights=exp2(-abs(mod(path+jitter+96.5,9.)-4.5)*2.1);
      float skip=1.-smoothstep(1.,3.83,parallax);
      float nearBoat=exp2(-max(0.,outer-.36)*.24);
      outgoingLight+=nightLevel*glint*(lights*skip*vec3(.8,.61,.36)+
          nearBoat*vec3(.59,.38,.23));
      outgoingLight+=glint*.038*vec3(.86,.92,.97)*(1.-nightLevel*.81);
      #include <opaque_fragment>
    `,
      );
  };
  group.userData.tick = (time = 0) => {
    moveBirds(time);
    tide.value = time;
    night.value = twilight;
    breeze.value = time;
    beacon.material.emissiveIntensity = twilight * (1.6 + 9 * Math.pow(0.5 + 0.5 * sin(time * 3.6), 5));
    wave.offset.x = time * 0.0039;
    wave.offset.y = time * 0.016;
  };

  // Photographed jacaranda fronds on a hierarchy of tapered, offset boughs.
  // The card normals follow each tuft's volume instead of the texture plane.
  const mask = tex(crownMaskURL);
  mask.colorSpace = THREE.NoColorSpace;
  const leaves = batch('Jacaranda canopy', 1, {
    map: tex(crownURL),
    alphaMap: mask,
    side: THREE.DoubleSide,
    alphaTest: 0.31,
    roughness: 0.88,
  });
  const breeze = { value: 0 };
  leaves.material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = breeze;
    shader.uniforms.nightLevel = night;
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float gust=sin(position.x*1.84+position.z*.93+windTime*1.28);
      float flutter=cos(position.y*4.08+position.z*2.34+windTime*2.65);
      transformed.xz+=vec2(.019*gust+.006*flutter,.014*gust);
      transformed.y+=.013*flutter;
    `,
      );
    shader.fragmentShader =
      'uniform float nightLevel;\n' +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          `
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Thin leaves glow in transmitted light. Alpha compensation keeps their
      // silhouette and albedo when a mipmap mixes in the transparent border.
      float through=pow(max(0.,dot(normalize(vViewPosition),normalize(mat3(viewMatrix)*vec3(.84,-.42,-.52)))),2.);

      vec3 foliage=diffuseColor.rgb/max(.45,diffuseColor.a);
      vec3 backlit=foliage*(.11+.49*through)*(1.-.84*nightLevel)*vec3(1.75,1.12,.48);
      vec3 litLeaf=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(.54,diffuseColor.a);
      outgoingLight=litLeaf*vec3(.86,.95,.73)+backlit+min(vec3(.031),reflectedLight.indirectSpecular*.16);
    
      #include <opaque_fragment>
    `,
        );
  };
  const bark = batch('tree bark', 1.28, { map: tex(barkURL), roughness: 1 });
  function twig(pt, radial, len, twist, tone) {
    const d = radial.clone().normalize();
    const u = d
      .clone()
      .cross(V(0.118, 1, 0.075))
      .normalize()
      .applyAxisAngle(d, twist)
      .multiplyScalar(0.31 * len);
    const q = pt.clone().addScaledVector(d, len);
    const a = pt.clone().sub(u),
      b = q.clone().sub(u),
      e = q.clone().add(u),
      f = pt.clone().add(u);
    // The upper right atlas region contains a full compound leaf. Avoid the
    // lower left sprite by clipping the base of each frond diagonally.
    const j = leaves.n.length;
    const mirror = rand() < 0.5;
    quad(leaves, tone, a, b, e, f, 0.711, mirror ? -0.455 : 0.455, 0.286, mirror ? 0.983 : 0.528, 0.54);
    const mainNormal = V(0.39 * d.x, 0.85 + 0.42 * d.y, 0.39 * d.z).normalize();
    for (let k = 0; k < 4; k++) {
      const n = mainNormal
        .clone()
        .addScaledVector(u, (k < 2 ? 1 : -1) * 0.86)
        .normalize();
      leaves.n[j + k * 3] = n.x;
      leaves.n[j + k * 3 + 1] = n.y;
      leaves.n[j + k * 3 + 2] = n.z;
    }
  }
  function tree(x, z, h, index) {
    const start = V(x, -0.1, z);
    const bend = V(r(-0.055, 0.055) * h, 0, r(-0.05, 0.05) * h);
    const barkTone = pick([0xd4d8d5, 0x9a937f, 0xbebdb7, 0xbfb1a6]);
    const hues = [
      [0x78886c, 0xc4c3a2, 0xc0cc91, 0xd1be80],
      [0xb8b474, 0xcfbdae, 0xd7be88, 0xb6aa6b],
      [0x97ad81, 0xa8bd93, 0xadc4b0, 0xc7c79f],
    ][index % 3];
    const branch = (a, b, r1, r2, n = 5) => rod(bark, barkTone, a.toArray(), b.toArray(), r1 * h, r2 * h, n);
    let base = start,
      shoulder;
    for (let i = 1; i <= 5; i++) {
      const p = start.clone().addScaledVector(bend, 1 - cos(i * 0.47));
      p.y += h * i * 0.078;
      p.x += 0.057 * sin(i * 1.32);
      branch(base, p, i === 1 ? 0.033 : 0.018 - (i - 2) * 0.0015, 0.018 - (i - 1) * 0.0015, 9);
      if (i === 4) shoulder = p;
      base = p;
    }
    contact(x, z, 2.85, 2.5);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.399 + r(-0.26, 0.26);
      const radius = r(0.137, 0.32) * (i < 6 ? 1 : 0.42);
      const spread = V(cos(a) * radius, r(0.21, 0.53) - radius * 0.43, sin(a) * radius).multiplyScalar(h);
      const parent = i % 3 ? base : shoulder;
      const mid = parent
        .clone()
        .addScaledVector(spread, 0.49)
        .add(V(r(-0.14, 0.14), -0.17, r(-0.12, 0.12)));
      branch(parent, mid, 0.0102, 0.0067, 6);
      for (let j = 0; j < 4; j++) {
        const next = parent.clone().addScaledVector(spread, r(0.79, 1.15));
        next.addScaledVector(V(cos(a + j * 1.61), r(-0.91, 1.14), sin(a + j * 1.61)), h * 0.081);
        branch(mid, next, 0.0059, 0.0029);
        for (let k = 0; k < 3; k++) {
          const dir = V(cos(a + k * 1.84 + j), r(0.08, 1.64), sin(a + k * 1.84 + j)).normalize();
          const tip = next.clone().addScaledVector(dir, h * r(0.058, 0.129));
          branch(next, tip, 0.0029, 0.0006, 4);
          const count = index === 6 ? 8 : 14;
          for (let m = 0; m < count; m++) {
            const da = m * 2.399 + a;
            const p = next.clone().lerp(tip, r(0.39, 1.06));
            const radial = V(cos(da), r(-0.77, 0.91), sin(da)).addScaledVector(dir, 0.53);
            p.addScaledVector(radial, r(0.013, 0.18));
            const size = h * r(0.061, 0.138);
            const color = new THREE.Color(pick(hues)).multiplyScalar(
              0.58 + 1.12 * Math.max(0, p.y / h - 0.26),
            );
            twig(p, radial, size, r(-2.1, 2.1), color);
          }
        }
      }
    }
  }
  [
    [-28.8, -9.64, 8.6],
    [-28.1, 10.42, 10.6],
    [-13.8, 16.02, 7.86],
    [19.1, 15.81, 7.9],
    [28.67, -10.6, 10.67],
    [-21.52, 15.8, 10.4],
    [37, -14.21, 8.84],
  ].forEach((args, i) => tree(...args, i));
  // A low hedge behind the service fence blends the base of the trees
  // into the shadowed loading yard, with gaps for the access gates.
  for (const [x, z, count] of [
    [-12.32, 15.13, 31],
    [19.99, 15.26, 19],
    [-20.22, 15.39, 28],
    [-28.62, 9.25, 25],
    [-28.63, -8.29, 27],
    [28.81, -10.3, 18],
  ]) {
    const alongX = Math.abs(x) < 25;
    for (let i = 0; i < count; i++) {
      const gap = (i - count / 2) * 0.116;
      const pt = V(x + (alongX ? gap : r(-0.28, 0.28)), 0.091, z + (alongX ? r(-0.33, 0.33) : gap));
      const h = r(0.36, 0.88);
      const end = pt.clone().add(V(r(-0.23, 0.23), h, r(-0.23, 0.23)));
      rod(bark, 0x928577, pt.toArray(), end.toArray(), 0.012, 0.003, 4);
      for (let j = 0; j < 9; j++) {
        const dir = V(cos(j * 2.39), r(-0.32, 1.3), sin(j * 2.39));
        twig(
          pt.clone().lerp(end, r(0.26, 1)),
          dir,
          r(0.33, 0.67),
          r(-1.7, 1.7),
          pick([0x8e9759, 0x859367, 0x8d9278, 0x8d976b]),
        );
      }
      if (i % 5 === 0) contact(pt.x, pt.z, 1.85, 1.45);
    }
  }
  // Spontaneous grass and gravel where the asphalt meets the rail.
  const grass = batch('weeds', 1, { side: THREE.DoubleSide }, false);
  for (let j = 0; j < 130; j++) {
    const x = r(-26, 26),
      z = rand() < 0.76 ? r(14.18, 14.56) : r(-13.78, -13.68);
    for (let k = 0; k < 16; k++) {
      const a = x + r(-0.25, 0.25),
        b = z + r(-0.041, 0.041),
        h = rand() ** 2 * 0.24 + 0.07;
      const tip = V(a + r(-0.11, 0.11), h, b + r(-0.078, 0.078));
      quad(
        grass,
        pick([0x98793e, 0x8c7e3b, 0x6a762b, 0x888452]),
        V(a - 0.008, 0, b),
        V(a + 0.008, 0, b),
        tip,
        tip,
        1,
        1,
        0,
        0,
        0.34,
      );
    }
  }

  for (const { label, p, n, uv, c, i, material, shadow } of materials) {
    if (!i.length) continue;
    const geometry = new THREE.BufferGeometry();
    for (const [name, array, stride] of [
      ['position', p, 3],
      ['normal', n, 3],
      ['uv', uv, 2],
      ['color', c, 3],
    ])
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(array, stride));
    geometry.setIndex(i);
    const mesh = new THREE.Mesh(geometry, material);
    if (material === net.material)
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
        map: material.map,
        depthPacking: THREE.RGBADepthPacking,
        alphaTest: 0.37,
        side: THREE.DoubleSide,
      });
    mesh.name = label;
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  return group;
}
