// Street at Pier 07. The only moving details on the temporary installation
// are the flexible sail flags and the low voltage strips on the edge boards.
import { shadeSupport } from './support.js';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import ironURL from './park-iron.jpg';

const lime = 0xd0fb2b,
  carbon = 0x222724,
  black = 0x141613,
  alum = 0xb2b4b0,
  cream = 0xf0efd9;
const { PI, sin, cos } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);
const acid = '#ccfa24',
  ink = '#171b19',
  bone = '#efeede';
const brand =
  'M0 10 10 0H58V15H19V23H48L58 33V52L48 62H0V47H39V38H10L0 28Z M62 10 72 0H113L123 10V52L113 62H72L62 52ZM82 15V47H103V15Z M128 0H149V46H183V62H128Z M187 0H244V15H207V23H241V38H207V47H244V62H187Z';
function supplies(scene, footprint) {
  let seed = 741832;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const logo = new Path2D(brand);
  const fill = (g, c, x, y, w, h) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  function type(g, s, x, y, w, h, c) {
    g.save();
    g.font = 'italic 900 120px "Arial Black", Impact, Arial, sans-serif';
    g.fillStyle = c;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.translate(x, y + h * 0.5);
    g.scale(w / g.measureText(s).width, h / 87);
    g.fillText(s, 0, 0);
    g.restore();
  }
  function sole(g, x, y, w, c) {
    g.save();
    g.translate(x - w * 0.477, y - w * 0.127);
    g.scale(w / 244, w / 244);
    g.transform(1, 0, -0.194, 1, 0, 0);
    g.fillStyle = c;
    g.fill(logo, 'evenodd');
    g.restore();
  }
  function chevron(g, x, y, w, h, c, count) {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    for (let i = -1; i <= count + 1; i++) {
      const p = x + (w * i) / count;
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(p, y);
      g.lineTo(p + (w * 0.48) / count, y);
      g.lineTo(p - h * 0.68 + (w * 0.48) / count, y + h);
      g.lineTo(p - h * 0.68, y + h);
      g.fill();
    }
    g.restore();
  }
  function grid(g, x, y, w, h, c, cols, rows) {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++)
        if ((i + j) % 2 === 0)
          fill(g, c, x + (w * i) / cols, y + (h * j) / rows, w / cols + 0.5, h / rows + 0.5);
  }
  const maps = [];
  function texture(w, h, fn, wear = 0.01) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    fn(g, w, h);
    if (wear > 0) {
      g.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < w * h * wear; i++) {
        const a = random() ** 3;
        fill(
          g,
          random() < 0.5 ? 'rgba(15,13,10,.36)' : 'rgba(243,241,220,.23)',
          random() * w,
          random() * h,
          1 + a * 6,
          random() * 3,
        );
      }
      for (let i = 0; i < 60; i++)
        fill(g, 'rgba(40,27,18,.18)', random() * w, random() * h, random() * w * 0.15, 0.6);
    } else if (wear < 0) {
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < -wear * w * h; i++)
        fill(g, 'rgba(0,0,0,.72)', random() * w, random() * h, random() ** 3 * 11 + 1, random() * 4);
    }
    const t = new T.CanvasTexture(canvas);
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8;
    maps.push(t);
    return t;
  }
  function surface(name, url) {
    const existing = scene.getObjectByName(name)?.material?.map;
    if (existing) return existing;
    const t = new T.TextureLoader().load(url);
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    maps.push(t);
    return t;
  }
  const grain = texture(512, 256, (g, w, h) => {
    fill(g, '#dcdbd4', 0, 0, w, h);
    for (let i = 0; i < 2500; i++)
      fill(
        g,
        random() < 0.5 ? '#655d5219' : '#fcfbf937',
        random() * w,
        random() * h,
        random() * 170,
        random() * 2,
      );
    for (let i = 0; i < 93; i++) {
      const x = random() * w,
        y = random() * h;
      g.strokeStyle = random() < 0.7 ? '#403a3054' : '#ffffff9c';
      g.lineWidth = 0.27 + random();
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + random() * 181, y + random() * 21 - 10);
      g.stroke();
    }
  });
  const mats = {},
    lights = [];
  function mat(id, options = {}, shadow = true, basic = false) {
    const C = basic ? T.MeshBasicMaterial : T.MeshStandardMaterial;
    const m = (mats[id] = new C({ vertexColors: true, ...options }));
    m.name = 'Street / ' + id;
    m.userData.shadow = shadow;
    return m;
  }
  mat('alloy', { map: grain, metalness: 0.67, roughness: 0.35 });
  mat('chrome', { metalness: 0.85, roughness: 0.18 });
  mat('steel', { map: surface('weathered steel', ironURL), roughness: 0.6, metalness: 0.32 });
  mats.steel.color.setRGB(4.2, 5.1, 6.4);
  mat('paint', { map: grain, metalness: 0.14, roughness: 0.61 });
  // Share the worn concrete images and GPU storage with the pier. Each
  // local texture has its own transform, independent of the whole floor.
  const pier = scene.getObjectByName('Pier pavement').material;
  function localMap(t) {
    const copy = t.clone();
    copy.repeat.set(1, 1);
    copy.offset.set(0.5, 0.5);
    maps.push(copy);
    return copy;
  }
  mat('slab', {
    map: localMap(pier.map),
    normalMap: localMap(pier.normalMap),
    normalScale: new T.Vector2(0.68, 0.68),
    roughnessMap: localMap(pier.roughnessMap),
    roughness: 0.94,
  });
  // Lighter precast mix than the charcoal pier paving.
  mats.slab.color.setRGB(5.8, 5.85, 5.95);
  mat('rubber', { roughness: 0.87 });
  mat('light', { emissive: 0xe1ff51, emissiveIntensity: 0 }, false);
  mat('white', { emissive: 0xffedc8, emissiveIntensity: 0 }, false);
  for (let i = 0; i < 5; i++)
    lights.push(mat('lamp' + i, { emissive: 0xdcff20, emissiveIntensity: 0 }, false));
  function print(id, map, opts = {}) {
    mat(id, { map, roughness: 0.68, alphaTest: 0.12, ...opts }, false);
  }
  print(
    'stripe',
    texture(256, 128, (g, w, h) => {
      fill(g, ink, 0, 0, w, h);
      chevron(g, 0, 0, w, h, acid, 2);
    }),
  );
  print(
    'label',
    texture(1024, 256, (g, w, h) => {
      fill(g, ink, 0, 0, w, h);
      sole(g, 508, 128, 748, acid);
      chevron(g, 0, 0, 100, h, bone, 1);
      chevron(g, w - 100, 0, 100, h, bone, 1);
    }),
  );
  print(
    'gate',
    texture(2048, 256, (g, w, h) => {
      fill(g, ink, 0, 0, w, h);
      grid(g, 0, 0, 256, 256, acid, 4, 4);
      grid(g, 1792, 0, 256, 256, acid, 4, 4);
      sole(g, 497, 128, 329, bone);
      type(g, 'FINISH', 1024, 130, 603, 166, acid);
      type(g, 'PIER 07', 1555, 133, 292, 99, bone);
      fill(g, acid, 683, 48, 4, 160);
      fill(g, acid, 1361, 48, 4, 160);
    }),
    { emissive: 0xffffff, emissiveIntensity: 0 },
  );
  mats.gate.emissiveMap = mats.gate.map;
  print(
    'board',
    texture(1536, 384, (g, w, h) => {
      fill(g, ink, 0, 0, w, h);
      sole(g, 334, 192, 493, bone);
      chevron(g, 655, 92, 86, 204, acid, 2);
      type(g, 'STREET', 1108, 194, 570, 150, acid);
      for (let i = 0; i < 3; i++) fill(g, acid, 0, 342 + i * 8, w, 3);
    }),
  );
  const sailMap = texture(
    256,
    1024,
    (g, w, h) => {
      fill(g, acid, 0, 0, w, h);
      grid(g, 0, 0, w, 162, ink, 5, 3);
      g.save();
      g.translate(128, 515);
      g.rotate(-PI / 2);
      sole(g, 0, 0, 499, ink);
      g.restore();
      type(g, '07', 128, 888, 142, 94, ink);
      fill(g, ink, 0, 984, w, 23);
    },
    0.002,
  );
  mat('sail', { map: sailMap, side: T.DoubleSide, roughness: 0.95 });
  const wind = { value: 0 };
  mats.sail.onBeforeCompile = (s) => {
    s.uniforms.uBreeze = wind;
    s.vertexShader =
      'uniform float uBreeze;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      transformed.x+=.071*uv.x*sin(13.*uv.x+position.y*1.6+position.x+uBreeze*3.);
      transformed.y+=.024*uv.x*cos(11.*uv.x+position.y*2.+uBreeze*2.);
    `,
      );
  };
  print(
    'digits',
    texture(1280, 256, (g, w, h) => {
      fill(g, acid, 0, 0, w, h);
      for (let i = 0; i < 5; i++) {
        const x = i * 256;
        type(g, '0' + (i + 1), x + 128, 119, 166, 124, ink);
        fill(g, ink, x + 44, 205, 162, 7);
      }
    }),
  );
  print(
    'finish',
    texture(
      1536,
      128,
      (g, w, h) => {
        fill(g, ink, 0, 0, w, h);
        grid(g, 0, 0, w, h, bone, 36, 3);
        fill(g, acid, 0, 0, w, 8);
        fill(g, acid, 0, h - 8, w, 8);
      },
      -0.023,
    ),
    { transparent: true, depthWrite: false },
  );
  print(
    'start',
    texture(
      1536,
      128,
      (g, w, h) => {
        fill(g, ink, 0, 0, w, h);
        chevron(g, 0, 0, 528, h, acid, 5);
        chevron(g, 1008, 0, 528, h, acid, 5);
        type(g, 'START', 768, 64, 379, 81, bone);
      },
      -0.02,
    ),
    { transparent: true, depthWrite: false },
  );
  const contacts = texture(
    128,
    128,
    (g, w, h) => {
      const image = g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const e = Math.hypot(Math.max(0, Math.abs(x - 64) - 30), Math.max(0, Math.abs(y - 64) - 30));
          image.data[(y * w + x) * 4 + 3] = 145 * Math.max(0, 1 - e / 34) ** 2;
        }
      g.putImageData(image, 0, 0);
    },
    0,
  );
  mat('contact', { map: contacts, transparent: true, depthWrite: false }, false, true);
  // Longitudinal scoring around a 70 mm tube. Tile across both ends
  // so the scratches follow the grind instead of banding across it.
  function brushed(g, w, h) {
    const falloff = g.createLinearGradient(0, 0, 0, h);
    for (const [d, c] of [
      [0, '#a9a29b'],
      [0.305, '#b1aca4'],
      [0.397, '#c9c6be'],
      [0.44, '#e3e2df'],
      [0.476, '#f5f5f1'],
      [0.525, '#f3f2ef'],
      [0.57, '#dcdbd8'],
      [0.612, '#bdbbb7'],
      [0.72, '#b1aca5'],
      [1, '#a9a29b'],
    ])
      falloff.addColorStop(d, c);
    fill(g, falloff, 0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const long = i < 2120,
        x = random() * w,
        y = random() * h,
        length = long ? 8 + random() ** 2 * 510 : 3 + random() ** 2 * 82,
        drift = (random() - 0.5) * (long ? 4 : 31);
      g.lineWidth = 0.4 + random() ** 2 * (long ? 1.7 : 2.2);
      g.strokeStyle = random() < 0.49 ? '#fffefb' : '#403932';
      g.globalAlpha = (long ? 0.055 : 0.12) + random() ** 3 * (long ? 0.28 : 0.63);
      for (let a = x; a + length > 0; a -= w) {
        g.beginPath();
        g.moveTo(a, y);
        g.lineTo(a + length, y + drift);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 1100; i++) {
      const x = random() * w,
        y = random() * h;
      fill(
        g,
        Math.abs(y - h / 2) > 28 ? '#5a2a1380' : '#28201a52',
        x,
        y,
        1 + random() ** 3 * 6,
        0.5 + random() * 2.2,
      );
    }
  }

  // A 3 m by 0.5 m patch, in the pad's local frame. Dirt collects at
  // the coping and wheels leave pairs of broken arcs 164 mm apart.
  function padWear(g, w, h) {
    const edge = g.createLinearGradient(0, 0, 0, h);
    for (const [d, c] of [
      [0, '#5b5146'],
      [0.116, '#514538'],
      [0.128, '#998f80'],
      [0.144, '#cfc7bf'],
      [0.19, '#eeeae6'],
      [0.35, '#f7f6f4'],
      [0.8, '#f1eee9'],
      [0.858, '#ccc7bd'],
      [0.872, '#94897c'],
      [0.884, '#514438'],
      [1, '#5e5346'],
    ])
      edge.addColorStop(d, c);
    fill(g, edge, 0, 0, w, h);
    g.lineCap = 'round';
    for (let n = 0; n < 31; n++) {
      const x = w * random(),
        y = (random() - 0.5) * 0.35 * h,
        reach = w * (0.025 + random() ** 2 * 0.31),
        bend = h * (random() - 0.5) * 0.28,
        lift = h * (random() - 0.5) * 0.2;
      for (const track of [0.336, 0.664]) {
        const a = y + h * track;
        for (let j = 0; j < 18; j++) {
          const b = a + (random() - 0.5) * h * 0.048;
          g.strokeStyle = '#3c342c';
          g.globalAlpha = 0.008 + random() ** 3 * 0.084;
          g.lineWidth = 0.4 + random() * 2.15;
          g.beginPath();
          g.moveTo(x - reach * 0.5, b);
          g.quadraticCurveTo(x, b + bend, x + reach * 0.5, b + lift);
          g.stroke();
        }
      }
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 5600; i++) {
      const x = random() * w,
        y = random() * h;
      fill(
        g,
        random() < 0.58 ? '#35281a45' : '#ffffff98',
        x,
        y,
        0.4 + random() ** 3 * 5,
        0.5 + random() ** 2 * 2,
      );
    }
  }
  mats.chrome.map = texture(2048, 256, brushed, 0);
  shadeSupport(mats.chrome, footprint, { steel: true });
  shadeSupport(mats.slab, footprint, { wear: texture(2048, 384, padWear, 0) });
  for (const m of [mats.label, mats.digits, mats.paint, mats.rubber]) shadeSupport(m, footprint);
  return {
    mats,
    wind,
    lights,
    dispose() {
      for (const m of Object.values(mats)) m.dispose();
      for (const t of maps) t.dispose();
    },
  };
}

// Geometry is consolidated by finish, independently of how many stations
// share that finish. A route switch discards just the previous vertex buffers.
function installation(route, { mats }) {
  const group = new T.Group();
  group.name = 'Pier 07 / Street';
  const batches = {};
  const color = new T.Color(),
    P = V(0, 0, 0),
    N = V(0, 0, 0);
  const up = V(0, 1, 0),
    rotation = new T.Quaternion();
  function batch(id) {
    return (batches[id] ??= { p: [], n: [], uv: [], color: [], index: [] });
  }
  const cube = new T.BoxGeometry(1, 1, 1);
  function insert(id, tint, geometry, x, y, z, sx = 1, sy = 1, sz = 1, turn = null, us = 1, vs = 1) {
    const brushedFace = id === 'chrome' && (!turn || Math.abs(turn.z) > 0.5);
    const out = batch(id),
      offset = out.p.length / 3;
    const { position, normal, uv } = geometry.attributes,
      ix = geometry.index?.array;
    color.set(tint);
    for (let i = 0; i < position.count; i++) {
      P.fromBufferAttribute(position, i);
      P.set(P.x * sx, P.y * sy, P.z * sz);
      N.fromBufferAttribute(normal, i);
      if (turn) {
        P.applyQuaternion(turn);
        N.applyQuaternion(turn);
      }
      out.p.push(P.x + x, P.y + y, P.z + z);
      out.n.push(N.x, N.y, N.z);
      out.color.push(color.r, color.g, color.b);
      // Map steel in metres along the run. On the horizontal cylinder
      // the uppermost point is at 3/4 turn around its circumference.
      if (brushedFace) out.uv.push((P.x + x) * 0.56 + z * 0.77, turn ? uv.getX(i) - 0.25 : 0.5 + P.z / 0.22);
      else if (id === 'slab' && N.y > 0) out.uv.push(P.x / 1.2, P.z / 1.2);
      else out.uv.push(uv.getX(i) * us, uv.getY(i) * vs);
    }
    if (ix) for (const i of ix) out.index.push(offset + i);
    else for (let i = 0; i < position.count; i++) out.index.push(offset + i);
  }
  function box(id, t, x, y, z, l, h, w, round = 0) {
    const span = id === 'slab' ? 1.5 : 1;
    const scale = Math.max(l, w) / span;
    if (!round) return insert(id, t, cube, x, y, z, l, h, w, null, scale, Math.max(0.24, h / span));
    const b = new RoundedBoxGeometry(l, h, w, 1, round);
    insert(id, t, b, x, y, z, 1, 1, 1, null, scale, Math.max(0.25, h / span));
    b.dispose();
  }
  const tubing = new Map();
  function tube(id, t, a, b, r, R = r, n = 8, open = false) {
    const key = [r, R, n, open].join('/');
    let g = tubing.get(key);
    if (!g) {
      g = new T.CylinderGeometry(R, r, 1, n, 1, open);
      tubing.set(key, g);
    }
    const axis = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      h = axis.length();
    rotation.setFromUnitVectors(up, axis.normalize());
    insert(
      id,
      t,
      g,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      1,
      h,
      1,
      rotation,
      Math.max(0.2, r * 4),
      Math.max(0.3, h),
    );
  }
  function post(id, t, x, y, z, h, r, R = r, n = 8, open = false) {
    tube(id, t, [x, y, z], [x, y + h, z], r, R, n, open);
  }
  function patch(id, a, b, c, d, u = 0, v = 0, w = 1, h = 1) {
    const out = batch(id),
      k = out.p.length / 3;
    N.subVectors(b, a).cross(P.subVectors(d, a)).normalize();
    for (const q of [a, b, c, d]) {
      out.p.push(q.x, q.y, q.z);
      out.n.push(N.x, N.y, N.z);
      out.color.push(1, 1, 1);
    }
    out.uv.push(u, v, u + w, v, u + w, v + h, u, v + h);
    out.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  function front(id, x, y, z, w, h, u = 0, du = 1) {
    const point = (i, j) => V(x, y + j * h * 0.5, z - i * w * 0.5);
    patch(id, point(-1, -1), point(1, -1), point(1, 1), point(-1, 1), u, 0, du);
  }
  function top(id, x, y, z, l, w, u = 0, du = 1) {
    const point = (i, j) => V(x - j * l * 0.5, y, z - i * w * 0.5);
    patch(id, point(-1, -1), point(1, -1), point(1, 1), point(-1, 1), u, 0, du);
  }
  function side(id, x, y, z, l, h, dir = 1) {
    const point = (i, j) => V(x + dir * i * l * 0.5, y + j * h * 0.5, z);
    patch(id, point(-1, -1), point(1, -1), point(1, 1), point(-1, 1));
  }
  function contact(x, z, l, w) {
    top('contact', x, 0.0026, z, l * 1.59 + 0.13, w * 1.59 + 0.13);
  }
  const sides = [-1, 1];
  function bolt(x, y, z, r = 0.013) {
    post('alloy', 0x60605c, x, y, z, 0.003, r * 1.52, r * 1.52, 10);
    post('chrome', 0xd8d8cf, x, y + 0.003, z, 0.009, r, r, 6);
  }
  function obstacle({ x, z, kind, height: h, length: l, width: w }, i) {
    const fore = x + l / 2;
    function number(x, y, z, size) {
      front('digits', x, y, z, size, size, 0.2 * i + 0.002, 0.196);
    }
    const signal = 'lamp' + i;
    if (kind === 'bar') {
      const y = h * 0.585,
        d = h * 0.78;
      box('paint', carbon, x, y, z, l, d, w, 0.014);
      front('stripe', fore + 0.001, y, z, w - 0.076, d * 0.79, 0, Math.round(w / (d * 2)));
      box('rubber', black, fore + 0.003, y, z, 0.008, d * 0.81, d * 3.2);
      front('label', fore + 0.008, y, z, d * 3.12, d * 0.767);
      top('stripe', x, y + d / 2 + 0.001, z, l * 0.68, w - 0.071, 0, Math.round(w / (l * 2)));
      for (const q of sides) {
        const a = z + q * (w / 2 - 0.103);
        box('rubber', black, x, h * 0.093, a, l, 0.186 * h, 0.181, 0.009);
        box('steel', 0xbcbcb4, x, h * 0.195, a, l * 0.84, h * 0.14, 0.071);
        box('paint', lime, x, y, z + q * (w / 2 - 0.018), l, d + 0.005, 0.028, 0.004);
        number(fore + 0.009, y, a, d * 0.83);
        box(signal, lime, fore + 0.005, y, z + q * (w / 2 - 0.211), 0.007, d * 0.68, 0.019);
        contact(x, a, l, 0.18);
      }
    } else if (kind === 'gap') {
      // The grate sits flush in a shallow black channel. Sub-millimeter lip
      // offsets avoid depth fighting when the rider looks along the ground.
      box('rubber', 0x0d100e, x, 0.002, z, l, 0.003, w);
      const n = Math.ceil(w / 0.068);
      for (let j = 0; j < n; j++) {
        const p = z - w / 2 + ((j + 0.5) * w) / n;
        box('steel', 0xc4c7bc, x, h * 0.689, p, l - 0.057, h * 0.49, 0.029);
        box('alloy', 0x868780, x, h * 0.844, p + 0.011, l - 0.059, 0.0016, 0.004);
      }
      for (let j = -2; j <= 2; j++) box('alloy', 0x737879, x + j * l * 0.16, h * 0.79, z, 0.021, h * 0.31, w);
      for (const q of sides) {
        const b = x + q * (l * 0.5 - 0.05);
        box('steel', 0xb8c4b8, b, h * 0.5, z, 0.099, h, w);
        top('stripe', b, h + 0.0009, z, 0.078, w - 0.019, 0, Math.round(w / 0.209));
        box('steel', 0xc9c1b5, x, h * 0.5, z + q * (w * 0.5 - 0.032), l, h, 0.064);
        top('digits', x, h + 0.001, z + q * (w * 0.5 - 0.169), 0.195, 0.195, 0.2 * i + 0.002, 0.196);
        for (const p of sides) {
          post('alloy', alum, b, h, z + p * (w * 0.5 - 0.05), 0.001, 0.02, 0.02, 8);
          post('rubber', black, b, h + 0.001, z + p * (w * 0.5 - 0.05), 0.0006, 0.009, 0.009, 6);
        }
      }
      box(signal, lime, fore - 0.105, h * 0.57, z, 0.011, h * 0.85, w - 0.07);
      top('label', x, h + 0.001, z, 0.112, 0.47);
    } else if (kind === 'rail') {
      const y = h - w / 2;
      tube('chrome', 0xe2e2d9, [x - l / 2, y, z], [fore, y, z], w / 2, w / 2, 28);
      tube('paint', lime, [fore, y, z], [fore + 0.001, y, z], w * 0.445, w * 0.445, 24);
      tube('rubber', black, [fore + 0.001, y, z], [fore + 0.002, y, z], w * 0.244, w * 0.244, 16);
      for (const q of sides) {
        const a = x + q * (l * 0.5 - 0.315);
        box('rubber', 0x1e211e, a, 0.011, z, 0.203, 0.022, 0.409, 0.006);
        box('steel', 0xe1e2dd, a, 0.028, z, 0.176, 0.015, 0.365, 0.005);
        post('paint', lime, a, 0.033, z, y - 0.033, 0.042, 0.035, 14);
        post('steel', 0xeeecd4, a, 0.034, z, 0.021, 0.052, 0.044, 12);
        post('steel', 0xe4e0cb, a, y - 0.067, z, 0.044, 0.045, 0.041, 12);
        for (let k = 0; k < 2; k++) post('rubber', black, a, 0.069 + 0.028 * k, z, 0.014, 0.043, 0.043, 12);
        for (const p of sides) for (const t of sides) bolt(a + p * 0.057, 0.036, z + t * 0.135);
        for (let k = 0; k < 3; k++) {
          const b = x + q * (l * 0.5 - 0.024 - 0.041 * k);
          tube(
            k === 1 ? 'rubber' : 'paint',
            k === 1 ? black : lime,
            [b - 0.016, y, z],
            [b + 0.016, y, z],
            w * 0.506,
            w * 0.506,
            26,
          );
        }
        contact(a, z, 0.226, 0.44);
      }
      const end = fore - 0.268;
      box('rubber', black, end, y * 0.476, z, 0.013, y * 0.59, y * 0.55);
      number(end + 0.008, y * 0.476, z, y * 0.504);
      box(signal, lime, end + 0.006, y * 0.145, z, 0.017, 0.011, y * 0.42);
    } else if (kind === 'box') {
      box('rubber', 0x262624, x, 0.021, z, l - 0.063, 0.042, w - 0.047, 0.009);
      box('slab', 0xb6b4aa, x, h * 0.5 + 0.013, z, l, h - 0.026, w, 0.018);
      box('paint', carbon, x, h * 0.31, z, l + 0.002, 0.068, w + 0.003);
      front('stripe', fore + 0.003, h * 0.31, z, w - 0.027, 0.059, 0, 3);
      top('digits', fore - 0.18, h + 0.001, z, 0.204, 0.204, i * 0.2 + 0.002, 0.196);
      top('label', x - l * 0.32, h + 0.001, z, 0.102, 0.364);
      for (const q of sides) {
        const b = z + q * (w * 0.5 - 0.031);
        // The metal cap stands 3 mm proud of the concrete. Coplanar
        // surfaces previously traded depth order as the camera moved.
        box('chrome', 0xd7d6cb, x, h - 0.007, b, l, 0.02, 0.062, 0.005);
        box('alloy', alum, x, h - 0.034, z + q * (w * 0.5 - 0.004), l, 0.058, 0.011);
        side('board', x, h * 0.594, z + q * (w * 0.5 + 0.002), 0.462, 0.116, q);
        for (let k = 0; k < 5; k++) {
          const a = x + (k - 2) * (l * 0.216);
          tube(
            'steel',
            alum,
            [a, h - 0.035, z + q * w * 0.5],
            [a, h - 0.035, z + q * (w * 0.5 + 0.003)],
            0.009,
            0.009,
            8,
          );
        }
        box('paint', lime, x + q * (l * 0.5 - 0.026), h * 0.53, z, 0.031, h * 0.8, w + 0.006);
        box(signal, lime, fore + 0.005, h * 0.62, z + q * w * 0.327, 0.007, h * 0.29, 0.028);
      }
      front('label', fore + 0.004, h * 0.64, z, w * 0.56, w * 0.142);
      contact(x, z, l, w);
    } else if (kind === 'cone') {
      const n = Math.max(4, Math.round(w / 0.364));
      for (let j = 0; j < n; j++) {
        const a = z + (j / (n - 1) - 0.5) * (w - l),
          b = l * 0.387;
        box('rubber', black, x, 0.017, a, l, 0.034, l, 0.012);
        const rise = h - 0.034;
        post('paint', lime, x, 0.034, a, rise, b, 0.019, 22, true);
        for (const [t, d, id, tint] of [
          [0.19, 0.14, 'rubber', black],
          [0.47, 0.21, 'alloy', cream],
          [0.81, 0.088, 'rubber', black],
        ]) {
          const radius = (t) => b * (1 - t) + 0.019 * t + 0.001;
          post(id, tint, x, 0.034 + t * rise, a, rise * d, radius(t), radius(t + d), 22, true);
        }
        post('paint', lime, x, h - 0.009, a, 0.009, 0.023, 0.021, 18);
        post('rubber', 0x181910, x, h, a, 0.0008, 0.014, 0.014, 18);
        for (const q of sides)
          for (const p of sides)
            post('rubber', 0x080908, x + 0.069 * p, 0.034, a + 0.069 * q, 0.0009, 0.008, 0.008);
        box(signal, lime, fore, 0.017, a, 0.003, 0.009, 0.139);
        contact(x, a, l, l);
      }
    }
  }
  route.forEach(obstacle);
  // External staging only. All stanchions and signage remain beyond the
  // usable route, leaving unobstructed space on both sides of every trick.
  function billboard(x, z, dir, index) {
    const w = 2.8;
    for (const p of sides) {
      const a = x + p * (w / 2 - 0.062);
      box('rubber', black, a, 0.038, z, 0.24, 0.076, 0.53, 0.009);
      post('alloy', alum, a, 0.061, z, 0.786, 0.026);
      tube('alloy', alum, [a, 0.085, z + 0.22 * dir], [a, 0.511, z], 0.021);
      contact(a, z, 0.242, 0.56);
    }
    box('paint', carbon, x, 0.486, z, w, 0.668, 0.068);
    side('board', x, 0.486, z - dir * 0.035, w - 0.024, 0.64, -dir);
    for (const q of sides)
      tube('alloy', alum, [x - w * 0.5, 0.49 + q * 0.332, z], [x + w * 0.5, 0.49 + q * 0.332, z], 0.022);
    const a = x + w * 0.674;
    box('rubber', black, a, 0.066, z, 0.39, 0.132, 0.682, 0.014);
    box('paint', carbon, a, 0.507, z, 0.124, 0.944, 0.565, 0.023);
    front('digits', a + 0.063, 0.599, z, 0.502, 0.502, 0.2 * index + 0.002, 0.196);
    front('stripe', a + 0.063, 0.191, z, 0.499, 0.115, 0, 2);
    box('lamp' + index, lime, a, 0.981, z, 0.11, 0.037, 0.51, 0.006);
    box('lamp' + index, lime, x, 0.865, z, 0.915, 0.023, 0.055);
    contact(a, z, 0.42, 0.69);
  }
  for (let i = 0; i < route.length; i++) for (const q of sides) billboard(route[i].x - 0.56, q * 5.8, q, i);
  function sail(x, z) {
    const base = z + 0.32;
    box('rubber', black, x, 0.065, base, 0.53, 0.13, 0.48, 0.019);
    contact(x, base, 0.54, 0.54);
    post('steel', 0xaaaaa2, x, 0.13, base, 0.235, 0.061);
    post('alloy', alum, x, 0.297, base, 3.513, 0.025, 0.014);
    const p = (u, v) =>
      V(x + 0.046 * sin(9 * u + 4 * v), 0.69 + v * (3.067 - 0.34 * u ** 5) + 0.11 * u, base - 0.704 * u);
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 10; j++) {
        const u = i / 12,
          v = j / 10;
        patch('sail', p(u, v), p(u + 1 / 12, v), p(u + 1 / 12, v + 0.1), p(u, v + 0.1), u, v, 1 / 12, 0.1);
      }
  }
  for (const q of sides) for (const x of [-21.46, -5.42, 10.72, 20.34]) sail(x, q * 5.29);
  // Powder-coated competition truss. The sign is a rigid backlit panel.
  const end = -23.2;
  for (const q of sides) {
    const z = q * 5.11;
    box('rubber', black, end, 0.123, z, 0.98, 0.246, 0.952, 0.035);
    contact(end, z, 0.98, 0.95);
    for (const p of sides)
      for (const s of sides) {
        post('alloy', alum, end + p * 0.23, 0.233, z + s * 0.226, 4.34, 0.041);
        bolt(end + p * 0.352, 0.242, z + s * 0.352, 0.032);
      }
    for (let j = 0; j < 9; j++) {
      const dx = j % 2 ? 0.23 : -0.23;
      tube(
        'alloy',
        alum,
        [end + dx, 0.24 + j * 0.48, z - q * 0.226],
        [end - dx, 0.72 + j * 0.48, z - q * 0.226],
        0.026,
      );
      tube(
        'alloy',
        alum,
        [end + 0.23, 0.24 + j * 0.48, z + dx],
        [end + 0.23, 0.72 + j * 0.48, z - dx],
        0.026,
      );
    }
    box('paint', carbon, end, 1.14, z, 0.607, 1.86, 0.64, 0.025);
    front('stripe', end + 0.308, 1.722, z, 0.602, 0.561, 0, 0.5);
    front('label', end + 0.308, 0.912, z, 0.55, 0.14);
    box('light', lime, end + 0.317, 1.142, z - q * 0.291, 0.024, 1.749, 0.028);
    for (const p of sides)
      tube(
        'alloy',
        alum,
        [end + p * 0.23, 4.23 + q * 0.33, -5.38],
        [end + p * 0.23, 4.23 + q * 0.33, 5.38],
        0.042,
      );
  }
  box('paint', carbon, end, 4.159, 0, 0.57, 1.23, 10.78);
  front('gate', end + 0.29, 4.159, 0, 10.74, 1.209);
  for (const q of sides) {
    box('light', lime, end + 0.298, 4.159 + 0.615 * q, 0, 0.046, 0.039, 10.761);
    for (let k = 0; k < 3; k++) {
      box('rubber', carbon, end, 3.491, q * (0.826 + k * 1.532), 0.36, 0.107, 0.53);
      box('white', cream, end, 3.421, q * (0.826 + k * 1.532), 0.314, 0.037, 0.435);
    }
  }
  top('finish', end, 0.004, 0, 0.76, 9.53);
  top('start', 20.35, 0.004, 0, 0.67, 8.04);
  for (const q of sides) {
    for (let i = 0; i < 10; i++) {
      const a = 21.2 - i * 4.5;
      top('stripe', a, 0.003, q * 4.85, 0.88, 0.117, 0, 0.12);
    }
  }
  for (const [id, buf] of Object.entries(batches)) {
    const geo = new T.BufferGeometry();
    for (const [key, data, n] of [
      ['position', buf.p, 3],
      ['normal', buf.n, 3],
      ['color', buf.color, 3],
      ['uv', buf.uv, 2],
    ]) {
      geo.setAttribute(key, new T.Float32BufferAttribute(data, n));
    }
    geo.setIndex(buf.index);
    const mesh = new T.Mesh(geo, mats[id]);
    mesh.name = mats[id].name;
    mesh.castShadow = mats[id].userData.shadow;
    mesh.receiveShadow = id !== 'contact';
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  cube.dispose();
  for (const g of tubing.values()) g.dispose();
  return group;
}

export function createCourse(scene, footprint) {
  let route = null,
    group = null,
    kit = null;
  function remove() {
    if (!group) return;
    scene.remove(group);
    for (const mesh of group.children) mesh.geometry.dispose();
    group = null;
    route = null;
  }
  function show(next, activeIndex = 0, time = 0, dusk = 0) {
    if (!next) {
      if (group) group.visible = false;
      return;
    }
    if (next !== route) {
      remove();
      kit ??= supplies(scene, footprint);
      route = next;
      group = installation(route, kit);
      scene.add(group);
    }
    group.visible = true;
    const { mats, wind, lights } = kit;
    wind.value = time;
    mats.gate.emissiveIntensity = 0.27 + 1.12 * dusk;
    mats.white.emissiveIntensity = 0.1 + 5 * dusk;
    mats.light.emissiveIntensity = 0.23 + 3.1 * dusk;
    lights.forEach((m, i) => {
      m.emissiveIntensity =
        i === activeIndex ? 1.24 + 1.73 * dusk + 0.39 * sin(4.9 * time) : 0.035 + 0.12 * dusk;
      m.color.setHex(i === activeIndex ? 0xffffff : 0x827f80);
    });
  }
  show.dispose = () => {
    remove();
    kit?.dispose();
    kit = null;
  };
  return show;
}
